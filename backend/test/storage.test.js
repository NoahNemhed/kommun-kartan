import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createCrawlModel } from '../models/crawlModel.js';
import { createDocumentModel } from '../models/documentModel.js';
import { createCrawlService } from '../services/crawlService.js';
import { migrateCrawlData } from '../services/crawlMigrationService.js';
import { municipalities as skaneMunicipalities } from '../crawler/municipalities.js';
import { validateCrawlOptions } from '../validators/crawlValidator.js';
import { externalSources } from '../config/crawlSources.js';

const municipalities = ['malmo', 'lund'].map((id, index) => ({
  id, name: id, municipalityCode: `000${index}`, startUrls: [`https://${id}.se/`], allowedHosts: [`${id}.se`],
}));

async function temporaryDirectory(t) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'municipality-storage-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

test('startup prepares all 33 Skåne and required external folders without crawling or changing archives', async (t) => {
  const dataDirectory = await temporaryDirectory(t);
  for (const id of ['stockholm', 'goteborg']) {
    await mkdir(path.join(dataDirectory, id));
    await writeFile(path.join(dataDirectory, id, 'archive.json'), `Historical ${id}`);
  }
  let crawlCalls = 0;
  const service = await createCrawlService({ dataDirectory, async crawl() { crawlCalls += 1; } });
  assert.equal(service.getConfig().municipalities.length, 33);
  assert.deepEqual(validateCrawlOptions({}, skaneMunicipalities).municipalityIds, skaneMunicipalities.map(({ id }) => id));
  for (const { id } of skaneMunicipalities) assert.deepEqual(await readdir(path.join(dataDirectory, id)), []);
  for (const { id } of externalSources) assert.deepEqual(await readdir(path.join(dataDirectory, id)), []);
  assert.deepEqual(await service.list(), []);
  assert.equal(crawlCalls, 0);
  for (const id of ['stockholm', 'goteborg']) {
    assert.equal(await readFile(path.join(dataDirectory, id, 'archive.json'), 'utf8'), `Historical ${id}`);
  }
  assert.deepEqual((await readdir(dataDirectory)).sort(), [...skaneMunicipalities.map(({ id }) => id), ...externalSources.map(({ id }) => id), 'stockholm', 'goteborg'].sort());
});

