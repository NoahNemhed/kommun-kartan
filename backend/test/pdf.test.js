import assert from 'node:assert/strict';
import test from 'node:test';
import { textPdf, scannedPdf } from '../test-support/pdf-fixtures.js';
import { createPdfProcessor } from '../crawler/pdf.js';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

test('extracts real PDF text and keyword score without OCR on text-rich pages', async () => {
  const processor = createPdfProcessor({ recognizeImage: () => { throw new Error('OCR should not be needed'); } });
  try {
    const result = await processor.extract(await textPdf('AI policy for municipal services\nChatGPT and Copilot support staff using AI.'), ['AI', 'ChatGPT', 'Copilot']);
    assert.equal(result.pageCount, 1);
    assert.equal(result.ocrPageCount, 0);
    assert.equal(result.extractionComplete, true);
    assert.ok(result.text.includes('ChatGPT'));
    assert.deepEqual(result.matchedKeywords, ['AI', 'ChatGPT', 'Copilot']);
    assert.equal(result.score, 4);
  } finally { await processor.close(); }
});

test('renders image-only PDF pages and sends only those pages to OCR', async () => {
  let calls = 0;
  const processor = createPdfProcessor({ recognizeImage: async (image) => {
    calls += 1;
    assert.ok(image.length > 1000);
    assert.deepEqual([...image.subarray(0, 4)], [137, 80, 78, 71]);
    return 'Kommunal AI policy. ChatGPT och Copilot.';
  } });
  try {
    const result = await processor.extract(await scannedPdf(), ['AI', 'ChatGPT']);
    assert.equal(calls, 1);
    assert.equal(result.ocrPageCount, 1);
    assert.equal(result.pages[0].method, 'ocr');
    assert.ok(result.matchedKeywords.includes('AI'));
  } finally { await processor.close(); }
});

test('OCR failures remain visible as partial extraction', async () => {
  const processor = createPdfProcessor({ recognizeImage: async () => { throw new Error('Synthetic unavailable language data'); } });
  try {
    const result = await processor.extract(await scannedPdf(), ['AI']);
    assert.equal(result.extractionComplete, false);
    assert.equal(result.pages[0].method, 'ocr_failed');
    assert.match(result.pages[0].error, /language data/);
  } finally { await processor.close(); }
});

test('real OCR engine initialization failure cannot crash the backend', { timeout: 20_000 }, async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'ocr-invalid-data-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await Promise.all(['swe', 'eng'].map((language) => writeFile(path.join(directory, `${language}.traineddata`), 'invalid synthetic data')));
  const processor = createPdfProcessor({ cacheDirectory: directory, langPath: directory });
  try {
    const result = await processor.extract(await scannedPdf(), ['AI']);
    assert.equal(result.extractionComplete, false);
    assert.equal(result.pages[0].method, 'ocr_failed');
    assert.ok(result.pages[0].error);
  } finally { await processor.close(); }
});
