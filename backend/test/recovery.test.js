import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { crawlMunicipality } from '../crawler/crawl.js';

test('Crawlee retries transient failures, records permanent blocks, and rejects challenges', { timeout: 20_000 }, async (t) => {
  const requests = new Map();
  const server = createServer((req, res) => {
    requests.set(req.url, (requests.get(req.url) || 0) + 1);
    if (req.url === '/robots.txt') return res.end('User-agent: *\nAllow: /');
    res.setHeader('content-type', 'text/html');
    if (req.url === '/retry' && requests.get('/retry') === 1) { res.writeHead(503); return res.end('busy'); }
    if (req.url === '/forbidden') { res.writeHead(403); return res.end('denied'); }
    if (req.url === '/challenge') return res.end('<title>Just a moment...</title><div id="challenge-running">AI</div>');
    res.end('<html><title>AI policy</title><body><main>Artificiell intelligens</main></body></html>');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const pages = [];
  const errors = [];
  await crawlMunicipality({
    municipality: { allowedHosts: ['127.0.0.1'], startUrls: [`${base}/retry`, `${base}/forbidden`, `${base}/challenge`] },
    options: { maxPagesPerMunicipality: 10, maxDocumentsPerMunicipality: 0, maxDepth: 0, keywords: ['AI'] },
    delaySecs: 0,
    onPage: async (page) => pages.push(page),
    onError: async (error) => errors.push(error),
    onSkipped: async () => {},
  });
  assert.equal(pages.length, 1);
  assert.equal(requests.get('/retry'), 2);
  assert.equal(requests.get('/forbidden'), 1);
  assert.ok(errors.some(({ code, attempts, statusCode }) => code === 'blocked' && attempts === 1 && statusCode === 403));
  assert.ok(errors.some(({ code }) => code === 'challenge'));
});
