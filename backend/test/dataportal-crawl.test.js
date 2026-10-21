import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { crawlMunicipality } from '../crawler/crawl.js';

const shell = (pageProps) => `<html><body><div id="__next"></div><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps } }).replace(/</g, '\\u003c')}</script></body></html>`;

test('Dataportal embedded AI links outrank a full sitemap queue while robots still block PDFs', { timeout: 15_000 }, async (t) => {
  const requests = [];
  let base;
  const guide = shell({ heading: 'AI i kommunen', content: '<p>Vi använder artificiell intelligens.</p>',
    blocks: [{ links: [{ slug: '/blocked.pdf', title: 'AI policy' }, { href: 'https://example.org/ai', title: 'External AI' }] }],
    translations: { text: 'Ignored translated Copilot menu' },
  });
  const server = createServer((req, res) => {
    requests.push(req.url);
    if (req.url === '/robots.txt') return res.end(`User-agent: *\nDisallow: /blocked.pdf\nSitemap: ${base}/sitemap.xml\n`);
    if (req.url === '/sitemap.xml') {
      res.setHeader('content-type', 'application/xml');
      return res.end(`<urlset>${Array.from({ length: 100 }, (_value, index) => `<url><loc>${base}/page-${index}</loc></url>`).join('')}</urlset>`);
    }
    res.setHeader('content-type', 'text/html; charset=utf-8');
    if (req.url === '/') return res.end(shell({ heading: 'Portal', blocks: [{ links: [{ slug: '/ai-guide', title: 'Guide' }] }] }));
    if (req.url === '/ai-guide') return res.end(guide);
    return res.end('<main>Neutral information</main>');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const articles = [];
  const observations = [];
  const blocked = [];
  const errors = [];
  await crawlMunicipality({
    municipality: { id: 'dataportal', type: 'external', allowedHosts: ['127.0.0.1'], startUrls: [base] },
    options: { maxPagesPerMunicipality: 3, maxDepth: 2, maxDocumentsPerMunicipality: 1, keywords: ['AI', 'artificiell intelligens', 'Copilot'], ocr: false },
    delaySecs: 0,
    async onPage(article, archive, observation) {
      observations.push(observation);
      if (article) { articles.push(article); assert.equal(archive.body.toString(), guide); }
    },
    async onBlockedPdf(pdf) { blocked.push(pdf); },
    async onError(error) { errors.push(error); },
    async onSkipped() {},
  });
  assert.equal(articles.length, 1);
  assert.equal(articles[0].url, `${base}/ai-guide`);
  assert.equal(articles[0].extractionMethod, 'embedded_json');
  assert.deepEqual(articles[0].matchedKeywords, ['AI', 'artificiell intelligens']);
  assert.ok(observations.length <= 3);
  assert.equal(blocked.length, 1);
  assert.equal(blocked[0].name, 'AI policy');
  assert.equal(blocked[0].code, 'robots_disallowed');
  assert.ok(!requests.includes('/blocked.pdf'));
  assert.deepEqual(errors, []);
});
