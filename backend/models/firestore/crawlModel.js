import { ApiError } from '../../errors/ApiError.js';
import { recordSourceId } from '../../config/crawlSources.js';
import { jobIdPattern } from '../crawlStorage.js';
import { fitList } from './limits.js';

const finishedSourceStatuses = new Set(['completed', 'completed_with_errors', 'failed', 'blocked', 'empty', 'interrupted']);
const listLimit = 500;
const sourcePageLimit = 200;
// Firestore documents are limited to 1 MiB.
const pdfTextBytes = 700_000;
const resultTextBytes = 200_000;
// Byte budgets for a source document's lists, about 850 kB together; very long
// URLs (library catalogues, for example) can otherwise exceed the limit.
const sourceListBytes = { sites: 150_000, errors: 200_000, blockedPdfs: 100_000, duplicatePdfs: 100_000, documents: 200_000, sourcePages: 100_000 };
const jobArrays = ['errors', 'results', 'documents', 'pages', 'pdfs', 'blockedPdfs', 'duplicatePdfs', 'sites'];

const clone = (value) => JSON.parse(JSON.stringify(value));

function fitText(text, maxBytes) {
  if (typeof text !== 'string' || Buffer.byteLength(text) <= maxBytes) return { text, truncated: false };
  let cut = text.slice(0, maxBytes);
  while (Buffer.byteLength(cut) > maxBytes) cut = cut.slice(0, Math.floor(cut.length * 0.9));
  return { text: cut, truncated: true };
}

// Per-page PDF text stays in the PDF cache; records keep the joined text.
function storedRecord({ pages, ...record }, maxBytes) {
  const { text, truncated } = fitText(record.text, maxBytes);
  return { ...record, text, ...(truncated ? { textTruncated: true } : {}) };
}

// `released` counts records of finished sources that the service has dropped
// from memory; they were written with their source and count in the totals.
function jobDocument(job, released) {
  const document = Object.fromEntries(Object.entries(job).filter(([key]) => !jobArrays.includes(key)));
  return clone({ ...document, storage: 'firestore',
    errors: (job.errors ?? []).filter((entry) => !recordSourceId(entry)).slice(-listLimit),
    resultCount: (job.results?.length ?? 0) + (released?.results ?? 0), documentCount: job.documents?.length ?? 0,
    pdfCount: (job.pdfs?.length ?? 0) + (released?.pdfs ?? 0) });
}

function sourceWrites(job, progress) {
  const mine = (record) => recordSourceId(record) === progress.id;
  const errors = (job.errors ?? []).filter(mine);
  const pages = (job.pages ?? []).filter(mine);
  const errorCodes = {};
  for (const { code = 'unknown' } of errors) errorCodes[code] = (errorCodes[code] ?? 0) + 1;
  return clone({
    id: progress.id,
    document: { ...progress, crawlId: job.id, sourceId: progress.id,
      sites: fitList((job.sites ?? []).filter(mine), sourceListBytes.sites),
      // The newest errors are kept.
      errors: fitList(errors.slice(-listLimit).reverse(), sourceListBytes.errors).reverse(), errorCount: errors.length, errorCodes,
      blockedPdfs: fitList((job.blockedPdfs ?? []).filter(mine).slice(0, listLimit), sourceListBytes.blockedPdfs),
      duplicatePdfs: fitList((job.duplicatePdfs ?? []).filter(mine).slice(0, listLimit), sourceListBytes.duplicatePdfs),
      documents: fitList((job.documents ?? []).filter(mine).slice(0, listLimit), sourceListBytes.documents),
      pageCount: pages.length,
      sourcePages: fitList(pages.slice(0, sourcePageLimit).map(({ url, crawledAt, extractionMethod, municipalityId, municipalityCode, sourceId }) => (
        { url, crawledAt, extractionMethod, municipalityId, municipalityCode, sourceId })), sourceListBytes.sourcePages),
    },
    results: (job.results ?? []).filter(mine).map((record) => storedRecord(record, resultTextBytes)),
    pdfs: (job.pdfs ?? []).filter(mine).map((record) => storedRecord(record, pdfTextBytes)),
  });
}

