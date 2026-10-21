import { XMLParser } from 'fast-xml-parser';
import { gunzipSync } from 'node:zlib';
import { keywordMatches, normalizeCrawlUrl } from './content.js';

export const siteKey = (value) => {
  const url = new URL(value);
  return `${url.hostname.replace(/^www\./, '')}${url.port ? `:${url.port}` : ''}`;
};
export const decoded = (value) => { try { return decodeURI(value); } catch { return value; } };
export const aiLinkScore = (url, name, keywords) => {
  const fold = (value) => value.normalize('NFD').replace(/\p{M}/gu, '').replace(/[-_/]+/g, ' ');
  return keywordMatches(fold(`${decoded(url)} ${name}`), keywords.map(fold)).length;
};

export function parseSince(value = '2025') {
  if (typeof value !== 'string' || !/^\d{4}(?:-\d{2}-\d{2})?$/.test(value)) throw new Error('since must be a year or YYYY-MM-DD.');
  const date = value.length === 4 ? `${value}-01-01` : value;
  if (!Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) throw new Error('since must be a valid calendar date.');
  return date;
}

export function isBeforeSince(value, since) {
  if (!since) return false;
  const path = decoded(new URL(value).pathname);
  const dates = [...path.matchAll(/(?:^|[^\d])((?:19|20)\d{2})(?:[-/_.](0[1-9]|1[0-2])(?:[-/_.](0[1-9]|[12]\d|3[01]))?)?(?=$|[^\d])/g)];
  if (!dates.length) return false;
  // A year-only URL may be from anywhere in that year; don't invent its date.
  const latest = dates.map(([, year, month, day]) => !month ? `${year}-12-31`
    : !day ? new Date(Date.UTC(Number(year), Number(month), 0)).toISOString().slice(0, 10)
      : `${year}-${month}-${day}`).sort().at(-1);
  return latest < since;
}

export function pdfIdentity(value) {
  const url = new URL(value);
  url.hostname = url.hostname.replace(/^www\./, '');
  url.hash = '';
  for (const key of [...url.searchParams.keys()]) {
    if (/^(downloadmode|utm_.*|fbclid|gclid)$/i.test(key)) url.searchParams.delete(key);
  }
  url.searchParams.sort();
  return url.href;
}

const list = (value) => !value ? [] : Array.isArray(value) ? value : [value];
const xml = new XMLParser({ ignoreAttributes: true, removeNSPrefix: true, processEntities: true });

export async function discoverSitemap({ origin, client, allowedHosts, maxFiles = 20, maxUrls = 50_000 }) {
  const rules = await client.getRobots(origin);
  const advertised = rules.getSitemaps();
  const queue = (advertised.length ? advertised : [new URL('/sitemap.xml', origin).href]).map((url) => ({ url, depth: 0 }));
  const seen = new Set();
  const entries = new Map();
  const errors = [];
  let truncated = false;
  while (queue.length && seen.size < maxFiles && entries.size < maxUrls) {
    const { url, depth } = queue.shift();
    if (seen.has(url)) continue;
    if (depth > 3) { truncated = true; continue; }
    try { client.checkScope(url); } catch { continue; }
    seen.add(url);
    try {
      const response = await client.sendRequest({ url, responseType: 'buffer' });
      let bytes = response.body;
      if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = gunzipSync(bytes, { maxOutputLength: 20 * 1024 * 1024 });
      const source = bytes.toString('utf8');
      if (/<!DOCTYPE/i.test(source)) throw new Error('Sitemaps with DTD declarations are not supported.');
      const tree = xml.parse(source);
      for (const child of list(tree.sitemapindex?.sitemap)) {
        if (typeof child.loc === 'string') queue.push({ url: new URL(child.loc, url).href, depth: depth + 1 });
      }
      for (const entry of list(tree.urlset?.url)) {
        if (typeof entry.loc !== 'string') continue;
        const normalized = normalizeCrawlUrl(entry.loc, url, allowedHosts, true);
        if (normalized && entries.size < maxUrls) entries.set(normalized, { url: normalized, lastmod: entry.lastmod ?? null, sitemapUrl: url });
      }
    } catch (error) {
      if (!['not_found'].includes(error.code)) errors.push({ url, code: error.code || 'sitemap_error', message: error.message });
    }
  }
  return { entries: [...entries.values()], sitemapFiles: seen.size, errors, truncated: truncated || queue.length > 0 || entries.size >= maxUrls };
}
