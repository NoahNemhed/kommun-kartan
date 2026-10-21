import { isMunicipalHost } from './scope.js';

export const defaultKeywords = [
  'AI',
  'artificiell intelligens',
  'artificial intelligence',
  'generativ AI',
  'generative AI',
  'maskininlärning',
  'machine learning',
  'djupinlärning',
  'deep learning',
  'språkmodell',
  'språkmodeller',
  'language model',
  'language models',
  'LLM',
  'ChatGPT',
  'Copilot',
  'OpenAI',
  'chattbot',
  'chattbottar',
  'chatbot',
  'AI-användning',
  'AI-strategi',
  'AI-policy',
  'AI-projekt',
  'AI-utveckling',
  'AI-förordningen',
  // Criterion 05 (open data and APIs) needs pages that may not mention AI.
  'öppna data',
  'öppen data',
  'öppna datamängder',
  'dataportal',
  'open data',
];

const normalize = (value) => value.normalize('NFC').replace(/\s+/gu, ' ').trim();
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function keywordMatches(text, keywords) {
  return keywords.flatMap((keyword) => {
    // Unicode boundaries prevent "AI" matching "mail" or Swedish words.
    // Hyphenated expressions such as "AI-baserad" still match.
    const regex = new RegExp(`(?<![\\p{L}\\p{N}_])${escapeRegex(keyword)}(?![\\p{L}\\p{N}_])`, 'giu');
    const matches = [...text.matchAll(regex)];
    return matches.length ? [{ keyword, index: matches[0].index, count: matches.length }] : [];
  });
}

export function extractArticle($, keywords) {
  const title = normalize($('meta[property="og:title"]').attr('content') || $('title').text() || $('h1').first().text());
  const publishedAt = $('meta[property="article:published_time"]').attr('content')
    || $('meta[name="date"]').attr('content')
    || $('time[datetime]').first().attr('datetime')
    || null;
  const content = ($('main').first().length ? $('main').first()
    : $('[role="main"]').first().length ? $('[role="main"]').first()
      : $('article').first().length ? $('article').first() : $('body')).clone();
  content.find('script, style, noscript, svg, nav, header, footer, form, [hidden], [aria-hidden="true"], [role="navigation"]').remove();
  content.find('br').replaceWith(' ');
  content.find('p, div, section, article, li, h1, h2, h3, h4, td, th').append(' ');
  const fullText = normalize(content.text());
  const searchableText = `${title}\n${fullText}`;
  const matches = keywordMatches(searchableText, keywords);
  if (!matches.length) return null;

  const snippets = [...new Set(matches.slice(0, 8).map(({ index }) => (
    searchableText.slice(Math.max(0, index - 120), index + 240).trim()
  )))];
  return {
    title,
    publishedAt,
    matchedKeywords: matches.map(({ keyword }) => keyword),
    score: matches.reduce((sum, { count }) => sum + count, 0),
    snippets,
    text: fullText.slice(0, 50_000),
    textTruncated: fullText.length > 50_000,
  };
}

const nonHtmlFile = /\.(?:pdf|docx?|xlsx?|pptx?|zip|rar|7z|png|jpe?g|gif|webp|svg|ico|mp[34]|wav|css|js|xml|json|csv|ics|eps)(?:$|\/)/i;

export const isPdfUrl = (value) => /pdf(?:-\d+)?(?:$|[?#])/i.test(value);
export const isDocumentUrl = (value) => isPdfUrl(value) || /\.(?:docx?|xlsx?|pptx?|odt|ods|odp|rtf)(?:$|[?#])/i.test(value);

export function normalizeCrawlUrl(value, baseUrl, allowedHosts, allowDocuments = false) {
  try {
    const url = new URL(value, baseUrl);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
    if (!isMunicipalHost(url.hostname, allowedHosts) || url.port !== new URL(baseUrl).port) return null;
    if (nonHtmlFile.test(url.pathname) && !(allowDocuments && isDocumentUrl(url.href))) return null;
    url.hash = '';
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_|fbclid$|gclid$)/i.test(key)) url.searchParams.delete(key);
    }
    url.searchParams.sort();
    return url.href;
  } catch {
    return null;
  }
}
