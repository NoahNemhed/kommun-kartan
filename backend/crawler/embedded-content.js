const maxDepth = 20;
const maxNodes = 10_000;
const maxTextLength = 100_000;
const maxLinks = 1_000;
const pageFields = ['heading', 'title', 'preamble', 'description', 'content', 'body', 'text', 'blocks'];
const textFields = new Set([...pageFields, 'label', 'intro']);
const linkFields = new Set(['slug', 'href', 'url']);
const excludedFields = /^(?:translations?|i18n|localizations?|locales?|seo|menus?|navigation|nav|scripts?|styles?|images?|metadata)/i;

// Dataportal publishes its CMS page in Next.js data while the initial body is
// empty. Read only known page fields; other crawl sources keep their own HTML.
export function prepareEmbeddedPage($, source) {
  if (source?.id !== 'dataportal' || source.type !== 'external') return false;
  const visibleBody = ($('body').length ? $('body') : $.root()).clone();
  visibleBody.find('script, style, noscript').remove();
  if (visibleBody.text().trim()) return false;

  let page;
  try {
    page = JSON.parse($('script#__NEXT_DATA__[type="application/json"]').first().text()).props?.pageProps;
  } catch {
    return false;
  }
  if (!page || typeof page !== 'object' || Array.isArray(page)) return false;

  const paragraphs = [];
  const links = new Map();
  const seenText = new Set();
  let textLength = 0;
  let nodes = 0;

  function addLink(value, label = '') {
    if (typeof value !== 'string' || links.size >= maxLinks) return;
    const href = value.trim();
    if (!href || href.length > 4_096 || /[\u0000-\u001f]/u.test(href)) return;
    if (/^[a-z][a-z\d+.-]*:/i.test(href) && !/^https?:/i.test(href)) return;
    if (!links.has(href)) links.set(href, label);
  }

  function cleanText(value) {
    // Cheerio parses this detached fragment inertly. Only plain text and link
    // attributes are copied into the document; markup is never inserted.
    const fragment = $('<div>').html(value.slice(0, maxTextLength));
    fragment.find('script, style, noscript, iframe, object, embed, template, svg').remove();
    fragment.find('a[href]').each((_index, element) => {
      addLink($(element).attr('href'), $(element).text());
    });
    fragment.find('br').replaceWith(' ');
    fragment.find('p, div, section, li, h1, h2, h3, h4').append(' ');
    return fragment.text()
      .replace(/!?\[([^\]]+)\]\(([^\s)]+)(?:\s+"[^"]*")?\)/g, (_match, label, href) => {
        addLink(href, label);
        return label;
      })
      .replace(/^\s{0,3}(?:#{1,6}\s+|>\s+|[-*+]\s+)/gm, '')
      .replace(/\*\*|__|~~|`+/g, '')
      .replace(/\s+/gu, ' ').trim();
  }

  function addText(value) {
    if (textLength >= maxTextLength) return;
    const text = cleanText(value).slice(0, maxTextLength - textLength);
    if (!text || seenText.has(text)) return;
    seenText.add(text);
    paragraphs.push(text);
    textLength += text.length;
  }

  function walk(value, depth, field) {
    if (depth > maxDepth || nodes >= maxNodes) return;
    nodes += 1;
    if (typeof value === 'string') {
      if (textFields.has(field)) addText(value);
      return;
    }
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      for (const child of value) {
        if (nodes >= maxNodes) break;
        walk(child, depth + 1, field);
      }
      return;
    }
    const label = ['title', 'label', 'heading'].map((key) => value[key]).find((text) => typeof text === 'string') || '';
    for (const [key, child] of Object.entries(value)) {
      if (nodes >= maxNodes) break;
      if (excludedFields.test(key)) continue;
      if (linkFields.has(key)) addLink(child, label);
      else walk(child, depth + 1, key);
    }
  }

  for (const field of pageFields) walk(page[field], 0, field);
  if (!paragraphs.length && !links.size) return false;

  const title = ['heading', 'title'].map((key) => page[key]).find((value) => typeof value === 'string' && value.trim());
  const titleText = title ? cleanText(title).slice(0, maxTextLength) : '';
  const main = $('<main>');
  for (const text of paragraphs) main.append($('<p>').text(text));
  for (const [href, label] of links) {
    const text = cleanText(label).slice(0, Math.min(500, maxTextLength - textLength));
    textLength += text.length;
    main.append($('<a>').attr('href', href).text(text));
  }
  ($('body').length ? $('body') : $.root()).append(main);
  if (titleText) {
    if ($('title').length) $('title').first().text(titleText);
    else $('head').append($('<title>').text(titleText));
  }
  const publishedAt = page.publishedAt || page.datePublished;
  if (typeof publishedAt === 'string' && !Number.isNaN(Date.parse(publishedAt))
    && !$('meta[property="article:published_time"]').length) {
    $('head').append($('<meta>').attr('property', 'article:published_time').attr('content', publishedAt));
  }
  return true;
}
