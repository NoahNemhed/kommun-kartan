import './browsers.js';
import { botName } from './http-client.js';

// Rendering only needs the DOM text and links. Skipping these resource types
// keeps a browser render to the page, its scripts and the data they request.
const skippedResources = new Set(['image', 'media', 'font', 'stylesheet']);
const minReadableCharacters = 50;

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

// Every browser request passes the same scope, robots and per-site pacing
// policy as Cheerio requests. Requests are fetched here without following
// redirects, so each redirect target is checked BEFORE the browser goes there.
// Blocked requests are aborted, never retried through another route.
export function createRenderPolicy(client) {
  let blockedRequests = 0;
  const block = (route) => { blockedRequests += 1; return route.abort('blockedbyclient'); };
  return {
    get blockedRequests() { return blockedRequests; },
    async route(route) {
      const request = route.request();
      if (!/^https?:/i.test(request.url())) return route.continue();
      if (skippedResources.has(request.resourceType())) return route.abort('blockedbyclient');
      let response;
      try {
        const signal = AbortSignal.timeout(30_000);
        const url = await client.allowed(request.url(), signal);
        await client.throttle(signal, url);
        response = await route.fetch({ maxRedirects: 0, timeout: 30_000 });
        const location = response.headers().location;
        if (response.status() >= 300 && response.status() < 400 && location) {
          await client.allowed(new URL(location, url).href, signal);
        }
      } catch {
        return block(route);
      }
      return route.fulfill({ response });
    },
  };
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
