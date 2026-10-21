import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from 'cheerio';
import { extractArticle } from '../crawler/content.js';
import { prepareEmbeddedPage } from '../crawler/embedded-content.js';

const dataportal = { id: 'dataportal', type: 'external' };
const shell = (pageProps) => load(`<html><head><title>Dataportal</title></head><body><div id="__next"></div><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps } }).replace(/</g, '\\u003c')}</script></body></html>`);

test('Dataportal CMS shell exposes human page content and links without scripts or navigation data', () => {
  const $ = shell({
    heading: 'AI i offentlig sektor',
    preamble: 'Så kan kommuner använda ChatGPT.',
    blocks: [{ __typename: 'dataportal_Digg_RelatedContent', links: [
      { slug: '/ai', title: 'AI-stöd', description: '<p>Råd om <strong>AI</strong>.</p><script>globalThis.embeddedExecution = true;</script>' },
      { href: 'https://malmo.se/ai', label: 'Malmös arbete' },
      { url: 'https://example.org/ai', text: 'Extern källa' },
    ], content: '## ChatGPT\nLäs [vägledningen](/vagledning) och <a href="/data">öppna data</a>.',
    showMoreLink: { slug: '/mer', title: 'Läs mer' },
    translations: { text: 'TranslationOnlyAI' }, menu: { title: 'MenuOnlyAI' },
    menuItems: [{ title: 'MenuItemsOnlyAI' }], scripts: { text: 'ScriptOnlyAI' },
    }],
    seo: { title: 'SeoOnlyAI' }, i18n: { text: 'LocaleOnlyAI' },
    createdAt: '2020-01-01', updatedAt: '2026-01-01',
  });
  assert.equal(prepareEmbeddedPage($, dataportal), true);
  const article = extractArticle($, ['AI', 'ChatGPT']);
  assert.equal(article.title, 'AI i offentlig sektor');
  assert.match(article.text, /Råd om AI/);
  assert.match(article.text, /ChatGPT Läs vägledningen och öppna data/);
  assert.doesNotMatch(article.text, /TranslationOnlyAI|MenuOnlyAI|MenuItemsOnlyAI|ScriptOnlyAI|SeoOnlyAI|LocaleOnlyAI|embeddedExecution/);
  assert.equal(article.publishedAt, null);
  assert.equal(globalThis.embeddedExecution, undefined);
  assert.deepEqual(new Set($('main a').map((_index, element) => $(element).attr('href')).get()),
    new Set(['/ai', 'https://malmo.se/ai', 'https://example.org/ai', '/vagledning', '/data', '/mer']));
  assert.equal($('main script, main strong').length, 0);
  const prepared = $.html();
  assert.equal(prepareEmbeddedPage($, dataportal), false);
  assert.equal($.html(), prepared);
});

test('embedded extraction is limited to an empty Dataportal body', () => {
  for (const source of [{ id: 'malmo', type: 'municipality' }, { id: 'dataportal', type: 'municipality' }, undefined]) {
    const $ = shell({ heading: 'AI' });
    const before = $.html();
    assert.equal(prepareEmbeddedPage($, source), false);
    assert.equal($.html(), before);
  }
  const $ = shell({ heading: 'Embedded AI must not replace visible content' });
  $('body').append('<main>Visible content</main>');
  const before = $.html();
  assert.equal(prepareEmbeddedPage($, dataportal), false);
  assert.equal($.html(), before);
});

test('malformed or irrelevant embedded payloads do not modify the document', () => {
  for (const payload of ['{broken', 'null', '{}', '{"props":{"pageProps":{"seo":{"title":"AI"}}}}']) {
    const $ = load('<html><body><script id="__NEXT_DATA__" type="application/json"></script></body></html>');
    $('script').text(payload);
    const before = $.html();
    assert.equal(prepareEmbeddedPage($, dataportal), false);
    assert.equal($.html(), before);
  }
});

test('embedded content traversal bounds depth, visited nodes and text', () => {
  let deep = { text: 'TooDeepAI' };
  for (let index = 0; index < 50; index += 1) deep = { children: [deep] };
  const $ = shell({ heading: 'Safe AI heading', blocks: [deep, ...Array.from({ length: 10_100 }, (_value, index) => ({ text: `Node${index}` }))] });
  assert.equal(prepareEmbeddedPage($, dataportal), true);
  assert.doesNotMatch($('main').text(), /TooDeepAI|Node10099/);
  const long = shell({ text: 'AI '.repeat(100_000) });
  assert.equal(prepareEmbeddedPage(long, dataportal), true);
  assert.ok(long('main').text().length <= 100_000);
});

test('only explicit publication fields become article publication dates', () => {
  const $ = shell({ heading: 'AI', datePublished: '2026-09-21T10:00:00Z', createdAt: '2020-01-01' });
  assert.equal(prepareEmbeddedPage($, dataportal), true);
  assert.equal(extractArticle($, ['AI']).publishedAt, '2026-09-21T10:00:00Z');
});
