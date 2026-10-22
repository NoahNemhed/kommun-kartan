import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { crawlMunicipality } from '../crawler/crawl.js';
import { siteKey } from '../crawler/discovery.js';
import { createPdfProcessor } from '../crawler/pdf.js';
import { createCrawlService } from '../services/crawlService.js';
import { textPdf } from '../test-support/pdf-fixtures.js';

async function site(t, routes) {
  const requests = [];
  const server = createServer(async (req, res) => {
    requests.push(req.url);
    const route = routes[req.url] ?? routes[req.url.split('?')[0]];
    if (req.url === '/robots.txt') return res.end('');
    if (!route) { res.statusCode = 404; return res.end(); }
    const resolved = typeof route === 'function' ? await route() : route;
    const { type = 'text/html; charset=utf-8', body } = typeof resolved === 'string' ? { body: resolved } : resolved;
    res.setHeader('content-type', type);
    return res.end(body);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return { base: `http://127.0.0.1:${server.address().port}`, requests };
}

async function crawl(base, { options, ...extra } = {}) {
  const result = { articles: [], pdfs: [], sites: [] };
  await crawlMunicipality({
    municipality: { id: 'testkommun', allowedHosts: ['127.0.0.1'], startUrls: [`${base}/`] },
    options: { maxPagesPerMunicipality: 200, maxDepth: 3, maxDocumentsPerMunicipality: 5, keywords: ['AI'], ocr: false, render: false, ...options },
    delaySecs: 0,
    async onPage(article) { if (article) result.articles.push(article); },
    async onPdf(pdf) { result.pdfs.push(pdf); },
    async onSite(entry) { result.sites.push(entry); },
    async onError() {},
    async onSkipped() {},
    ...extra,
  });
  return result;
}

test('sign-in, intranet, menu and library catalogue sections are skipped unless the URL looks AI-related', { timeout: 30_000 }, async (t) => {
  const { base, requests } = await site(t, {
    '/sitemap.xml': { type: 'application/xml', body: '<urlset></urlset>' },
    '/': '<main><a href="/intranat/start.html">Intranät</a><a href="/loggain?redirect=%2F">Logga in</a>'
      + '<a href="/mat/matsedlar.html">Matsedlar</a><a href="/intranat/ai-policy">AI-policy</a><a href="/nyheter">Nyheter</a>'
      + '<a href="/c/portal/update_language?languageId=de_DE&amp;p_l_id=407172">Deutsch</a>'
      + '<a href="/startsida?_listResult_WAR_arenaportlet_INSTANCE_x=%2FlistResult%2F%3Fwicket%3Ainterface%3D1">Bok</a>'
      + '<a href="/web/arena/titel?p_p_id=crDetailWicket&amp;p_p_lifecycle=1">Titel</a></main>',
    '/nyheter': '<main>Nyheter</main>',
    '/intranat/ai-policy': '<main>AI-policy för personal</main>',
  });
  const { sites } = await crawl(base);
  assert.ok(requests.includes('/nyheter'));
  assert.ok(requests.includes('/intranat/ai-policy'), 'AI-looking URLs bypass skip rules');
  for (const skipped of ['/intranat/start.html', '/loggain?redirect=%2F', '/mat/matsedlar.html']) assert.ok(!requests.includes(skipped), skipped);
  assert.ok(!requests.some((url) => /arenaportlet|\/c\/portal\/|p_p_id/.test(url)), 'library catalogue and portal links are not fetched');
  assert.equal(sites.at(-1).skippedByRule, 6);
});

test('large sitemaps skip pages unchanged since the last complete crawl, except AI URLs and earlier matches', { timeout: 30_000 }, async (t) => {
  const pages = Array.from({ length: 120 }, (_value, index) => `/sida-${index}`);
  let base;
  const routes = {
    '/sitemap.xml': () => ({ type: 'application/xml', body: `<urlset>${[...pages, '/ai-nyhet'].map((page, index) => (
      `<url><loc>${base}${page}</loc><lastmod>${index === 7 ? '2026-06-01' : '2025-01-01'}</lastmod></url>`)).join('')}</urlset>` }),
    '/': '<main>Start</main>',
    '/ai-nyhet': '<main>AI i kommunen</main>',
  };
  for (const page of pages) routes[page] = page === '/sida-3' ? '<main>Vi använder AI</main>' : '<main>Neutral</main>';
  const server = await site(t, routes);
  base = server.base;
  const previousState = { sites: { [siteKey(base)]: { completeCrawlAt: '2026-01-01T00:00:00.000Z' } }, matchedUrls: [`${base}/sida-3`] };
  const { articles, sites } = await crawl(base, { previousState });
  const fetched = server.requests.filter((url) => url.startsWith('/sida-') || url === '/ai-nyhet');
  assert.deepEqual(fetched.sort(), ['/ai-nyhet', '/sida-3', '/sida-7'], 'AI URL, earlier match and changed page only');
  assert.deepEqual(articles.map(({ url }) => url).sort(), [`${base}/ai-nyhet`, `${base}/sida-3`]);
  assert.equal(sites.at(-1).skippedUnchanged, 118);

  server.requests.length = 0;
  await crawl(base, { previousState, options: { incremental: false } });
  assert.equal(server.requests.filter((url) => url.startsWith('/sida-')).length, 120, 'a full crawl ignores sitemap dates');
});

test('a PDF read once is scored from cached text without parsing it again', { timeout: 30_000 }, async (t) => {
  const pdf = await textPdf('Kommunens riktlinjer för AI och Copilot i förvaltningen.');
  const { base } = await site(t, {
    '/sitemap.xml': { type: 'application/xml', body: '<urlset></urlset>' },
    '/': '<main><a href="/ai-riktlinjer.pdf">AI-riktlinjer</a></main>',
    '/ai-riktlinjer.pdf': { type: 'application/pdf', body: pdf },
  });
  const cache = new Map();
  const pdfCache = { async get(hash) { return cache.get(hash) ?? null; }, async put(hash, value) { cache.set(hash, value); } };
  const processor = createPdfProcessor({ ocrEnabled: false });
  let parsed = 0;
  const counting = { extract: (...args) => { parsed += 1; return processor.extract(...args); }, close: () => processor.close() };
  t.after(() => processor.close());

  const first = await crawl(base, { pdfCache, pdfProcessor: counting });
  assert.equal(parsed, 1);
  assert.equal(cache.size, 1);
  assert.equal(first.pdfs[0].cachedExtraction, undefined);

  const second = await crawl(base, { pdfCache, pdfProcessor: counting, options: { keywords: ['AI', 'Copilot'] } });
  assert.equal(parsed, 1, 'cached PDF is not parsed again');
  assert.equal(second.pdfs[0].cachedExtraction, true);
  assert.deepEqual(second.pdfs[0].matchedKeywords, ['AI', 'Copilot'], 'cached text is scored with current keywords');
});

test('the service saves state after a completed source and passes it to the next incremental crawl', async (t) => {
  const dataDirectory = await mkdtemp(path.join(os.tmpdir(), 'kommun-state-test-'));
  t.after(() => rm(dataDirectory, { recursive: true, force: true }));
  const municipalities = [{ id: 'malmo', municipalityCode: '1280', name: 'Malmö', websiteUrl: 'https://malmo.se/', startUrls: ['https://malmo.se/'] }];
  const received = [];
  const service = await createCrawlService({ dataDirectory, municipalities, externalSources: [],
    async crawl({ previousState, onSite, onPage }) {
      received.push(previousState);
      await onSite({ host: 'malmo.se', status: 'completed' });
      await onSite({ host: 'pedagog.malmo.se', status: 'limited' });
      await onPage({ url: 'https://malmo.se/ai', title: 'AI', matchedKeywords: ['AI'], score: 1, snippets: [], text: 'AI' },
        null, { url: 'https://malmo.se/ai', crawledAt: '2026-10-21T12:00:00Z', statusCode: 200 });
    },
  });
  const finish = async (input) => {
    const job = await service.start(input);
    for (let i = 0; i < 200 && (await service.get(job.id)).status === 'running'; i += 1) await new Promise((resolve) => setTimeout(resolve, 10));
    return service.get(job.id);
  };
  const first = await finish({});
  assert.equal(received[0], null, 'first crawl is a full crawl');
  assert.equal(first.municipalities[0].incremental, false);

  const second = await finish({});
  assert.equal(second.municipalities[0].incremental, true);
  assert.deepEqual(received[1].sites, { 'malmo.se': { completeCrawlAt: first.startedAt } }, 'a page-limited site is not marked complete');
  assert.deepEqual(received[1].matchedUrls, ['https://malmo.se/ai']);
  assert.equal(received[1].lastFullCrawlAt, first.startedAt);

  await finish({ incremental: false });
  assert.equal(received[2], null);
  await finish({ keywords: ['Copilot'] });
  assert.equal(received[3], null, 'changed keywords force a full crawl');
});

test('an incremental crawl fetches every earlier match again, even when nothing links to it', { timeout: 30_000 }, async (t) => {
  const pdf = await textPdf('Handlingsplan för AI i kommunens verksamheter.');
  const { base, requests } = await site(t, {
    '/sitemap.xml': { type: 'application/xml', body: '<urlset></urlset>' },
    '/': '<main>Start utan länkar</main>',
    '/nyheter/ai-pilot': '<main>Kommunen testar AI i hemtjänsten.</main>',
    '/handlingsplan.pdf': { type: 'application/pdf', body: pdf },
  });
  const previousState = { sites: {}, matchedUrls: [`${base}/nyheter/ai-pilot`, `${base}/handlingsplan.pdf`, `${base}/borttagen-ai-sida`] };
  const { articles, pdfs } = await crawl(base, { previousState });
  assert.deepEqual(articles.map(({ url }) => url), [`${base}/nyheter/ai-pilot`]);
  assert.deepEqual(pdfs.map(({ url, selectionReason }) => [url, selectionReason]), [[`${base}/handlingsplan.pdf`, 'previous_match']]);
  assert.ok(requests.includes('/borttagen-ai-sida'), 'a removed page is tried and then drops out');

  requests.length = 0;
  await crawl(base, { previousState, options: { incremental: false } });
  assert.ok(!requests.includes('/nyheter/ai-pilot'), 'a full crawl only follows what the site links to');
});

test('requests to a site start no more than requestsPerSecond, with that many in flight', { timeout: 30_000 }, async (t) => {
  const pages = ['/a', '/b', '/c', '/d', '/e'];
  const starts = [];
  let inFlight = 0;
  let peak = 0;
  const slow = (body) => async () => {
    starts.push(Date.now());
    peak = Math.max(peak, ++inFlight);
    await new Promise((resolve) => setTimeout(resolve, 900));
    inFlight -= 1;
    return body;
  };
  const routes = { '/sitemap.xml': { type: 'application/xml', body: '<urlset></urlset>' },
    '/': `<main>${pages.map((page) => `<a href="${page}">${page}</a>`).join('')}</main>` };
  for (const page of pages) routes[page] = slow('<main>Sida</main>');
  const { base } = await site(t, routes);
  await crawl(base, { options: { requestsPerSecond: 2 }, delaySecs: undefined });
  const gaps = starts.slice(1).map((start, index) => start - starts[index]);
  assert.equal(starts.length, pages.length);
  assert.ok(gaps.every((gap) => gap >= 450), `gaps ${gaps}`);
  assert.equal(peak, 2);
});
