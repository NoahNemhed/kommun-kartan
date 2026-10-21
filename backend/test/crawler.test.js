import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createApp } from '../app.js';
import { crawlMunicipality } from '../crawler/crawl.js';
import { keywordMatches, normalizeCrawlUrl } from '../crawler/content.js';
import { createCrawlService } from '../services/crawlService.js';
import { validateCrawlOptions } from '../validators/crawlValidator.js';
import { textPdf } from '../test-support/pdf-fixtures.js';

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return `http://127.0.0.1:${server.address().port}`;
}

async function waitForJob(service, id) {
  for (let i = 0; i < 500; i += 1) {
    const job = await service.get(id);
    if (job.status !== 'running') return job;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error('Crawl did not complete within 10 seconds.');
}

test('keywords use Unicode word boundaries and treat custom terms literally', () => {
  const keywords = ['AI', 'maskininlärning', 'C++'];
  assert.deepEqual(keywordMatches('mail Thailand detalj', keywords), []);
  assert.deepEqual(keywordMatches('ÅAI AIå', keywords), []);
  assert.deepEqual(keywordMatches('AI-baserad maskininlärning med C++', keywords).map(({ keyword }) => keyword), keywords);
});

test('URL scope rejects external hosts, credentials, ports and documents', () => {
  const base = 'https://malmo.se/';
  const hosts = ['malmo.se'];
  assert.equal(normalizeCrawlUrl('/nyhet?utm_source=test&page=2#text', base, hosts), 'https://malmo.se/nyhet?page=2');
  for (const value of ['https://malmo.se.evil.example/', 'https://malmo.se:1234/', 'https://user@malmo.se/', '/policy.pdf', 'mailto:info@malmo.se']) {
    assert.equal(normalizeCrawlUrl(value, base, hosts), null);
  }
});

test('input validation prevents arbitrary URLs and unbounded crawls', () => {
  const municipalities = [{ id: 'malmo' }];
  for (const input of [[], { municipalityIds: [] }, { municipalityIds: ['unknown'] }, { urls: ['http://localhost'] },
    { maxDepth: -1 }, { maxPagesPerMunicipality: 100001 }, { keywords: [''] }, { keywords: [1] },
    { since: '2025-02-30' }, { maxConcurrentSites: 0 }, { maxPdfsPerAiPage: 6 }]) {
    assert.throws(() => validateCrawlOptions(input, municipalities), { status: 400 });
  }
  assert.deepEqual(validateCrawlOptions({ keywords: [' AI ', 'AI'], maxDepth: 0 }, municipalities).keywords, ['AI']);
});

test('real Crawlee + Express: discovery, robots, results, limits, errors and persistence', { timeout: 30_000 }, async (t) => {
  const dataDirectory = await mkdtemp(path.join(os.tmpdir(), 'kommun-crawler-test-'));
  t.after(() => rm(dataDirectory, { recursive: true, force: true }));
  const requests = [];
  const pdfBytes = await textPdf();
  const fixture = createServer((req, res) => {
    requests.push(req.url);
    if (req.url === '/robots.txt') {
      res.writeHead(200, { 'content-type': 'text/plain' });
      return res.end('User-agent: *\nDisallow: /blocked\n');
    }
    if (req.url === '/ai-policy.pdf') {
      res.writeHead(200, { 'content-type': 'application/pdf' });
      return res.end(pdfBytes);
    }
    res.setHeader('content-type', 'text/html; charset=utf-8');
    if (req.url === '/') return res.end(`<html><title>Testkommun</title><body>
      <nav>AI i navigeringen</nav><main><h1>Välkommen</h1><a href="/news">Nyheter</a>
      <a href="/blocked">Skyddad sida</a><a href="/file.pdf">Rapport</a>
      <a href="http://localhost:${fixture.address().port}/offsite">Extern</a></main></body></html>`);
    if (req.url === '/news') return res.end('<html><title>Nyheter</title><body><main><p>Kommunens nyheter</p><a href="/article">Framtidens tjänster</a><a href="/missing">Arkiv</a></main></body></html>');
    if (req.url === '/article') return res.end(`<html><title>Framtiden med AI</title><meta property="article:published_time" content="2026-10-01">
      <body><nav>Copilot</nav><main><h1>AI-strategi</h1><p>Vi använder artificiell intelligens och maskininlärning.</p>
      <script>Hemlig scripttext</script><a href="/article?utm_source=duplicate#top">Samma sida</a>
      <a href="/ai-policy.pdf">AI policy</a><a href="/blocked.pdf">AI rapport</a></main></body></html>`);
    res.writeHead(404);
    return res.end('<html><body><main>AI not found</main></body></html>');
  });
  const sourceUrl = await listen(fixture);
  t.after(() => new Promise((resolve) => fixture.close(resolve)));
  const municipalities = [{ id: 'test', name: 'Testkommun', municipalityCode: '0000', allowedHosts: ['127.0.0.1'], startUrls: [sourceUrl] }];
  const crawl = (options) => crawlMunicipality({ ...options, delaySecs: 0 });
  const service = await createCrawlService({ dataDirectory, municipalities, crawl });
  const api = createApp(service).listen(0, '127.0.0.1');
  await once(api, 'listening');
  t.after(() => new Promise((resolve) => api.close(resolve)));
  const apiUrl = `http://127.0.0.1:${api.address().port}`;

  assert.equal((await fetch(`${apiUrl}/health`)).status, 200);
  assert.deepEqual(await (await fetch(apiUrl)).json(), { message: 'Kommun-kartan API' });
  const config = await (await fetch(`${apiUrl}/api/crawler/config`)).json();
  assert.equal(config.municipalities[0].id, 'test');
  const startResponse = await fetch(`${apiUrl}/api/crawls`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ maxPagesPerMunicipality: 10 }),
  });
  assert.equal(startResponse.status, 202);
  const started = await startResponse.json();
  assert.equal(startResponse.headers.get('location'), started.statusUrl);
  const conflict = await fetch(`${apiUrl}/api/crawls`, { method: 'POST' });
  assert.equal(conflict.status, 409);
  const completed = await waitForJob(service, started.id);
  assert.equal(completed.status, 'completed_with_errors');
  assert.equal(completed.pagesCrawled, 3);
  assert.equal(completed.failedPages, 1);
  assert.equal(completed.municipalities[0].pagesCrawled, 3);
  assert.equal(completed.municipalities[0].resultCount, 1);
  assert.ok(completed.robotsSkipped >= 1);
  const status = await (await fetch(`${apiUrl}${started.statusUrl}`)).json();
  assert.equal(status.id, started.id);
  assert.equal(status.resultCount, 1);
  assert.equal(status.documentCount, 2);
  assert.equal(status.pdfCount, 1);
  for (const field of ['results', 'documents', 'pages', 'pdfs']) assert.ok(!(field in status));
  const listed = await (await fetch(`${apiUrl}/api/crawls`)).json();
  assert.deepEqual(listed, [status]);
  const coverage = await (await fetch(`${apiUrl}${started.statusUrl}/coverage`)).json();
  assert.equal(coverage.collectedCount, 1);
  assert.equal(coverage.allMunicipalitiesCollected, true);
  assert.equal(coverage.municipalities[0].sourcePages.length, 3);
  const { results } = await (await fetch(`${apiUrl}${started.resultsUrl}`)).json();
  assert.equal(results.length, 1);
  assert.equal(results[0].municipalityCode, '0000');
  assert.equal(results[0].id, createHash('sha256').update(`0000:${results[0].url}`).digest('hex'));
  assert.equal(results[0].reviewStatus, 'unreviewed');
  assert.equal(results[0].publishedAt, '2026-10-01');
  assert.ok(results[0].matchedKeywords.includes('maskininlärning'));
  assert.ok(results[0].snippets.some((snippet) => snippet.includes('artificiell intelligens')));
  assert.ok(!results[0].text.includes('Hemlig scripttext'));
  assert.ok(!results[0].matchedKeywords.includes('Copilot'));
  const documentResponse = await fetch(`${apiUrl}${started.statusUrl}/documents`);
  const { documents } = await documentResponse.json();
  assert.equal(documents.length, 2);
  const pdf = documents.find(({ contentType }) => contentType === 'application/pdf');
  assert.equal(pdf.sourceUrl, `${sourceUrl}/ai-policy.pdf`);
  assert.equal(pdf.id, createHash('sha256').update(`0000:${pdf.sourceUrl}`).digest('hex'));
  assert.equal(pdf.sourcePageUrl, `${sourceUrl}/article`);
  assert.equal(pdf.publishedAt, null);
  assert.equal(pdf.sourcePagePublishedAt, '2026-10-01');
  const pdfResults = await (await fetch(`${apiUrl}${started.statusUrl}/pdfs`)).json();
  assert.equal(pdfResults.pdfs.length, 1);
  assert.equal(pdfResults.pdfs[0].documentId, pdf.id);
  assert.equal(pdfResults.pdfs[0].pages[0].method, 'text');
  assert.equal(pdfResults.blockedPdfs.length, 1);
  assert.equal(pdfResults.blockedPdfs[0].name, 'AI rapport');
  assert.equal(pdfResults.blockedPdfs[0].code, 'robots_disallowed');
  assert.ok(pdf.collectedAt);
  assert.match(pdf.sha256, /^[a-f0-9]{64}$/);
  assert.ok(documents.some(({ id }) => id === results[0].documentId));
  const downloaded = await fetch(`${apiUrl}${started.statusUrl}/documents/${pdf.id}/download`);
  assert.equal(downloaded.status, 200);
  assert.equal(downloaded.headers.get('x-content-type-options'), 'nosniff');
  assert.ok(downloaded.headers.get('content-disposition').includes(pdf.filename));
  assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()), pdfBytes);
  const missingDocument = await fetch(`${apiUrl}${started.statusUrl}/documents/missing/download`);
  assert.equal(missingDocument.status, 404);
  assert.deepEqual(await missingDocument.json(), { error: 'Document not found.' });
  assert.ok(!requests.includes('/blocked.pdf'));
  for (const blocked of ['/blocked', '/file.pdf', '/offsite']) assert.ok(!requests.includes(blocked));

  const repeated = await service.start({ maxPagesPerMunicipality: 10 });
  await waitForJob(service, repeated.id);
  assert.equal((await service.results(repeated.id)).results[0].id, results[0].id);
  const limited = await service.start({ maxPagesPerMunicipality: 1, incremental: false });
  assert.equal((await waitForJob(service, limited.id)).pagesCrawled, 1);
  assert.equal((await service.results(limited.id)).results.length, 0);
  const shallow = await service.start({ maxDepth: 1, incremental: false });
  assert.equal((await waitForJob(service, shallow.id)).pagesCrawled, 2);
  assert.equal((await service.results(shallow.id)).results.length, 0);

  const filename = path.join(dataDirectory, `${started.id}.json`);
  const interrupted = JSON.parse(await readFile(filename, 'utf8'));
  interrupted.status = 'running';
  await writeFile(filename, JSON.stringify(interrupted));
  const restarted = await createCrawlService({ dataDirectory, municipalities, crawl });
  assert.equal((await restarted.get(started.id)).status, 'interrupted');
  assert.deepEqual((await restarted.results(started.id)).results, results);
  assert.deepEqual((await restarted.documents(started.id)).documents, documents);
  assert.equal((await restarted.list()).length, 4);
  assert.equal((await fetch(`${apiUrl}/api/crawls/not-a-job`)).status, 404);
  const malformed = await fetch(`${apiUrl}/api/crawls`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{invalid',
  });
  assert.equal(malformed.status, 400);
  assert.deepEqual(await malformed.json(), { error: 'Invalid JSON request body.' });
  const oversized = await fetch(`${apiUrl}/api/crawls`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ keywords: ['x'.repeat(33 * 1024)] }),
  });
  assert.equal(oversized.status, 413);
  assert.deepEqual(await oversized.json(), { error: 'Request body exceeds 32 KB.' });
});
