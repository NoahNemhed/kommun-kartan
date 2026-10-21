import { parentPort, workerData } from 'node:worker_threads';
import { createWorker } from 'tesseract.js';

// Isolate Tesseract's initialization/worker-event errors from Express. An
// uncaught library error terminates only this worker and rejects the OCR job.
const engine = await createWorker(['swe', 'eng'], 1, {
  cachePath: workerData.cacheDirectory,
  ...(workerData.langPath ? { langPath: workerData.langPath } : {}),
});
parentPort.on('message', async ({ id, image }) => {
  try {
    const result = await engine.recognize(Buffer.from(image));
    parentPort.postMessage({ id, text: result.data.text });
  } catch (error) {
    parentPort.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
});
