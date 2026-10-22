import { byteSize, fitList } from './limits.js';

const hashPattern = /^[a-f0-9]{64}$/;
// A cached extraction must fit one Firestore document (1 MiB).
const cacheBytes = 900_000;
// Matched URLs past this size are dropped; they are then only fetched again
// when the site links to them.
const stateBytes = 900_000;

export function createFirestoreCrawlStateModel({ db }) {
  const sources = db.collection('crawlState');
  const pdfs = db.collection('pdfCache');
  return {
    async getSource(sourceId) {
      const snapshot = await sources.doc(sourceId).get();
      return snapshot.exists ? snapshot.data() : null;
    },
    async saveSource(sourceId, state) {
      const { matchedUrls = [], ...rest } = state;
      await sources.doc(sourceId).set({ ...rest, matchedUrls: fitList(matchedUrls, stateBytes - byteSize(rest)) });
    },
    pdfCache: {
      async get(hash) {
        if (!hashPattern.test(hash)) return null;
        const snapshot = await pdfs.doc(hash).get();
        return snapshot.exists ? snapshot.data() : null;
      },
      async put(hash, extraction) {
        // Very large PDFs are parsed again rather than cached incompletely.
        if (!hashPattern.test(hash) || Buffer.byteLength(JSON.stringify(extraction)) > cacheBytes) return;
        await pdfs.doc(hash).set({ ...extraction, cachedAt: new Date().toISOString() });
      },
    },
  };
}
