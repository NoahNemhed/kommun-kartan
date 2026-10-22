import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { externalSources } from '../config/crawlSources.js';
import { municipalities } from '../crawler/municipalities.js';
import { createCrawlModel } from '../models/crawlModel.js';
import { createCrawlService } from '../services/crawlService.js';

const testMunicipalities = municipalities.filter(({ id }) => ['malmo', 'lund'].includes(id));
const dataportal = externalSources.find(({ id }) => id === 'dataportal');
const collections = ['results', 'documents', 'pages', 'pdfs', 'blockedPdfs', 'duplicatePdfs', 'sites', 'errors'];

async function temporaryDirectory(t) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'external-crawl-sources-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

async function waitForJob(service, id) {
  for (let attempt = 0; attempt < 500; attempt += 1) {
    const job = await service.get(id);
    if (job.status !== 'running') return job;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('Mock crawl did not finish within five seconds.');
}

function assertExternalProvenance(record) {
  assert.equal(record.sourceId, dataportal.id);
  assert.equal(record.sourceName, dataportal.name);
  assert.equal(record.sourceType, 'external');
  for (const field of ['municipalityId', 'municipalityCode', 'municipalityName']) {
    assert.equal(Object.hasOwn(record, field), false, field);
  }
}

test('production policy always schedules all 33 municipalities plus Dataportal and keeps municipal coverage at 33', async (t) => {
  const dataDirectory = await temporaryDirectory(t);
  const visited = [];
  const service = await createCrawlService({ dataDirectory,
    async crawl({ municipality, onPage }) {
      visited.push(municipality.id);
      const active = await service.get(started.id);
      // Sources run two at a time; both are listed while running.
      assert.ok(active.currentSource.split(', ').includes(municipality.id));
      assert.equal(active.currentMunicipality?.split(', ').includes(municipality.id) ?? false, municipality.type !== 'external');
      await onPage(null, null, { url: municipality.startUrls[0], crawledAt: new Date().toISOString() });
    },
  });
  const config = service.getConfig();
  assert.equal(config.sourcePolicy.requireAllMunicipalities, true);
  assert.equal(config.municipalities.length, 33);
  assert.deepEqual(config.externalSources.map(({ id }) => id), ['dataportal']);
  assert.equal(dataportal.websiteUrl, 'https://www.dataportal.se/');
  assert.ok(dataportal.startUrls.includes('https://www.dataportal.se/'));
  await assert.rejects(service.start({ municipalityIds: ['malmo'] }), { status: 400 });
  assert.deepEqual(visited, []);

  const started = await service.start({});
  const completed = await waitForJob(service, started.id);
  assert.equal(completed.status, 'completed');
  assert.deepEqual(visited.sort(), [...municipalities.map(({ id }) => id), 'dataportal'].sort());
  assert.equal(new Set(visited).size, 34);
  assert.equal(completed.municipalities.length, 33);
  assert.equal(completed.externalSources.length, 1);
  assert.equal(completed.externalSources[0].id, 'dataportal');
  assert.equal(completed.externalSources[0].status, 'completed');
  assert.equal(completed.currentMunicipality, null);
  assert.equal(completed.currentSource, null);
  const coverage = await service.coverage(started.id);
  assert.equal(coverage.expectedCount, 33);
  assert.equal(coverage.requestedCount, 33);
  assert.equal(coverage.collectedCount, 33);
  assert.equal(coverage.allMunicipalitiesCollected, true);
  assert.equal(coverage.municipalities.some(({ id }) => id === 'dataportal'), false);
});

test('external records and originals keep their own provenance, folders, stable IDs and download route after restart', async (t) => {
  const dataDirectory = await temporaryDirectory(t);
  const pageUrl = 'https://www.dataportal.se/ai';
  const pdfUrl = `${pageUrl}.pdf`;
  const html = '<main>AI information from Sveriges dataportal</main>';
  const pdfBytes = Buffer.from('%PDF-1.7\nOffline fixture bytes');
  const crawl = async ({ municipality, onPage, onDocument, onPdf, onBlockedPdf, onDuplicatePdf, onSite, onError }) => {
    if (municipality.type !== 'external') {
      await onPage(null, null, { url: municipality.startUrls[0], crawledAt: new Date().toISOString() });
      return;
    }
    await onPage({ url: pageUrl, text: 'AI information', matchedKeywords: ['AI'] },
      { sourceUrl: pageUrl, finalUrl: pageUrl, contentType: 'text/html', body: html },
      { url: pageUrl, crawledAt: new Date().toISOString(), statusCode: 200 });
    const documentId = await onDocument({ sourceUrl: pdfUrl, finalUrl: pdfUrl, contentType: 'application/pdf', body: pdfBytes });
    await onPdf({ url: pdfUrl, documentId, text: 'AI policy', matchedKeywords: ['AI'] });
    await onBlockedPdf({ url: `${pageUrl}-blocked.pdf`, code: 'robots_disallowed' });
    await onDuplicatePdf({ url: `${pageUrl}-copy.pdf`, duplicateOf: pdfUrl });
    await onSite({ host: 'dataportal.se', status: 'completed' });
    await onError({ url: `${pageUrl}/missing`, code: 'not_found', message: 'Missing fixture page' });
  };
  const options = { dataDirectory, municipalities: testMunicipalities, externalSources: [dataportal], crawl };
  const service = await createCrawlService(options);
  assert.equal(service.getConfig().sourcePolicy.requireAllMunicipalities, false);
  const started = await service.start({ municipalityIds: ['malmo'] });
  const completed = await waitForJob(service, started.id);
  assert.equal(completed.status, 'completed_with_errors');
  assert.equal(completed.municipalities.length, 1);
  assert.equal(completed.externalSources[0].pagesCrawled, 1);

  const directory = path.join(dataDirectory, dataportal.id, started.id);
  const partition = JSON.parse(await readFile(path.join(directory, 'crawl.json'), 'utf8'));
  for (const key of collections) {
    assert.ok(partition[key].length > 0, `External ${key} are persisted in their source folder`);
    partition[key].forEach(assertExternalProvenance);
  }
  const manifest = JSON.parse(await readFile(path.join(dataDirectory, `${started.id}.json`), 'utf8'));
  for (const key of collections) assert.equal(manifest[key].some(({ sourceId }) => sourceId === dataportal.id), false, key);
  for (const document of partition.documents) {
    const bytes = await readFile(path.join(directory, 'documents', document.filename));
    assert.deepEqual(bytes, document.contentType === 'text/html' ? Buffer.from(html) : pdfBytes);
  }
  const firstResults = (await service.results(started.id)).results;
  for (const result of firstResults) {
    assertExternalProvenance(result);
    assert.equal(result.id, createHash('sha256').update(`external:dataportal:${result.url}`).digest('hex'));
  }
  for (const document of partition.documents) {
    assert.equal(document.id, createHash('sha256').update(`external:dataportal:${document.sourceUrl}`).digest('hex'));
  }

  const restarted = await createCrawlService(options);
  assert.deepEqual((await restarted.results(started.id)).results, firstResults);
  assert.deepEqual((await restarted.documents(started.id)).documents, partition.documents);
  assert.equal((await restarted.list()).length, 1);
  const model = await createCrawlModel({ dataDirectory, municipalities: testMunicipalities, externalSources: [dataportal] });
  const restored = await model.findById(started.id);
  for (const key of collections) {
    assert.deepEqual(restored[key].filter(({ sourceId }) => sourceId === dataportal.id), partition[key]);
  }
  const coverage = await restarted.coverage(started.id);
  assert.equal(coverage.expectedCount, 2);
  assert.equal(coverage.collectedCount, 1);
  assert.equal(coverage.municipalitiesWithAiMatches, 0);

  for (const document of partition.documents) {
    const { filename } = await restarted.documentFile(started.id, document.id);
    assert.deepEqual(await readFile(filename), document.contentType === 'text/html' ? Buffer.from(html) : pdfBytes);
  }
  const second = await restarted.start({ municipalityIds: ['malmo'] });
  await waitForJob(restarted, second.id);
  assert.deepEqual((await restarted.results(second.id)).results.map(({ id }) => id), firstResults.map(({ id }) => id));
});

test('an external source failure preserves completed municipality data and is not reported as a municipality failure', async (t) => {
  const dataDirectory = await temporaryDirectory(t);
  const service = await createCrawlService({ dataDirectory, municipalities: testMunicipalities, externalSources: [dataportal],
    async crawl({ municipality, onPage }) {
      if (municipality.type === 'external') throw new Error('Dataportal fixture unavailable');
      await onPage(null, null, { url: municipality.startUrls[0], crawledAt: new Date().toISOString() });
    },
  });
  const started = await service.start({});
  const completed = await waitForJob(service, started.id);
  assert.equal(completed.status, 'completed_with_errors');
  assert.ok(completed.municipalities.every(({ status, failedPages }) => status === 'completed' && failedPages === 0));
  assert.equal(completed.externalSources[0].status, 'failed');
  assert.equal(completed.externalSources[0].failedPages, 1);
  assertExternalProvenance(completed.errors[0]);
  assert.equal(completed.errors[0].message, 'Dataportal fixture unavailable');
  const coverage = await service.coverage(started.id);
  assert.equal(coverage.allMunicipalitiesCollected, true);
  assert.equal(coverage.collectedCount, 2);
  assert.ok(coverage.municipalities.every(({ errors }) => errors.length === 0));
});

test('readers leave a running crawl alone; the next crawl marks its running and pending sources interrupted', async (t) => {
  const dataDirectory = await temporaryDirectory(t);
  const id = randomUUID();
  const otherExternal = { ...dataportal, id: 'another-portal', name: 'Another test portal' };
  const job = { id, status: 'running', startedAt: new Date().toISOString(), finishedAt: null,
    currentMunicipality: null, currentSource: dataportal.id,
    options: { municipalityIds: ['malmo'] },
    municipalities: [{ id: 'malmo', municipalityCode: '1280', name: 'Malmö', status: 'completed' }],
    externalSources: [{ id: dataportal.id, name: dataportal.name, status: 'running' },
      { id: otherExternal.id, name: otherExternal.name, status: 'pending' }],
    ...Object.fromEntries(collections.map((key) => [key, []])),
  };
  await writeFile(path.join(dataDirectory, `${id}.json`), JSON.stringify(job));
  let calls = 0;
  const service = await createCrawlService({ dataDirectory, municipalities: testMunicipalities,
    externalSources: [dataportal, otherExternal], async crawl() { calls += 1; },
  });
  const untouched = await service.get(id);
  assert.deepEqual([untouched.status, untouched.currentSource, untouched.finishedAt, untouched.externalSources.map(({ status }) => status)],
    ['running', dataportal.id, null, ['running', 'pending']], 'creating the service, as classification does, changes nothing');
  assert.equal(calls, 0);
  const next = await service.start({ municipalityIds: ['malmo'] });
  const interrupted = await service.get(id);
  assert.equal(interrupted.status, 'interrupted');
  assert.ok(interrupted.finishedAt);
  assert.equal(interrupted.municipalities[0].status, 'completed');
  assert.deepEqual(interrupted.externalSources.map(({ status }) => status), ['interrupted', 'interrupted']);
  await waitForJob(service, next.id);
  const restarted = await createCrawlService({ dataDirectory, municipalities: testMunicipalities,
    externalSources: [dataportal, otherExternal], async crawl() { calls += 1; },
  });
  assert.deepEqual(await restarted.get(id), interrupted);
});
