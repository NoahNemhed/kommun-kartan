import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { load } from 'cheerio';
import { crawlMunicipality } from '../crawler/crawl.js';
import { createRenderPolicy, isClientRenderedShell, withBrowserSlot } from '../crawler/rendering.js';

async function listen(server, host) {
  server.listen(0, host);
  await once(server, 'listening');
  return `http://${host}:${server.address().port}`;
}

async function reactLikeSite(t) {
  const requests = [];
  const outside = [];
  const external = createServer((req, res) => { outside.push(req.url); res.end(''); });
  const outsideBase = await listen(external, 'localhost');
  const app = `(async () => {
    const injected = document.createElement('script'); injected.src = '${outsideBase}/tracker.js'; document.head.append(injected);
    const redirected = document.createElement('script'); redirected.src = '/redirect.js'; document.head.append(redirected);
    try { await fetch('/private-data.json'); } catch {}
    const data = await (await fetch('/old-content.json')).json();
    document.getElementById('root').innerHTML = '<main><h1>' + data.title + '</h1><p>' + data.text + '</p><a href="/ai-sida">AI-sida</a></main>';
  })();`;
  const server = createServer((req, res) => {
    requests.push(req.url);
    if (req.url === '/robots.txt') return res.end('User-agent: *\nDisallow: /private-data.json\n');
    if (req.url === '/sitemap.xml') { res.statusCode = 404; return res.end(); }
    if (req.url === '/app.js') { res.setHeader('content-type', 'text/javascript'); return res.end(app); }
    if (req.url === '/old-content.json') { res.writeHead(301, { location: '/api/content.json' }); return res.end(); }
    if (req.url === '/redirect.js') { res.writeHead(302, { location: `${outsideBase}/redirected.js` }); return res.end(); }
    if (req.url === '/api/content.json') {
      res.setHeader('content-type', 'application/json');
      return res.end(JSON.stringify({ title: 'AI i kommunen', text: 'Vi testar maskininlärning i skolan.' }));
    }
    res.setHeader('content-type', 'text/html; charset=utf-8');
    if (req.url === '/') return res.end('<html><head><title>App</title></head><body><div id="root"></div><noscript>Aktivera JavaScript</noscript><script src="/app.js"></script></body></html>');
    if (req.url === '/ai-sida') return res.end('<html><body><main><h1>AI-policy</h1><p>Kommunens AI-policy gäller alla.</p></main></body></html>');
    res.statusCode = 404;
    return res.end();
  });
  const base = await listen(server, '127.0.0.1');
  t.after(() => Promise.all([server, external].map((entry) => new Promise((resolve) => entry.close(resolve)))));
  return { base, requests, outside };
}

async function crawl(base, options, extra = {}) {
  const result = { articles: [], archives: [], errors: [], sites: [] };
  await crawlMunicipality({
    municipality: { id: 'testkommun', allowedHosts: ['127.0.0.1'], startUrls: [`${base}/`] },
    options: { maxPagesPerMunicipality: 10, maxDepth: 2, maxDocumentsPerMunicipality: 0, keywords: ['AI', 'maskininlärning'], ocr: false, ...options },
    delaySecs: 0,
    async onPage(article, archive) { if (article) { result.articles.push(article); result.archives.push(archive); } },
    async onSite(site) { result.sites.push(site); },
    async onError(error) { result.errors.push(error); },
    async onSkipped() {},
    ...extra,
  });
  return result;
}

test('shell detection separates client-rendered apps from server HTML', () => {
  assert.equal(isClientRenderedShell(load('<body><div id="root"></div><script src="/main.js"></script></body>')), true);
  assert.equal(isClientRenderedShell(load('<body><div id="root">Laddar…</div><script type="module">import "/a.js"</script></body>')), true);
  assert.equal(isClientRenderedShell(load('<body><main>Kommunen informerar om artificiell intelligens i skolan och vården.</main><script src="/a.js"></script></body>')), false);
  assert.equal(isClientRenderedShell(load('<body><div></div><script type="application/json">{}</script></body>')), false);
});

