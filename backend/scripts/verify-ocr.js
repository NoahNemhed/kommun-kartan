import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { PDFParse } from 'pdf-parse';
import { textPdf, scannedPdf } from '../test-support/pdf-fixtures.js';
import { createPdfProcessor } from '../crawler/pdf.js';

const directory = new URL('../data/verification/', import.meta.url);
await mkdir(directory, { recursive: true });
const fixtures = { text: await textPdf('Municipal AI policy\nChatGPT and Copilot support municipal services.'), scanned: await scannedPdf() };
for (const [name, bytes] of Object.entries(fixtures)) {
  await writeFile(new URL(`${name}.pdf`, directory), bytes);
  const parser = new PDFParse({ data: Uint8Array.from(bytes) });
  try {
    const rendered = await parser.getScreenshot({ desiredWidth: 1600, imageDataUrl: false, imageBuffer: true });
    await writeFile(new URL(`${name}.png`, directory), rendered.pages[0].data);
  } finally { await parser.destroy(); }
}
const processor = createPdfProcessor();
try {
  const result = await processor.extract(fixtures.scanned, ['AI', 'artificiell intelligens', 'ChatGPT', 'Copilot']);
  await writeFile(new URL('ocr-result.json', directory), JSON.stringify(result, null, 2));
  assert.equal(result.extractionComplete, true);
  assert.equal(result.ocrPageCount, 1);
  for (const keyword of ['artificiell intelligens', 'ChatGPT', 'Copilot']) assert.ok(result.matchedKeywords.includes(keyword), `OCR should recognize ${keyword}`);
  console.log(JSON.stringify({ ocrPages: result.ocrPageCount, matchedKeywords: result.matchedKeywords, text: result.text }));
} finally { await processor.close(); }
