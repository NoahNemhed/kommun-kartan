import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { MunicipalHttpClient } from '../crawler/http-client.js';
import { httpFailure, retryAfterMillis } from '../crawler/failures.js';

async function fixture(t, handler) {
  const server = createServer(handler);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  return { baseUrl, municipality: { allowedHosts: ['127.0.0.1'], startUrls: [baseUrl] } };
}

test('robots, declared crawl-delay and rate limiting apply across HTML and documents', async (t) => {
  const accesses = [];
  const { baseUrl, municipality } = await fixture(t, (req, res) => {
    accesses.push({ url: req.url, time: Date.now(), bot: req.headers['user-agent'] });
    if (req.url === '/robots.txt') return res.end('User-agent: KommunKartanBot\nDisallow: /private\nCrawl-delay: 0.08\n');
    res.end('ok');
  });
  const client = new MunicipalHttpClient(municipality, { delayMs: 0 });
  await client.sendRequest({ url: `${baseUrl}/page` });
  await client.sendRequest({ url: `${baseUrl}/policy.pdf` });
  await assert.rejects(client.sendRequest({ url: `${baseUrl}/private/file.pdf` }), { code: 'robots_disallowed' });
  assert.equal(accesses.filter(({ url }) => url === '/robots.txt').length, 1);
  assert.ok(accesses.every(({ bot }) => bot === 'KommunKartanBot/1.0'));
  assert.ok(accesses[1].time - accesses[0].time >= 65);
  assert.ok(accesses[2].time - accesses[1].time >= 65);
  assert.ok(!accesses.some(({ url }) => url.includes('private')));
});

test('robots fetch failure stops page access; missing robots permits crawling', async (t) => {
  const pages = [];
  let robotsStatus = 503;
  const { baseUrl, municipality } = await fixture(t, (req, res) => {
    if (req.url === '/robots.txt') { res.writeHead(robotsStatus, { 'retry-after': '3600' }); return res.end('unavailable'); }
    pages.push(req.url);
    res.end('ok');
  });
  const failed = new MunicipalHttpClient(municipality, { delayMs: 0 });
  await assert.rejects(failed.sendRequest({ url: baseUrl }), { code: 'robots_unavailable', statusCode: 503, retryAfter: '3600' });
  assert.deepEqual(pages, []);
  robotsStatus = 404;
  const missing = new MunicipalHttpClient(municipality, { delayMs: 0 });
  assert.equal((await missing.sendRequest({ url: baseUrl })).body, 'ok');
});

test('out-of-scope and robots-disallowed redirects are rejected before access', async (t) => {
  const accesses = [];
  const { baseUrl, municipality } = await fixture(t, (req, res) => {
    accesses.push(req.url);
    if (req.url === '/robots.txt') return res.end('User-agent: *\nDisallow: /private\n');
    res.writeHead(302, { location: req.url === '/offsite' ? 'http://localhost:1234/secret' : '/private' });
    res.end();
  });
  const client = new MunicipalHttpClient(municipality, { delayMs: 0 });
  await assert.rejects(client.sendRequest({ url: `${baseUrl}/offsite` }), { code: 'out_of_scope' });
  await assert.rejects(client.sendRequest({ url: `${baseUrl}/redirect` }), { code: 'robots_disallowed' });
  assert.ok(!accesses.includes('/private'));
});

test('retry-after supports seconds and HTTP dates; only transient HTTP errors retry', () => {
  assert.equal(retryAfterMillis('5'), 5000);
  assert.equal(retryAfterMillis('Wed, 21 Oct 2026 12:00:10 GMT', Date.parse('2026-10-21T12:00:00Z')), 10000);
  assert.equal(retryAfterMillis('invalid'), 0);
  assert.equal(httpFailure(403, '/').retryable, false);
  assert.equal(httpFailure(404, '/').retryable, false);
  assert.equal(httpFailure(503, '/').retryable, true);
  assert.equal(httpFailure(429, '/').code, 'rate_limited');
});

test('HTTP 429 cooldown is honored before the next request', async (t) => {
  const times = [];
  const { baseUrl, municipality } = await fixture(t, (req, res) => {
    if (req.url === '/robots.txt') return res.end('User-agent: *\nAllow: /\n');
    times.push(Date.now());
    if (times.length === 1) { res.writeHead(429, { 'retry-after': '2.1' }); return res.end(); }
    res.end('recovered');
  });
  const client = new MunicipalHttpClient(municipality, { delayMs: 0 });
  await assert.rejects(client.sendRequest({ url: baseUrl }), { code: 'rate_limited', statusCode: 429 });
  assert.equal((await client.sendRequest({ url: baseUrl })).body, 'recovered');
  assert.ok(times[1] - times[0] >= 2050);
});