// Firestore persistence with the same interface as the filesystem model.
// Writes are batched to stay within free-tier quotas: a source's records are
// written once, when that source finishes; job progress at most every
// `flushIntervalMs` or when a status changes.
export function createFirestoreCrawlModel({ db, flushIntervalMs = 10_000 }) {
  const crawls = db.collection('crawls');
  const states = new Map();
  let writes = Promise.resolve();

  const stateFor = (id) => {
    if (!states.has(id)) states.set(id, { flushed: new Set(), key: '', lastWrite: 0 });
    return states.get(id);
  };

  async function commit(id, jobDoc, sources) {
    const reference = crawls.doc(id);
    const writer = db.bulkWriter();
    let failure;
    const set = (target, data) => writer.set(target, data).catch((error) => { failure ??= error; });
    for (const source of sources) {
      set(reference.collection('sources').doc(source.id), source.document);
      for (const record of source.results) set(reference.collection('results').doc(record.id), record);
      for (const record of source.pdfs) set(reference.collection('pdfs').doc(record.id), record);
    }
    await writer.close();
    if (failure) throw failure;
    // Publish job status after its source records exist.
    await reference.set(jobDoc);
  }

  return {
    save(job, released) {
      if (!jobIdPattern.test(job.id)) return Promise.reject(new ApiError(400, 'Invalid crawl ID.'));
      const state = stateFor(job.id);
      const finished = job.status !== 'running';
      const progress = [...(job.municipalities ?? []), ...(job.externalSources ?? [])];
      const due = progress.filter(({ id, status }) => !state.flushed.has(id) && (finished || finishedSourceStatuses.has(status)));
      const key = JSON.stringify([job.status, job.currentSource, progress.map(({ status }) => status)]);
      const now = Date.now();
      if (!finished && !due.length && key === state.key && now - state.lastWrite < flushIntervalMs) return Promise.resolve();
      // Snapshot synchronously; the service keeps mutating the live job.
      const jobDoc = jobDocument(job, released);
      const sources = due.map((entry) => sourceWrites(job, entry));
      for (const { id } of due) state.flushed.add(id);
      Object.assign(state, { key, lastWrite: now });
      writes = writes.catch(() => {}).then(() => commit(job.id, jobDoc, sources).catch((error) => {
        // Let a later save retry what failed.
        for (const { id } of due) state.flushed.delete(id);
        state.key = '';
        throw error;
      }));
      return writes;
    },
    async findById(id, { records = true } = {}) {
      if (!jobIdPattern.test(id)) throw new ApiError(404, 'Crawl not found.');
      const reference = crawls.doc(id);
      const snapshot = await reference.get();
      if (!snapshot.exists) throw new ApiError(404, 'Crawl not found.');
      const { storage, ...job } = snapshot.data();
      const [sources, results, pdfs] = await Promise.all([reference.collection('sources').get(),
        ...(records ? [reference.collection('results').get(), reference.collection('pdfs').get()] : [])]);
      const parts = sources.docs.map((entry) => entry.data());
      stateFor(id).flushed = new Set(parts.map(({ sourceId }) => sourceId));
      for (const key of ['sites', 'blockedPdfs', 'duplicatePdfs', 'documents']) job[key] = parts.flatMap((part) => part[key] ?? []);
      job.errors = [...(job.errors ?? []), ...parts.flatMap((part) => part.errors ?? [])];
      job.pages = parts.flatMap((part) => part.sourcePages ?? []);
      if (records) {
        job.results = results.docs.map((entry) => entry.data());
        job.pdfs = pdfs.docs.map((entry) => entry.data());
      }
      return job;
    },
    // Only the given municipalities' results: a whole crawl is thousands of
    // reads, while classification needs a few municipalities' matches.
    async findResults(id, municipalityIds) {
      if (!jobIdPattern.test(id)) throw new ApiError(404, 'Crawl not found.');
      const reference = crawls.doc(id);
      const snapshot = await reference.get();
      if (!snapshot.exists) throw new ApiError(404, 'Crawl not found.');
      const chunks = [];
      // Firestore allows at most 30 values in an `in` filter.
      for (let index = 0; index < municipalityIds.length; index += 30) chunks.push(municipalityIds.slice(index, index + 30));
      const queries = await Promise.all(chunks.map((ids) => reference.collection('results').where('municipalityId', 'in', ids).get()));
      return { status: snapshot.data().status, results: queries.flatMap(({ docs }) => docs.map((entry) => entry.data())) };
    },
    async listIds() {
      return (await crawls.listDocuments()).map(({ id }) => id).filter((id) => jobIdPattern.test(id));
    },
    async listRunningIds() {
      return (await crawls.where('status', '==', 'running').select().get()).docs.map(({ id }) => id);
    },
    async listSummaries() {
      return (await crawls.get()).docs.map((entry) => { const { storage, ...job } = entry.data(); return job; });
    },
  };
}
