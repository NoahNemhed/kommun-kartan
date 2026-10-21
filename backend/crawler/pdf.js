import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { keywordMatches } from './content.js';
import { cleanText } from './text.js';

// Scores per-page text. Also used for cached extractions, so a PDF parsed or
// OCR'd once is scored again with the current keywords without re-reading it.
export function summarizePdf({ pages: extractedPages, pageCount }, keywords) {
  const pages = extractedPages.map((page) => ({ ...page, text: cleanText(page.text) }));
  const fullText = pages.map(({ text }) => text).join('\n\n');
  const matches = keywordMatches(fullText, keywords);
  return {
    text: fullText.slice(0, 1_000_000),
    textTruncated: fullText.length > 1_000_000,
    pages,
    pageCount,
    pagesTruncated: pageCount > pages.length,
    ocrPageCount: pages.filter(({ method }) => method === 'ocr').length,
    extractionComplete: pageCount === pages.length && !pages.some(({ method }) => ['ocr_failed', 'ocr_disabled'].includes(method)),
    matchedKeywords: matches.map(({ keyword }) => keyword),
    score: matches.reduce((sum, { count }) => sum + count, 0),
    snippets: matches.slice(0, 8).map(({ index }) => fullText.slice(Math.max(0, index - 120), index + 240).trim()),
  };
}

export function createPdfProcessor({ ocrEnabled = true, recognizeImage, minTextCharacters = 30, maxPages = 500,
  cacheDirectory = fileURLToPath(new URL('../data/ocr/', import.meta.url)), langPath = process.env.OCR_LANG_PATH } = {}) {
  let worker;
  let workerError;
  let requestId = 0;
  const pending = new Map();
  let ocrTail = Promise.resolve();
  async function recognize(image) {
    if (recognizeImage) return recognizeImage(image);
    if (workerError) throw workerError;
    await mkdir(cacheDirectory, { recursive: true });
    if (!worker) {
      worker = new Worker(new URL('./ocr-worker.js', import.meta.url), { execArgv: [],
        workerData: { cacheDirectory, langPath } });
      worker.on('message', ({ id, text, error }) => {
        const request = pending.get(id);
        if (!request) return;
        pending.delete(id);
        clearTimeout(request.timeout);
        if (error) request.reject(new Error(error)); else request.resolve(text);
      });
      worker.on('error', (error) => {
        workerError = error;
        for (const request of pending.values()) { clearTimeout(request.timeout); request.reject(error); }
        pending.clear();
      });
      worker.on('exit', (code) => {
        if (!pending.size) return;
        workerError = new Error(`OCR worker exited with code ${code}.`);
        for (const request of pending.values()) { clearTimeout(request.timeout); request.reject(workerError); }
        pending.clear();
      });
    }
    return new Promise((resolve, reject) => {
      const id = ++requestId;
      const timeout = setTimeout(() => {
        workerError = new Error('OCR page exceeded its two-minute time limit.');
        pending.delete(id);
        reject(workerError);
        worker.terminate().catch(() => {});
      }, 120_000);
      pending.set(id, { resolve, reject, timeout });
      worker.postMessage({ id, image });
    });
  }
  return {
    async extract(body, keywords) {
      const { PDFParse } = await import('pdf-parse');
      const parser = new PDFParse({ data: Uint8Array.from(body) });
      try {
        const parsed = await parser.getText({ first: maxPages });
        const pages = [];
        for (const page of parsed.pages) {
          let text = page.text.trim();
          let method = 'text';
          let error = null;
          if (text.replace(/\s/g, '').length < minTextCharacters) {
            method = ocrEnabled ? 'ocr' : 'ocr_disabled';
            if (ocrEnabled) {
              try {
                const image = await parser.getScreenshot({ partial: [page.num], desiredWidth: 2000, imageDataUrl: false, imageBuffer: true });
                const operation = ocrTail.catch(() => {}).then(() => recognize(Buffer.from(image.pages[0].data)));
                ocrTail = operation;
                text = (await operation).trim();
              } catch (cause) { method = 'ocr_failed'; error = cause instanceof Error ? cause.message : String(cause); }
            }
          }
          pages.push({ pageNumber: page.num, text, method, ...(error ? { error } : {}) });
        }
        return summarizePdf({ pages, pageCount: parsed.total }, keywords);
      } finally { await parser.destroy(); }
    },
    async close() {
      await ocrTail.catch(() => {});
      if (worker) await worker.terminate();
    },
  };
}