test('client-rendered pages are rendered with Playwright under the same scope and robots policy', { timeout: 60_000 }, async (t) => {
  const { base, requests, outside } = await reactLikeSite(t);
  const { articles, archives, errors, sites } = await crawl(base, {});
  const rendered = articles.find(({ url }) => url === `${base}/`);
  assert.ok(rendered, 'rendered app page is recorded');
  assert.equal(rendered.extractionMethod, 'browser_rendered');
  assert.deepEqual(rendered.matchedKeywords, ['AI', 'maskininlärning']);
  assert.match(archives[articles.indexOf(rendered)].body, /Vi testar maskininlärning/);
  // A link that only exists in the rendered DOM is followed as normal server HTML.
  const linked = articles.find(({ url }) => url === `${base}/ai-sida`);
  assert.ok(linked, 'link from rendered DOM is crawled');
  assert.equal(linked.extractionMethod, undefined);
  assert.ok(requests.includes('/api/content.json'), 'in-scope redirect is followed');
  assert.ok(!requests.includes('/private-data.json'), 'robots-disallowed browser request is blocked');
  assert.deepEqual(outside, [], 'out-of-scope and redirected browser requests are blocked');
  assert.equal(sites.at(-1).pagesRendered, 1);
  assert.deepEqual(errors, []);
});

test('with rendering disabled a client-rendered page is reported instead of counted as clean', { timeout: 30_000 }, async (t) => {
  const { base, requests } = await reactLikeSite(t);
  const { articles, errors } = await crawl(base, { render: false });
  assert.deepEqual(articles, []);
  assert.deepEqual(errors.map(({ code, url }) => ({ code, url })), [{ code: 'client_rendered_page', url: `${base}/` }]);
  assert.ok(!requests.includes('/app.js'), 'no browser ran');
});

test('a browser that cannot start is reported per page and does not fail the site', { timeout: 60_000 }, async (t) => {
  const { base } = await reactLikeSite(t);
  const launchContext = { launchOptions: { headless: true, executablePath: path.join(os.tmpdir(), 'missing-chromium.exe') } };
  const { articles, errors, sites } = await crawl(base, {}, { launchContext });
  assert.deepEqual(articles, []);
  assert.deepEqual(errors.map(({ code, url }) => ({ code, url })), [{ code: 'render_failed', url: `${base}/` }]);
  assert.match(errors[0].message, /^Browser rendering failed: /);
  assert.equal(sites.at(-1).status, 'completed');
});

test('only one browser runs at a time across sites', async () => {
  let active = 0;
  let peak = 0;
  const task = () => withBrowserSlot(async () => {
    active += 1;
    peak = Math.max(peak, active);
    await new Promise((resolve) => setTimeout(resolve, 20));
    active -= 1;
  });
  await Promise.all([task(), task(), task()]);
  assert.equal(peak, 1);
  await assert.rejects(withBrowserSlot(async () => { throw new Error('launch failed'); }), /launch failed/);
  await withBrowserSlot(async () => {}); // A failed task releases its slot.
});

test('a render waits for pacing only before the page, and fetches a script once', async () => {
  const throttled = [];
  const fetched = [];
  const client = { allowed: async (value) => new URL(value), throttle: async (_signal, url) => { throttled.push(url.pathname); } };
  const route = (url, resourceType) => {
    const outcome = {};
    return { outcome, request: () => ({ url: () => url, resourceType: () => resourceType, method: () => 'GET' }),
      fetch: async () => { fetched.push(new URL(url).pathname);
        return { status: () => 200, headers: () => ({ 'content-type': 'text/javascript' }), body: async () => Buffer.from('app()') }; },
      fulfill: async (value) => { outcome.fulfilled = value; },
      abort: async () => { outcome.aborted = true; } };
  };
  const policy = createRenderPolicy(client);
  const base = 'https://cache-test.example.se';
  for (const [path, type] of [['/', 'document'], ['/app.js', 'script'], ['/data.json', 'fetch'], ['/sida', 'document'], ['/app.js', 'script']]) {
    const entry = route(`${base}${path}`, type);
    await policy.route(entry);
    assert.ok(entry.outcome.fulfilled, path);
  }
  assert.deepEqual(throttled, ['/', '/sida']);
  assert.deepEqual(fetched, ['/', '/app.js', '/data.json', '/sida'], 'the second page reuses the cached script');
});
