import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { crawlMunicipality } from '../crawler/crawl.js';
import { isPdfUrl } from '../crawler/content.js';
import { aiLinkScore, isBeforeSince, parseSince, pdfIdentity } from '../crawler/discovery.js';
import { textPdf } from '../test-support/pdf-fixtures.js';
import { MunicipalHttpClient } from '../crawler/http-client.js';

async function fixture(t, handler) {
  const requests = [];
  const realFetch = globalThis.fetch;
  const server = createServer(async (req, res) => {
    const host = req.headers['x-fixture-host'];
    requests.push({ host, path: req.url, time: Date.now() });
    res.setHeader('content-type', 'text/html; charset=utf-8');
    try { await handler({ host, path: req.url, res }); }
    catch (error) { res.writeHead(500); res.end(error.message); }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  t.mock.method(globalThis, 'fetch', (input, options) => {
    const url = new URL(input);
    return realFetch(`http://127.0.0.1:${server.address().port}${url.pathname}${url.search}`, {
      ...options, headers: { ...options.headers, 'x-fixture-host': url.hostname },
    });
  });
  return requests;
}

const xml = (res, body) => { res.setHeader('content-type', 'application/xml'); res.end(body); };
const robots = (res, body = 'User-agent: *\nAllow: /') => { res.setHeader('content-type', 'text/plain'); res.end(body); };
const options = { maxPagesPerMunicipality: 20, maxDepth: 5, maxDocumentsPerMunicipality: 50, since: '2025-01-01',
  keywords: ['AI', 'artificiell intelligens', 'maskininlärning', 'ChatGPT', 'Copilot'] };
const municipality = { allowedHosts: ['malmo.se'], startUrls: ['https://www.malmo.se/'] };
const noError = async (error) => { assert.fail(JSON.stringify(error)); };

test('meeting PDF variants, dates and URL keyword ranking', () => {
  for (const url of ['https://malmo.se/a.pdf?downloadMode=open', 'https://malmo.se/a.pdf-50392', 'https://malmo.se/agendapdf?downloadMode=download']) assert.equal(isPdfUrl(url), true);
  assert.equal(pdfIdentity('https://www.malmo.se/agendapdf?downloadMode=open#top'), pdfIdentity('https://malmo.se/agendapdf?downloadMode=download'));
  assert.notEqual(pdfIdentity('https://malmo.se/documentpdf?id=1'), pdfIdentity('https://malmo.se/documentpdf?id=2'));
  assert.equal(parseSince('2023'), '2023-01-01');
  assert.throws(() => parseSince('2025-02-30'));
  assert.equal(isBeforeSince('https://malmo.se/meetings/2024-12-18/agenda', '2025-01-01'), true);
  assert.equal(isBeforeSince('https://malmo.se/archive/2025/report', '2025-09-01'), false);
  assert.equal(isBeforeSince('https://malmo.se/2025/02/report', '2025-03-01'), true);
  assert.equal(isBeforeSince('https://malmo.se/undated/report', '2025-01-01'), false);
  assert.ok(aiLinkScore('https://malmo.se/artificiell-intelligens', '', options.keywords));
  assert.ok(aiLinkScore('https://malmo.se/maskininlarning', '', options.keywords));
});

test('sitemap indexes prioritize AI pages; --limit counts HTML only and AI PDFs get the document budget first', async (t) => {
  const bytes = await textPdf('AI policy and ChatGPT usage in municipal services. Synthetic test evidence.');
  const requests = await fixture(t, ({ path, res }) => {
    if (path === '/robots.txt') return robots(res, 'User-agent: *\nAllow: /\nSitemap: https://www.malmo.se/index.xml');
    if (path === '/index.xml') return xml(res, '<sitemapindex><sitemap><loc>https://www.malmo.se/pages.xml</loc></sitemap></sitemapindex>');
    if (path === '/pages.xml') return xml(res, `<urlset>
      <url><loc>https://www.malmo.se/news/2026/neutral</loc></url>
      <url><loc>https://www.malmo.se/archive/2024/ai</loc></url>
      <url><loc>https://www.malmo.se/ai-policy</loc></url>
      <url><loc>https://www.malmo.se/ai-guidelinepdf-50392?downloadMode=open&amp;id=1</loc></url>
      </urlset>`);
    if (path === '/ai-policy') return res.end('<html><title>AI policy</title><main>AI and ChatGPT.<a href="/neutral.pdf">Minutes</a></main></html>');
    if (path.startsWith('/ai-guidelinepdf-50392')) { res.setHeader('content-type', 'application/pdf'); return res.end(bytes); }
    res.writeHead(404); res.end('Missing');
  });
  const pages = [];
  const pdfs = [];
  const sites = [];
  await crawlMunicipality({ municipality, options: { ...options, maxPagesPerMunicipality: 1, maxDocumentsPerMunicipality: 1 }, delaySecs: 0,
    onPage: async (page) => pages.push(page), onPdf: async (pdf) => pdfs.push(pdf), onSite: async (site) => sites.push(site), onError: noError, onSkipped: async () => {},
  });
  assert.deepEqual(pages.map(({ url }) => url), ['https://www.malmo.se/ai-policy']);
  assert.equal(pdfs.length, 1);
  assert.ok(pdfs[0].text.includes('ChatGPT'));
  assert.equal(pdfs[0].selectionReason, 'ai_name_or_url');
  assert.equal(pdfs[0].sourcePageUrl, null);
  assert.equal(pdfs[0].sourceSitemapUrl, 'https://www.malmo.se/pages.xml');
  assert.ok(requests.findIndex(({ path }) => path.startsWith('/ai-guidelinepdf-50392')) < requests.findIndex(({ path }) => path === '/ai-policy'), 'AI-named PDFs go before HTML');
  assert.ok(requests.some(({ path }) => path.includes('downloadMode=open&id=1')), 'XML entities decoded');
  for (const path of ['/neutral.pdf', '/archive/2024/ai', '/news/2026/neutral', '/']) assert.ok(!requests.some((request) => request.path === path), path);
  assert.ok(sites.some(({ pageLimitReached }) => pageLimitReached));
});

test('only deliberately selected PDFs are read, capped at five neutral PDFs per AI page; URL and content duplicates are skipped', async (t) => {
  const ai = await textPdf('AI policy, ChatGPT and Copilot for public services. Synthetic source fixture.');
  const neutral = await Promise.all(Array.from({ length: 7 }, (_, index) => textPdf(`Neutral attachment number ${index}. Synthetic municipal minutes without relevant keywords.`)));
  const requests = await fixture(t, ({ path, res }) => {
    if (path === '/robots.txt') return robots(res, 'User-agent: *\nDisallow: /restricted/');
    if (path === '/') return res.end(`<html><title>Municipal services</title><main>Welcome
      <a href="/meeting/ai-policy.pdf?downloadMode=open">Named policy</a>
      <a href="/meeting/ai-policy.pdf?downloadMode=download">Same policy</a>
      <a href="/copy-ai.pdf">Duplicate content</a>
      <a href="/restricted/ai-guideline.pdf">Blocked guideline</a>
      <a href="/ai-page">Current projects</a>
      ${Array.from({ length: 26 }, (_, i) => `<a href="/unrelated-${i}.pdf">Unrelated document ${i}</a>`).join('')}
      </main></html>`);
    if (path === '/ai-page') return res.end(`<html><title>AI projects</title><main>AI in municipal services.
      ${neutral.map((_, index) => `<a href="/neutral-${index}.pdf">Minutes ${index}</a>`).join('')}</main></html>`);
    if (path.startsWith('/meeting/ai-policy.pdf') || path === '/copy-ai.pdf') { res.setHeader('content-type', 'application/pdf'); return res.end(ai); }
    const match = path.match(/^\/neutral-(\d)\.pdf$/);
    if (match) { res.setHeader('content-type', 'application/pdf'); return res.end(neutral[Number(match[1])]); }
    res.writeHead(404); res.end('Missing');
  });
  const pdfs = [];
  const blockedPdfs = [];
  const duplicates = [];
  await crawlMunicipality({ municipality, options, delaySecs: 0,
    onPage: async () => {}, onPdf: async (pdf) => pdfs.push(pdf), onBlockedPdf: async (pdf) => blockedPdfs.push(pdf),
    onDuplicatePdf: async (pdf) => duplicates.push(pdf), onError: noError, onSkipped: async () => {},
  });
  assert.equal(requests.filter(({ path }) => path.startsWith('/meeting/ai-policy.pdf')).length, 1);
  assert.equal(requests.filter(({ path }) => /^\/neutral-\d\.pdf$/.test(path)).length, 5);
  assert.ok(!requests.some(({ path }) => path.startsWith('/unrelated-')));
  assert.ok(!requests.some(({ path }) => path.startsWith('/restricted/')));
  assert.equal(blockedPdfs.length, 1);
  assert.equal(blockedPdfs[0].name, 'Blocked guideline');
  assert.equal(blockedPdfs[0].code, 'robots_disallowed');
  assert.equal(duplicates.length, 1);
  assert.equal(pdfs.length, 6);
  assert.ok(pdfs.every(({ name }) => name && name !== 'PDF'));
});

test('newly discovered subdomains start while the main crawler is still running', async (t) => {
  let mainFinishedAt = 0;
  const activeSubdomains = new Set();
  let releaseMain;
  const bothSubdomainsStarted = new Promise((resolve) => { releaseMain = resolve; });
  const requests = await fixture(t, async ({ host, path, res }) => {
    if (path === '/robots.txt') return robots(res);
    if (path === '/sitemap.xml') { res.writeHead(404); return res.end(); }
    if (host === 'www.malmo.se' && path === '/') return res.end(`<html><title>Services</title><main>
      <a href="/slow">More services</a><a href="https://one.malmo.se/ai">Innovation</a>
      <a href="https://two.malmo.se/ai">Research</a></main></html>`);
    if (path === '/slow') {
      let deadline;
      try {
        await Promise.race([bothSubdomainsStarted, new Promise((_, reject) => {
          deadline = setTimeout(() => reject(new Error('Subdomains waited behind the main crawler.')), 5000);
        })]);
      } finally { clearTimeout(deadline); }
      await new Promise((resolve) => setTimeout(resolve, 40));
      mainFinishedAt = Date.now();
      return res.end('<html><title>Services</title><main>Municipal services</main></html>');
    }
    activeSubdomains.add(host);
    if (activeSubdomains.size === 2) releaseMain();
    await bothSubdomainsStarted;
    await new Promise((resolve) => setTimeout(resolve, 100));
    res.end('<html><title>AI projects</title><main>AI and ChatGPT</main></html>');
  });
  const pages = [];
  await crawlMunicipality({ municipality, options: { ...options, maxConcurrentSites: 3 }, delaySecs: 0,
    onPage: async (page) => { if (page) pages.push(page); }, onError: noError, onSkipped: async () => {},
  });
  const subdomainStarts = requests.filter(({ host, path }) => host !== 'www.malmo.se' && path === '/ai');
  assert.equal(subdomainStarts.length, 2);
  assert.ok(subdomainStarts.every(({ time }) => time < mainFinishedAt), 'subdomains must not wait for the main site');
  assert.equal(activeSubdomains.size, 2, 'both subdomain requests were in flight together');
  assert.equal(pages.length, 2);
});

test('link fallback obeys the per-site page cap and skips old URL dates', async (t) => {
  const requests = await fixture(t, ({ path, res }) => {
    if (path === '/robots.txt') return robots(res);
    if (path === '/sitemap.xml') { res.writeHead(404); return res.end(); }
    res.end(`<html><title>Services</title><main>Municipal information
      <a href="/archive/2024-12-01/ai">Older material</a>
      ${Array.from({ length: 8 }, (_, index) => `<a href="/page-${index}">Services ${index}</a>`).join('')}</main></html>`);
  });
  await crawlMunicipality({ municipality, options: { ...options, maxPagesPerMunicipality: null, maxPagesPerSite: 2 }, delaySecs: 0,
    onPage: async () => {}, onError: noError, onSkipped: async () => {},
  });
  assert.equal(requests.filter(({ path }) => !['/robots.txt', '/sitemap.xml'].includes(path)).length, 2);
  assert.ok(!requests.some(({ path }) => path.includes('2024-12-01')));
});

test('default pacing is one request per second per site, with www aliases sharing a budget', async (t) => {
  const requests = await fixture(t, ({ path, res }) => {
    if (path === '/robots.txt') return robots(res);
    res.end('ok');
  });
  const client = new MunicipalHttpClient(municipality);
  await Promise.all([
    client.sendRequest({ url: 'https://www.malmo.se/page' }),
    client.sendRequest({ url: 'https://pedagog.malmo.se/page' }),
  ]);
  const firstPages = requests.filter(({ path }) => path === '/page');
  assert.equal(firstPages.length, 2);
  assert.ok(Math.abs(firstPages[0].time - firstPages[1].time) < 500, 'independent sites do not share a rate budget');
  await client.sendRequest({ url: 'https://malmo.se/alias' });
  const mainRequests = requests.filter(({ host }) => ['www.malmo.se', 'malmo.se'].includes(host));
  for (let index = 1; index < mainRequests.length; index += 1) assert.ok(mainRequests[index].time - mainRequests[index - 1].time >= 900);
});
