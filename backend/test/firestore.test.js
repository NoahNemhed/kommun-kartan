import assert from 'node:assert/strict';
import test from 'node:test';
import { createCrawlService } from '../services/crawlService.js';

// Runs against the Firestore emulator only: npm run test:firestore
const emulator = process.env.FIRESTORE_EMULATOR_HOST;
const municipalities = ['malmo', 'lund'].map((id, index) => ({ id, municipalityCode: `128${index}`, name: id,
  websiteUrl: `https://${id}.se/`, startUrls: [`https://${id}.se/`] }));

async function finish(service, input = {}) {
  const job = await service.start(input);
  for (let i = 0; i < 500 && (await service.get(job.id)).status === 'running'; i += 1) await new Promise((resolve) => setTimeout(resolve, 20));
  return service.get(job.id);
}

test('Firestore storage keeps results, PDFs, progress and crawl state across restarts', { skip: !emulator && 'FIRESTORE_EMULATOR_HOST not set', timeout: 60_000 }, async () => {
  const { connectFirestore } = await import('../models/firestore/client.js');
  const firestore = connectFirestore({ projectId: 'demo-kommunkartan' });
  const received = [];
  const hugeText = 'AI '.repeat(400_000);
  const crawl = async ({ municipality, previousState, pdfCache, onSite, onPage, onPdf, onError }) => {
    received.push(previousState);
    const base = municipality.websiteUrl;
    await onSite({ host: `${municipality.id}.se`, status: 'completed', pagesCrawled: 2 });
    await onPage({ url: `${base}ai`, title: 'AI', matchedKeywords: ['AI'], score: 1, snippets: ['AI'], text: 'Vi använder AI.' },
      { body: '<main>Vi använder AI.</main>', contentType: 'text/html', sourceUrl: `${base}ai`, finalUrl: `${base}ai`, title: 'AI' },
      { url: `${base}ai`, crawledAt: '2026-10-21T12:00:00Z', statusCode: 200 });
    await onPage(null, null, { url: base, crawledAt: '2026-10-21T12:00:00Z', statusCode: 200 });
    await onPdf({ url: `${base}ai.pdf`, name: 'AI-plan', matchedKeywords: ['AI'], score: 400_000, snippets: ['AI'],
      text: hugeText, pages: [{ pageNumber: 1, text: hugeText, method: 'text' }], pageCount: 1, sha256: 'a'.repeat(64) });
    await onError({ url: `${base}saknas`, code: 'not_found', message: 'HTTP 404' });
    await pdfCache.put('b'.repeat(64), { pages: [{ pageNumber: 1, text: 'AI', method: 'text' }], pageCount: 1 });
  };
  const service = await createCrawlService({ storage: 'firestore', firestore, municipalities, externalSources: [], requireAllMunicipalities: false, crawl });
  const first = await finish(service);
  assert.equal(first.status, 'completed_with_errors');
  assert.equal(first.resultCount, 4);

  // A new service instance reads everything back from Firestore.
  const restarted = await createCrawlService({ storage: 'firestore', firestore, municipalities, externalSources: [], requireAllMunicipalities: false, crawl });
  const summary = await restarted.get(first.id);
  assert.equal(summary.resultCount, 4);
  assert.equal(summary.sites.length, 2);
  assert.equal(summary.errors.filter(({ code }) => code === 'not_found').length, 2);
  const { results } = await restarted.results(first.id);
  assert.equal(results.length, 4);
  const pdfResult = results.find(({ type }) => type === 'pdf');
  assert.equal(pdfResult.textTruncated, true, 'oversized PDF text is truncated to fit a document');
  assert.equal(pdfResult.pages, undefined);
  const { pdfs } = await restarted.pdfs(first.id);
  assert.equal(pdfs.length, 2);
  const coverage = await restarted.coverage(first.id);
  assert.equal(coverage.collectedCount, 2);
  assert.equal(coverage.municipalities[0].pagesCollected, 2);
  const documents = await restarted.documents(first.id);
  assert.equal(documents.documents[0].archived, false);
  await assert.rejects(restarted.documentFile(first.id, documents.documents[0].id), { status: 404 });
  assert.ok((await restarted.list()).some(({ id, resultCount }) => id === first.id && resultCount === 4));

  // Crawl state from the first run drives the next incremental crawl.
  await finish(restarted);
  const state = received.at(-1);
  assert.deepEqual(state.sites, { 'lund.se': { completeCrawlAt: first.startedAt } });
  assert.deepEqual(state.matchedUrls, ['https://lund.se/ai']);
  assert.deepEqual((await firestore.collection('pdfCache').doc('b'.repeat(64)).get()).data().pages[0].text, 'AI');
});

