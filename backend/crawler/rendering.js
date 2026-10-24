import './browsers.js';
import { botName, timeoutSignal } from './http-client.js';

// Rendering only needs the DOM text and links. Skipping these resource types
// keeps a browser render to the page, its scripts and the data they request.
const skippedResources = new Set(['image', 'media', 'font', 'stylesheet']);
const minReadableCharacters = 50;
// Scripts are the same on every page of a site; a bounded cache saves
// fetching them again for each render.
const cachedResources = new Set(['script']);
const scriptCacheEntries = 200;
const scriptCacheBytes = 5_000_000;
const scriptCache = new Map();

function cacheScript(url, response, body) {
  if (body.length > scriptCacheBytes / 10) return;
  scriptCache.delete(url);
  scriptCache.set(url, { status: response.status(), headers: response.headers(), body });
  let bytes = 0;
  for (const entry of scriptCache.values()) bytes += entry.body.length;
  for (const [key, entry] of scriptCache) {
    if (scriptCache.size <= scriptCacheEntries && bytes <= scriptCacheBytes) break;
    scriptCache.delete(key);
    bytes -= entry.body.length;
  }
}

export function readableText($) {
  const body = ($('body').length ? $('body') : $.root()).clone();
  body.find('script, style, noscript, template').remove();
  return body.text().replace(/\s+/gu, '');
}

// A client-rendered app (for example React without server rendering) sends a
// mount element and scripts, with little or no text in the initial HTML.
export function isClientRenderedShell($) {
  const scripts = $('script').filter((_index, element) => {
    const type = ($(element).attr('type') || '').trim().toLowerCase();
    return !type || type === 'module' || /(?:java|ecma)script$/.test(type);
  });
  return scripts.length > 0 && readableText($).length < minReadableCharacters;
}

// Every browser request passes the same scope and robots policy as Cheerio
// requests. Requests are fetched here without following redirects, so each
// redirect target is checked BEFORE the browser goes there. Blocked requests
// are aborted, never retried through another route. Like an ordinary browser,
// only the page itself waits for the per-site pacing; its scripts and data
// requests load straight after it.
export function createRenderPolicy(client) {
  let blockedRequests = 0;
  const block = (route) => { blockedRequests += 1; return route.abort('blockedbyclient'); };
  return {
    get blockedRequests() { return blockedRequests; },
    async route(route) {
      const request = route.request();
      if (!/^https?:/i.test(request.url())) return route.continue();
      if (skippedResources.has(request.resourceType())) return route.abort('blockedbyclient');
      const cacheable = cachedResources.has(request.resourceType()) && request.method() === 'GET';
      let response;
      const timeout = timeoutSignal(30_000);
      try {
        const { signal } = timeout;
        const url = await client.allowed(request.url(), signal);
        const cached = cacheable && scriptCache.get(url.href);
        if (cached) return route.fulfill(cached);
        if (request.resourceType() === 'document') await client.throttle(signal, url);
        response = await route.fetch({ maxRedirects: 0, timeout: 30_000 });
        const location = response.headers().location;
        if (response.status() >= 300 && response.status() < 400 && location) {
          await client.allowed(new URL(location, url).href, signal);
        }
        if (cacheable && response.status() === 200) cacheScript(url.href, response, await response.body());
      } catch {
        return block(route);
      } finally { timeout.clear(); }
      return route.fulfill({ response });
    },
  };
}

// Waits for the page's data requests to finish, or, on a page that keeps
// polling or loading analytics, until readable text is on it and then a short
// moment more, instead of the full network-idle timeout.
export async function waitForContent(page, { timeoutMs = 15_000, settleMs = 2_000 } = {}) {
  const idle = page.waitForLoadState('networkidle', { timeout: timeoutMs });
  const content = page.waitForFunction((min) => (document.body?.innerText ?? '').replace(/\s+/gu, '').length >= min,
    minReadableCharacters, { timeout: timeoutMs }).then(() => Promise.race([idle, new Promise((resolve) => setTimeout(resolve, settleMs))]));
  await Promise.race([idle, content]).catch(() => {});
  idle.catch(() => {});
  content.catch(() => {});
}

// One browser per process at a time bounds memory on small hosts; like OCR,
// rendering is rare enough that sites can wait for each other.
let browserTail = Promise.resolve();
export async function withBrowserSlot(task) {
  const previous = browserTail;
  let release;
  browserTail = new Promise((resolve) => { release = resolve; });
  await previous;
  try { return await task(); } finally { release(); }
}

export const renderLaunchContext = {
  userAgent: `${botName}/1.0`,
  launchOptions: { headless: true },
};