test('multi-municipality runs isolate JSON and originals while the API service aggregates them after restart', async (t) => {
  const dataDirectory = await temporaryDirectory(t);
  const service = await createCrawlService({ dataDirectory, municipalities,
    async crawl({ municipality, onPage, onPdf, onBlockedPdf, onDuplicatePdf, onSite, onError }) {
      const url = `${municipality.startUrls[0]}ai`;
      await onPage({ url, text: `AI in ${municipality.id}`, matchedKeywords: ['AI'] },
        { sourceUrl: url, finalUrl: url, contentType: 'text/html', body: `<main>AI in ${municipality.id}</main>` },
        { url, statusCode: 200 });
      await onPdf({ url: `${url}.pdf`, matchedKeywords: ['AI'], text: `PDF ${municipality.id}` });
      await onBlockedPdf({ url: `${url}-blocked.pdf`, code: 'robots_disallowed' });
      await onDuplicatePdf({ url: `${url}-copy.pdf` });
      await onSite({ host: `${municipality.id}.se`, status: 'completed' });
      await onError({ code: 'not_found', url: `${url}/missing` });
    },
  });
  const started = await service.start({});
  for (let attempt = 0; attempt < 500 && (await service.get(started.id)).status === 'running'; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.equal((await service.get(started.id)).status, 'completed_with_errors');
  const manifest = JSON.parse(await readFile(path.join(dataDirectory, `${started.id}.json`), 'utf8'));
  assert.deepEqual(manifest.results, []);
  assert.deepEqual(manifest.documents, []);
  for (const municipality of municipalities) {
    const directory = path.join(dataDirectory, municipality.id, started.id);
    const partition = JSON.parse(await readFile(path.join(directory, 'crawl.json'), 'utf8'));
    for (const key of ['results', 'documents', 'pages', 'pdfs', 'blockedPdfs', 'duplicatePdfs', 'sites', 'errors']) {
      assert.ok(partition[key].length > 0, key);
      assert.ok(partition[key].every(({ municipalityId }) => municipalityId === municipality.id), key);
    }
    assert.deepEqual(await readdir(path.join(directory, 'documents')), [partition.documents[0].filename]);
    assert.equal(await readFile(path.join(directory, 'documents', partition.documents[0].filename), 'utf8'), `<main>AI in ${municipality.id}</main>`);
  }
  const restarted = await createCrawlService({ dataDirectory, municipalities });
  const results = await restarted.results(started.id);
  assert.equal(results.results.length, 4);
  assert.deepEqual(results, await service.results(started.id));
  assert.equal((await restarted.list()).length, 1);
  assert.equal((await restarted.coverage(started.id)).collectedCount, 2);
  const documents = (await restarted.documents(started.id)).documents;
  for (const document of documents) {
    const file = await restarted.documentFile(started.id, document.id);
    assert.equal(file.filename, path.join(dataDirectory, document.municipalityId, started.id, 'documents', document.filename));
  }
});

async function legacyFixture(dataDirectory) {
  const id = randomUUID();
  const filename = `${'a'.repeat(64)}.html`;
  const job = { id, status: 'completed', options: { municipalityIds: ['malmo', 'lund'] },
    municipalities, startedAt: '2026-10-21T00:00:00Z',
    results: [{ municipalityId: 'lund', text: 'Lund first' }, { municipalityId: 'malmo', text: 'Malmö second' }, { text: 'Unassigned legacy record' }],
    documents: [{ id: 'original', municipalityId: 'malmo', filename }],
    errors: [{ message: 'Job error' }, { municipalityId: 'lund', message: 'Lund error' }, { message: 'Last job error' }],
    pages: [], pdfs: [], blockedPdfs: [], duplicatePdfs: [], sites: [],
  };
  await mkdir(path.join(dataDirectory, id, 'documents'), { recursive: true });
  await writeFile(path.join(dataDirectory, id, 'documents', filename), 'Original HTML bytes');
  await writeFile(path.join(dataDirectory, `${id}.json`), JSON.stringify(job));
  return job;
}

test('legacy data migrates without losing order, unassigned records or bytes, and migration is repeatable', async (t) => {
  const dataDirectory = await temporaryDirectory(t);
  const job = await legacyFixture(dataDirectory);
  const crawls = await createCrawlModel({ dataDirectory });
  const documents = createDocumentModel({ dataDirectory });
  assert.deepEqual(await crawls.findById(job.id), job);
  assert.equal((await documents.findFile(job, 'original')).filename, path.join(dataDirectory, job.id, 'documents', job.documents[0].filename));
  assert.deepEqual(await migrateCrawlData({ dataDirectory }), [{ id: job.id, movedDocuments: 1 }]);
  assert.deepEqual(await crawls.findById(job.id), job);
  const file = await documents.findFile(job, 'original');
  assert.equal(await readFile(file.filename, 'utf8'), 'Original HTML bytes');
  assert.equal(file.filename, path.join(dataDirectory, 'malmo', job.id, 'documents', job.documents[0].filename));
  await assert.rejects(readFile(path.join(dataDirectory, job.id, 'documents', job.documents[0].filename)), { code: 'ENOENT' });
  assert.deepEqual(await migrateCrawlData({ dataDirectory }), [{ id: job.id, movedDocuments: 0 }]);
  assert.deepEqual(await crawls.findById(job.id), job);
});

test('migration refuses running jobs and preserves conflicting originals', async (t) => {
  const dataDirectory = await temporaryDirectory(t);
  const job = await legacyFixture(dataDirectory);
  const manifestPath = path.join(dataDirectory, `${job.id}.json`);
  await writeFile(manifestPath, JSON.stringify({ ...job, status: 'running' }));
  const before = await readFile(manifestPath, 'utf8');
  await assert.rejects(migrateCrawlData({ dataDirectory }), /running crawls/);
  assert.equal(await readFile(manifestPath, 'utf8'), before);
  await writeFile(manifestPath, JSON.stringify(job));
  const destination = path.join(dataDirectory, 'malmo', job.id, 'documents', job.documents[0].filename);
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, 'Conflicting file');
  await assert.rejects(migrateCrawlData({ dataDirectory }), /Conflicting document/);
  assert.equal(await readFile(destination, 'utf8'), 'Conflicting file');
  assert.equal(await readFile(path.join(dataDirectory, job.id, 'documents', job.documents[0].filename), 'utf8'), 'Original HTML bytes');
});

test('storage validates path segments before writing any municipality files', async (t) => {
  const dataDirectory = await temporaryDirectory(t);
  const crawls = await createCrawlModel({ dataDirectory });
  const job = { id: randomUUID(), options: { municipalityIds: ['malmo', '../outside'] }, results: [] };
  assert.throws(() => crawls.save(job), /Invalid municipality storage ID/);
  assert.deepEqual(await readdir(dataDirectory), []);
  const documents = createDocumentModel({ dataDirectory });
  assert.throws(() => documents.store('../outside', municipalities[0], {}), { status: 404 });
});
