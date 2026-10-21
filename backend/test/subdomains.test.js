import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { crawlMunicipality } from '../crawler/crawl.js';
import { normalizeCrawlUrl } from '../crawler/content.js';
import { MunicipalHttpClient } from '../crawler/http-client.js';
import { isMunicipalHost } from '../crawler/scope.js';
import { textPdf } from '../test-support/pdf-fixtures.js';

test('municipal scope includes nested subdomains and www aliases, with DNS label boundaries', () => {
  for (const roots of [['malmo.se'], ['www.malmo.se']]) {
    for (const host of ['malmo.se', 'www.malmo.se', 'pedagog.malmo.se', 'news.research.malmo.se', 'PEDAGOG.MALMO.SE.']) {
      assert.equal(isMunicipalHost(host, roots), true, host);
    }
    for (const host of ['notmalmo.se', 'malmo.se.evil.example', 'malmo.seevil.example', 'lund.se', 'se']) {
      assert.equal(isMunicipalHost(host, roots), false, host);
    }
  }
  assert.equal(isMunicipalHost('127.0.0.1', ['127.0.0.1']), true);
  assert.equal(isMunicipalHost('foo.127.0.0.1', ['127.0.0.1']), false);
  assert.equal(isMunicipalHost('sub.localhost', ['localhost']), false);
});

test('link normalization and transport agree on subdomain scope', () => {
  const base = 'https://www.malmo.se/';
  const client = new MunicipalHttpClient({ allowedHosts: ['malmo.se'], startUrls: [base] });
  const page = 'https://pedagog.malmo.se/ai?utm_source=menu#intro';
  assert.equal(normalizeCrawlUrl(page, base, ['malmo.se']), 'https://pedagog.malmo.se/ai');
  assert.equal(client.checkScope(page).hostname, 'pedagog.malmo.se');
  const pdf = 'https://documents.research.malmo.se/policy.pdf';
  assert.equal(normalizeCrawlUrl(pdf, base, ['malmo.se'], true), pdf);
  for (const url of ['https://malmo.se.evil.example/', 'https://notmalmo.se/', 'https://pedagog.malmo.se:1234/', 'https://user@pedagog.malmo.se/']) {
    assert.equal(normalizeCrawlUrl(url, base, ['malmo.se']), null);
    assert.throws(() => client.checkScope(url), { code: 'out_of_scope' });
  }
});

test('Crawlee discovers subdomains, follows redirects and downloads documents with per-origin robots', { timeout: 20_000 }, async (t) => {
  const requests = [];
  const pdf = await textPdf();
  const server = createServer((req, res) => {
    const host = req.headers['x-fixture-host'];
    requests.push({ host, path: req.url, time: Date.now() });
    if (req.url === '/robots.txt') {
      res.setHeader('content-type', 'text/plain');
      const disallow = host === 'documents.malmo.se' ? '/private.pdf'
        : host === 'www.malmo.se' ? '/restricted' : '/private-page';
      return res.end(`User-agent: KommunKartanBot\nDisallow: ${disallow}\n`);
    }
    res.setHeader('content-type', 'text/html; charset=utf-8');
    if (host === 'documents.malmo.se' && req.url === '/') return res.end('<html><title>Documents</title><main>Municipal documents</main></html>');
    if (host === 'www.malmo.se' && req.url === '/') return res.end(`<html><title>Testkommun</title><main>
      <a href="https://innovation.malmo.se/ai">Innovation</a>
      <a href="/redirect">Nyheter</a><a href="/external-redirect">Kontakt</a>
      <a href="https://notmalmo.se/">Extern</a><a href="https://malmo.se.evil.example/">Extern</a>
      </main></html>`);
    if (host === 'www.malmo.se' && req.url === '/redirect') {
      res.writeHead(302, { location: 'https://innovation.malmo.se/ai' });
      return res.end();
    }
    if (host === 'www.malmo.se' && req.url === '/external-redirect') {
      res.writeHead(302, { location: 'https://malmo.se.evil.example/private' });
      return res.end();
    }
    if (host === 'innovation.malmo.se' && req.url === '/ai') return res.end(`<html><title>AI i kommunen</title><main>
      <p>Artificiell intelligens i verksamheten.</p>
      <a href="https://news.research.malmo.se/future">Framtiden</a>
      <a href="/restricted">Utveckling</a><a href="/private-page">Intern sida</a>
      <a href="https://documents.malmo.se/policy.pdf">AI-policy</a>
      <a href="https://documents.malmo.se/private.pdf">AI-rapport</a>
      </main></html>`);
    if (host === 'innovation.malmo.se' && req.url === '/restricted') return res.end('<html><title>AI-utveckling</title><main>AI i framtiden</main></html>');
    if (host === 'news.research.malmo.se' && req.url === '/future') return res.end('<html><title>Framtid med AI</title><main>Generativ AI</main></html>');
    if (host === 'documents.malmo.se' && req.url === '/policy.pdf') {
      res.setHeader('content-type', 'application/pdf');
      return res.end(pdf);
    }
    res.writeHead(404);
    return res.end('Unexpected test request');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));

  // Route the virtual municipal hosts to a local HTTP server. This exercises
  // the real transport/redirect/robots code without external DNS or traffic.
  const realFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', (input, options) => {
    const url = new URL(input);
    return realFetch(`http://127.0.0.1:${server.address().port}${url.pathname}${url.search}`, {
      ...options, headers: { ...options.headers, 'x-fixture-host': url.hostname },
    });
  });
  const articles = [];
  const documents = [];
  const errors = [];
  const skipped = [];
  await crawlMunicipality({
    municipality: { allowedHosts: ['malmo.se'], startUrls: ['https://www.malmo.se/'] },
    options: { maxPagesPerMunicipality: 10, maxDocumentsPerMunicipality: 2, maxDepth: 3, keywords: ['AI', 'artificiell intelligens'] },
    delaySecs: 0,
    onPage: async (article) => { if (article) articles.push(article); },
    onDocument: async (document) => documents.push(document),
    onError: async (error) => errors.push(error),
    onSkipped: async (url) => skipped.push(url),
  });

  assert.deepEqual(articles.map(({ url }) => url).sort(), [
    'https://innovation.malmo.se/ai', 'https://innovation.malmo.se/restricted', 'https://news.research.malmo.se/future',
  ].sort());
  assert.equal(documents.length, 1);
  assert.equal(documents[0].sourceUrl, 'https://documents.malmo.se/policy.pdf');
  assert.equal(documents[0].sourcePageUrl, 'https://innovation.malmo.se/ai');
  assert.deepEqual(documents[0].body, pdf);
  const robotHosts = requests.filter(({ path }) => path === '/robots.txt').map(({ host }) => host).sort();
  assert.deepEqual(robotHosts, ['www.malmo.se', 'innovation.malmo.se', 'news.research.malmo.se', 'documents.malmo.se'].sort());
  assert.ok(skipped.includes('https://innovation.malmo.se/private-page'));
  assert.ok(skipped.includes('https://documents.malmo.se/private.pdf'));
  assert.ok(!requests.some(({ path }) => ['/private-page', '/private.pdf'].includes(path)));
  assert.ok(!requests.some(({ host }) => ['notmalmo.se', 'malmo.se.evil.example'].includes(host)));
  assert.equal(requests.filter(({ host, path }) => host === 'innovation.malmo.se' && path === '/ai').length, 2, 'includes the main-to-subdomain redirect');
  assert.equal(errors.length, 1);
  assert.equal(errors[0].code, 'out_of_scope');
});
