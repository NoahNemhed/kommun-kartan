import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { municipalities } from '../crawler/municipalities.js';
import { municipalityCrawlDirectory } from '../models/crawlStorage.js';
import { createCrawlService } from '../services/crawlService.js';

const article = (url) => ({ url, title: 'AI', text: `Kommunen använder AI. ${'Mer text. '.repeat(50)}`, matchedKeywords: ['AI'], score: 1 });

test('a finished municipality is dropped from memory but its records stay readable', async (t) => {
  const dataDirectory = await mkdtemp(path.join(os.tmpdir(), 'kommun-memory-test-'));
  t.after(() => rm(dataDirectory, { recursive: true, force: true }));
  const during = {};
  let service;
  let jobId;
  service = await createCrawlService({ dataDirectory, municipalities, externalSources: [], requireAllMunicipalities: false,
    async crawl({ municipality, onPage }) {
      if (municipality.id === 'malmo') {
        // Lund has finished: its records are read from storage, not kept in memory.
        const filename = path.join(municipalityCrawlDirectory(dataDirectory, 'lund', jobId), 'crawl.json');
        const stored = JSON.parse(await readFile(filename, 'utf8'));
        stored.results[0].title = 'Från lagringen';
        await writeFile(filename, JSON.stringify(stored));
        during.summary = await service.get(jobId);
        during.results = (await service.results(jobId)).results.map(({ municipalityId, title }) => [municipalityId, title]);
      }
      const url = `${municipality.websiteUrl}ai`;
      await onPage(article(url), null, { url, crawledAt: '2026-10-22T12:00:00Z', statusCode: 200 });
    } });
  jobId = (await service.start({ municipalityIds: ['malmo', 'lund'], maxConcurrentSources: 1 })).id;
  for (let i = 0; i < 200 && (await service.get(jobId)).status === 'running'; i += 1) await new Promise((resolve) => setTimeout(resolve, 20));

  assert.deepEqual(during.results, [['lund', 'Från lagringen']]);
  assert.equal(during.summary.resultCount, 1, 'released results still count');
  const finished = await service.get(jobId);
  assert.equal(finished.status, 'completed');
  assert.equal(finished.resultCount, 2);
  assert.deepEqual((await service.results(jobId)).results.map(({ municipalityId }) => municipalityId).sort(), ['lund', 'malmo']);
  const restarted = await createCrawlService({ dataDirectory, municipalities, externalSources: [], requireAllMunicipalities: false });
  assert.deepEqual((await restarted.results(jobId)).results.map(({ municipalityId }) => municipalityId).sort(), ['lund', 'malmo'],
    "the finished municipality's file is not overwritten after its records leave memory");
  assert.equal((await restarted.coverage(jobId)).collectedCount, 2);
});

test('a crawl runs two sources at a time', async (t) => {
  const dataDirectory = await mkdtemp(path.join(os.tmpdir(), 'kommun-concurrency-test-'));
  t.after(() => rm(dataDirectory, { recursive: true, force: true }));
  let running = 0;
  let peak = 0;
  const service = await createCrawlService({ dataDirectory, municipalities, externalSources: [], requireAllMunicipalities: false,
    async crawl({ municipality, onPage }) {
      peak = Math.max(peak, ++running);
      await new Promise((resolve) => setTimeout(resolve, 30));
      await onPage(null, null, { url: municipality.websiteUrl, crawledAt: '2026-10-22T12:00:00Z', statusCode: 200 });
      running -= 1;
    } });
  const { id } = await service.start({ municipalityIds: ['malmo', 'lund', 'ystad', 'eslov'] });
  for (let i = 0; i < 200 && (await service.get(id)).status === 'running'; i += 1) await new Promise((resolve) => setTimeout(resolve, 20));
  const finished = await service.get(id);
  assert.equal(finished.status, 'completed');
  assert.equal(peak, 2);
  assert.equal(finished.currentSource, null);
  assert.ok(finished.municipalities.every(({ status }) => status === 'completed'));
});
