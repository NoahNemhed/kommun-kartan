import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCoverageReport } from '../crawler/coverage.js';
import { municipalities } from '../crawler/municipalities.js';
import { createCrawlService } from '../services/crawlService.js';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const makeJob = () => ({ id: 'test', status: 'completed', options: { municipalityIds: municipalities.map(({ id }) => id) },
  municipalities: municipalities.map((municipality) => ({ ...municipality, status: 'completed' })),
  pages: municipalities.map(({ municipalityCode, websiteUrl }) => ({ municipalityCode, url: websiteUrl, crawledAt: '2026-10-21T12:00:00Z' })),
  results: [], documents: [], errors: [],
});

test('all 33 require recorded successful pages, independently of AI matches', () => {
  const job = makeJob();
  const report = buildCoverageReport(job, municipalities);
  assert.equal(report.expectedCount, 33);
  assert.equal(report.collectedCount, 33);
  assert.equal(report.allMunicipalitiesCollected, true);
  assert.equal(report.municipalitiesWithAiMatches, 0);
  assert.equal(report.municipalities[0].status, 'collected_no_ai_matches');
  job.pages.pop();
  const missing = buildCoverageReport(job, municipalities);
  assert.equal(missing.allMunicipalitiesCollected, false);
  assert.equal(missing.collectedCount, 32);
  assert.equal(missing.missingMunicipalities.length, 1);
});

test('selected subsets, blocked, interrupted and old jobs never fake full coverage', () => {
  const job = makeJob();
  job.options.municipalityIds = [municipalities[0].id];
  job.pages = [job.pages[0]];
  job.municipalities = [job.municipalities[0], { ...job.municipalities[1], status: 'blocked' }, { ...job.municipalities[2], status: 'interrupted' }];
  const report = buildCoverageReport(job, municipalities);
  assert.equal(report.requestedCount, 1);
  assert.equal(report.collectedCount, 1);
  assert.equal(report.municipalities[1].status, 'blocked');
  assert.equal(report.municipalities[2].status, 'interrupted');
  assert.equal(report.municipalities[3].status, 'not_requested');
  delete job.pages;
  assert.equal(buildCoverageReport(job, municipalities).collectedCount, 0);
});

test('a 33-municipality batch continues after failures and persists truthful coverage', async (t) => {
  const dataDirectory = await mkdtemp(path.join(os.tmpdir(), 'skane-coverage-test-'));
  t.after(() => rm(dataDirectory, { recursive: true, force: true }));
  const calls = [];
  const service = await createCrawlService({ dataDirectory, municipalities, externalSources: [],
    async crawl({ municipality, onPage, onError, onSkipped }) {
      calls.push(municipality.id);
      if (municipality.id === municipalities[0].id) return onSkipped(municipality.websiteUrl);
      if (municipality.id === municipalities[1].id) throw new Error('Synthetic outage');
      if (municipality.id === municipalities[2].id) await onError({ code: 'not_found', url: `${municipality.websiteUrl}missing`, message: 'Synthetic 404' });
      await onPage(null, null, { url: municipality.websiteUrl, crawledAt: '2026-10-21T12:00:00Z', statusCode: 200 });
    },
  });
  const job = await service.start({});
  for (let i = 0; i < 1500 && (await service.get(job.id)).status === 'running'; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.equal(calls.length, 33);
  assert.equal((await service.get(job.id)).status, 'completed_with_errors');
  const report = await service.coverage(job.id);
  assert.equal(report.collectedCount, 31);
  assert.equal(report.allMunicipalitiesCollected, false);
  assert.equal(report.municipalities[0].status, 'blocked');
  assert.equal(report.municipalities[1].status, 'failed');
  const restarted = await createCrawlService({ dataDirectory, municipalities, externalSources: [] });
  assert.equal((await restarted.coverage(job.id)).collectedCount, 31);
});
