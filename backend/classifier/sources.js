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
// Notes that an image was made with AI say nothing about the municipality's AI work.
const noisePattern = /(?:skapad|skapade|genererad|genererade|gjord|framtagen)(?: med hjälp av| med| av) (?:generativ )?AI(?![\p{L}\p{N}_])|AI-genererade? (?:bild|bilder|illustration|illustrationer)/giu;
const blank = (text, pattern) => text.replace(pattern, (match) => ' '.repeat(match.length));
const searchableText = (text) => blank(blank(text, linkPattern), noisePattern);
// A page must still mention AI or open data once menus, links and image notes
// are gone. Acronyms must be in capitals: "ai" is a word in Albanian and OCR noise.
const acronyms = ['AI', 'LLM'];
const aiTerms = [termPattern(defaultKeywords.filter((term) => !acronyms.includes(term))), new RegExp(termPattern(acronyms).source, 'gu')];
const mentionsAi = (text) => aiTerms.some((pattern) => text.search(pattern) >= 0);
// Library catalogues and search result pages list titles, not municipal work.
const listingUrl = /arenaportlet|\/(?:results|search|sok|sokresultat)(?:[/?#]|$)|[?&](?:q|query|search)=/i;
const shingleWords = 6;

// Text repeated on many pages of one municipality (menus, footers, teaser
// lists) is blanked out, so a menu item such as "AI i undervisningen" does not
// make every page in that section an AI source. A run of six words counts as
// repeated when it is found on at least 3 % of the pages, and at least 5.
// Same length, so positions still point into the original text.
export function removeBoilerplate(texts) {
  const minimumPages = Math.max(5, Math.ceil(texts.length * 0.03));
  const pages = texts.map((text) => {
    const tokens = [...text.matchAll(/\S+/gu)];
    const keys = tokens.slice(0, Math.max(0, tokens.length - shingleWords + 1))
      .map((_, i) => tokens.slice(i, i + shingleWords).map(([word]) => word.toLowerCase()).join(' '));
    return { tokens, keys };
  });
  const counts = new Map();
  for (const { keys } of pages) for (const key of new Set(keys)) counts.set(key, (counts.get(key) ?? 0) + 1);
  return texts.map((text, index) => {
    const { tokens, keys } = pages[index];
    const repeated = new Array(tokens.length).fill(false);
    keys.forEach((key, i) => { if (counts.get(key) >= minimumPages) repeated.fill(true, i, i + shingleWords); });
    if (!repeated.includes(true)) return text;
    let result = '';
    let from = 0;
    tokens.forEach((token, i) => {
      if (!repeated[i]) return;
      result += text.slice(from, token.index) + ' '.repeat(token[0].length);
      from = token.index + token[0].length;
    });
    return result + text.slice(from);
  });
}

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
  for (const { index } of searchableText(text).matchAll(allTerms)) {
    const start = Math.max(0, index - 600);
    const end = Math.min(text.length, index + 900);
    const last = windows.at(-1);
    if (last && start <= last.end) last.end = Math.max(last.end, end); else windows.push({ start, end });
    if (windows.reduce((sum, window) => sum + window.end - window.start, 0) >= limit) break;
  }
  if (!windows.length) return text.slice(0, limit);
  return windows.map(({ start, end }) => text.slice(start, end)).join(' … ').slice(0, limit);
}

// Chooses what one request sends to the model. Catalogue and search pages are
// left out, menus and other repeated text are removed, and only pages that
// still mention AI or open data are kept. The best few sources for each
// criterion come first, then the rest by relevance, within the character
// budget. Sources are numbered S1, S2, … for citation.
export function selectSources(records, limits = classificationLimits) {
  const pages = records.filter(({ url }) => !listingUrl.test(url ?? ''));
  const texts = pages.map(({ text }) => redactPersonalData(text));
  const contents = removeBoilerplate(texts);
  const candidates = pages.flatMap((record, index) => {
    const searchable = searchableText(contents[index]);
    if (!mentionsAi(searchable)) return [];
    const hits = Object.fromEntries(criterionPatterns.map(({ id, pattern }) => [id, [...searchable.matchAll(pattern)].length]));
    const relevance = Object.values(hits).reduce((sum, count) => sum + Math.min(count, 5), 0) + Math.min(record.score ?? 0, 10);
    const limit = record.type === 'pdf' ? limits.maxCharactersPerPdf : limits.maxCharactersPerPage;
    const sent = excerpt(contents[index], limit).replace(/ {2,}/g, ' ').trim();
    return [{ record, text: texts[index], hits, relevance, excerpt: sent }];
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
