import { createHash } from 'node:crypto';
import { classificationLimits, criteria } from '../config/criteria.js';
import { defaultKeywords } from '../crawler/content.js';
import { cleanText } from '../crawler/text.js';
import { redactPersonalData } from './privacy.js';

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const termPattern = (terms) => new RegExp(`(?<![\\p{L}\\p{N}_])(?:${terms.map(escapeRegex).join('|')})(?![\\p{L}\\p{N}_])`, 'giu');
const criterionPatterns = criteria.map(({ id, keywords }) => ({ id, pattern: termPattern(keywords) }));
const allTerms = termPattern([...new Set([...defaultKeywords, ...criteria.flatMap(({ keywords }) => keywords)])]);
const minimumCharacters = 50;
// Links are blanked out before terms are counted, so "api" in a host name
// (api.axiell.com in a library catalogue) is not taken for an open-data API.
// Same length, so positions still point into the original text.
const linkPattern = /\b(?:https?:\/\/|www\.)\S+/giu;
const withoutLinks = (text) => text.replace(linkPattern, (link) => ' '.repeat(link.length));

// Groups crawl results by municipality. The same URL, or the same text under
// several URLs (UI query parameters, encodings), is kept once: the first seen.
export function collectRecords(crawls) {
  const byMunicipality = new Map();
  const seen = new Set();
  for (const { id: crawlId, results } of crawls) {
    for (const record of results) {
      if (!record.municipalityId || typeof record.text !== 'string') continue;
      const text = cleanText(record.text);
      const textKey = createHash('sha256').update(text).digest('hex');
      const keys = [`${record.municipalityId}:url:${record.url}`, `${record.municipalityId}:text:${textKey}`];
      if (text.length < minimumCharacters || keys.some((key) => seen.has(key))) continue;
      keys.forEach((key) => seen.add(key));
      if (!byMunicipality.has(record.municipalityId)) byMunicipality.set(record.municipalityId, []);
      byMunicipality.get(record.municipalityId).push({ ...record, text, crawlId });
    }
  }
  return byMunicipality;
}

// Long texts are cut to the passages around AI and criterion terms.
export function excerpt(text, limit) {
  if (text.length <= limit) return text;
  const windows = [];
  for (const { index } of withoutLinks(text).matchAll(allTerms)) {
    const start = Math.max(0, index - 600);
    const end = Math.min(text.length, index + 900);
    const last = windows.at(-1);
    if (last && start <= last.end) last.end = Math.max(last.end, end); else windows.push({ start, end });
    if (windows.reduce((sum, window) => sum + window.end - window.start, 0) >= limit) break;
  }
  if (!windows.length) return text.slice(0, limit);
  return windows.map(({ start, end }) => text.slice(start, end)).join(' … ').slice(0, limit);
}

// Chooses what one request sends to the model: the best few sources for each
// criterion first, then the remaining sources by overall relevance, within the
// character budget. Sources are numbered S1, S2, … for citation.
export function selectSources(records, limits = classificationLimits) {
  const candidates = records.map((record) => {
    const text = redactPersonalData(record.text);
    const searchable = withoutLinks(text);
    const hits = Object.fromEntries(criterionPatterns.map(({ id, pattern }) => [id, [...searchable.matchAll(pattern)].length]));
    const relevance = Object.values(hits).reduce((sum, count) => sum + Math.min(count, 5), 0) + Math.min(record.score ?? 0, 10);
    const limit = record.type === 'pdf' ? limits.maxCharactersPerPdf : limits.maxCharactersPerPage;
    return { record, text, hits, relevance, excerpt: excerpt(text, limit) };
  });
  const byRelevance = [...candidates].sort((a, b) => b.relevance - a.relevance);
  const ordered = [...new Set([
    ...criteria.flatMap(({ id }) => byRelevance.filter(({ hits }) => hits[id] > 0).sort((a, b) => b.hits[id] - a.hits[id]).slice(0, 3)),
    ...byRelevance,
  ])];
  const selected = [];
  let total = 0;
  for (const candidate of ordered) {
    if (selected.length >= limits.maxSources) break;
    if (total + candidate.excerpt.length > limits.maxTotalCharacters) continue;
    selected.push(candidate);
    total += candidate.excerpt.length;
  }
  return selected.map(({ record, text, excerpt: sent }, index) => ({
    ref: `S${index + 1}`,
    id: record.id,
    crawlId: record.crawlId,
    url: record.url,
    title: record.title || record.name || null,
    type: record.type === 'pdf' ? 'pdf' : 'html',
    publishedAt: record.publishedAt || record.sourcePagePublishedAt || null,
    crawledAt: record.crawledAt ?? null,
    sha256: record.sha256 ?? null,
    excerpt: sent,
    text,
  }));
}