test('a crawl left running in Firestore is left alone by readers and marked interrupted by the next crawl', { skip: !emulator && 'FIRESTORE_EMULATOR_HOST not set' }, async () => {
  const { connectFirestore } = await import('../models/firestore/client.js');
  const firestore = connectFirestore({ projectId: 'demo-kommunkartan' });
  const id = '00000000-0000-4000-8000-000000000001';
  await firestore.collection('crawls').doc(id).set({ id, status: 'running', startedAt: '2026-10-21T10:00:00Z', options: { municipalityIds: ['malmo'] },
    municipalities: [{ id: 'malmo', status: 'running' }], externalSources: [], errors: [] });
  const service = await createCrawlService({ storage: 'firestore', firestore, municipalities, externalSources: [], requireAllMunicipalities: false,
    async crawl({ municipality, onPage }) { await onPage(null, null, { url: municipality.websiteUrl, crawledAt: '2026-10-21T12:00:00Z', statusCode: 200 }); } });
  assert.equal((await service.get(id)).status, 'running', 'creating the service, as classification does, changes nothing');
  const next = await service.start({ municipalityIds: ['malmo'] });
  const job = await service.get(id);
  assert.equal(job.status, 'interrupted');
  assert.equal(job.municipalities[0].status, 'interrupted');
  for (let i = 0; i < 200 && (await service.get(next.id)).status === 'running'; i += 1) await new Promise((resolve) => setTimeout(resolve, 20));
});

test('classifications are stored per municipality in Firestore', { skip: !emulator && 'FIRESTORE_EMULATOR_HOST not set' }, async () => {
  const { connectFirestore } = await import('../models/firestore/client.js');
  const { createClassificationService } = await import('../services/classificationService.js');
  const firestore = connectFirestore({ projectId: 'demo-kommunkartan' });
  const text = 'Kommunstyrelsen antog riktlinjer för användning av generativ AI i alla förvaltningar under 2025.';
  const crawlService = { async list() { return [{ id: 'c1', status: 'completed', municipalities: [{ id: 'malmo', status: 'completed' }] }]; },
    async results() { return { results: [{ id: 'r1', url: 'https://malmo.se/ai', title: 'AI', type: 'html', text, municipalityId: 'malmo', municipalityCode: '1280' }] }; } };
  const gemini = { model: 'fake', async generateJson() {
    return { summary: 'Riktlinjer finns.', criteria: [{ id: '01', points: 15, rationale: 'Antagna riktlinjer.', evidence: [{ source: 'S1', quote: 'Kommunstyrelsen antog riktlinjer för användning av generativ AI',
      solution: 'Riktlinjer för generativ AI', status: 'infört', audience: 'personal', scope: 'hela kommunen' }] }] };
  } };
  const service = createClassificationService({ crawlService, storage: 'firestore', firestore, municipalities: municipalities.slice(0, 1), gemini });
  assert.equal((await service.classify({})).status, 'completed');
  const stored = (await firestore.collection('classifications').doc('malmo').get()).data();
  assert.equal(stored.totalScore, 15);
  assert.deepEqual(stored.sources.map(({ id, url }) => [id, url]), [['r1', 'https://malmo.se/ai']]);
  assert.equal((await service.forApp()).municipalities[0].totalScore, 15);
});
