import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { crawlMunicipality } from '../crawler/crawl.js';
import { defaultKeywords } from '../crawler/content.js';
import { municipalities as configuredMunicipalities, validateSkaneRegistry } from '../crawler/municipalities.js';
import { buildCoverageReport } from '../crawler/coverage.js';
import { ApiError } from '../errors/ApiError.js';
import { defaults, fullCrawlIntervalDays } from '../config/crawler.js';
import { validateCrawlOptions } from '../validators/crawlValidator.js';
import { createCrawlModel } from '../models/crawlModel.js';
import { createDocumentModel } from '../models/documentModel.js';
import { createCrawlStateModel } from '../models/crawlStateModel.js';
import { connectFirestore } from '../models/firestore/client.js';
import { createFirestoreCrawlModel } from '../models/firestore/crawlModel.js';
import { createFirestoreCrawlStateModel } from '../models/firestore/crawlStateModel.js';
import { createMetadataDocumentModel } from '../models/firestore/documentModel.js';
import { crawlSummary } from '../views/crawlView.js';
import { externalSources as configuredExternalSources, recordSourceId, sourceKey, sourceMetadata } from '../config/crawlSources.js';

const hashKeywords = (keywords) => createHash('sha256').update(JSON.stringify([...keywords].sort())).digest('hex');
const completedStatuses = new Set(['completed', 'completed_with_errors']);
// The large per-source records; sites, documents and errors stay in memory.
const releasedKeys = ['results', 'pages', 'pdfs'];

function sourceProgress(source) {
  return {
    id: source.id, name: source.name,
    ...(source.type === 'external' ? { type: 'external' } : { municipalityCode: source.municipalityCode }),
    status: 'pending', startedAt: null, finishedAt: null,
    pagesCrawled: 0, failedPages: 0, robotsSkipped: 0, resultCount: 0, documentCount: 0, pdfsRead: 0,
  };
}

export async function createCrawlService({
  dataDirectory = fileURLToPath(new URL('../data/crawls/', import.meta.url)),
  municipalities = configuredMunicipalities,
  externalSources = municipalities === configuredMunicipalities ? configuredExternalSources : [],
  requireAllMunicipalities = municipalities === configuredMunicipalities,
  crawl = crawlMunicipality,
  // `firestore` keeps crawl data in Firebase, for hosts without a persistent disk.
  storage = process.env.CRAWL_STORAGE || 'local',
  firestore = storage === 'firestore' ? connectFirestore() : null,
} = {}) {
  if (municipalities === configuredMunicipalities) validateSkaneRegistry();
  if (!['local', 'firestore'].includes(storage)) throw new Error(`Unknown CRAWL_STORAGE: ${storage}`);
  const crawlModel = firestore ? createFirestoreCrawlModel({ db: firestore })
    : await createCrawlModel({ dataDirectory, municipalities, externalSources });
  const documentModel = firestore ? createMetadataDocumentModel() : createDocumentModel({ dataDirectory });
  const stateModel = firestore ? createFirestoreCrawlStateModel({ db: firestore })
    : createCrawlStateModel({ directory: path.join(dataDirectory, '.state') });
  // Sources whose records were saved and dropped from the running job, per
  // job ID, with how many results and PDFs they had.
  const releasedSources = new Map();
  const releasedFor = (id) => releasedSources.get(id) ?? { ids: new Set(), results: 0, pdfs: 0 };
  const save = (job) => crawlModel.save(job, releasedFor(job.id));
  let activeJob = null;

  // A long crawl cannot keep every page and result in memory: once a source
  // has finished and its records are saved, they are dropped from the job.
  function release(job, sourceId) {
    const released = releasedFor(job.id);
    const mine = (record) => recordSourceId(record) === sourceId;
    released.results += job.results.filter(mine).length;
    released.pdfs += job.pdfs.filter(mine).length;
    for (const key of releasedKeys) job[key] = job[key].filter((record) => !mine(record));
    released.ids.add(sourceId);
    releasedSources.set(job.id, released);
  }

  // The running job is read from memory; records of released sources come from storage.
  async function readJob(id, options) {
    if (activeJob?.id !== id) return crawlModel.findById(id, options);
    const { ids } = releasedFor(id);
    if (!ids.size || options?.records === false) return activeJob;
    const stored = await crawlModel.findById(id, options);
    const released = (key) => (stored[key] ?? []).filter((record) => ids.has(recordSourceId(record)));
    return { ...activeJob, ...Object.fromEntries(releasedKeys.map((key) => [key, [...released(key), ...activeJob[key]]])) };
  }

  // Saved results survive a restart. A job left `running` by a crawl process
  // that stopped is marked interrupted when the next crawl starts; it must be
  // started again. Only start() does this: classification and other readers
  // also create this service, and must not touch a crawl running in another
  // process.
  async function recoverInterrupted() {
    for (const id of await (crawlModel.listRunningIds?.() ?? crawlModel.listIds())) {
      const job = await readJob(id);
      if (job.status !== 'running') continue;
      job.status = 'interrupted';
      job.currentSource = null;
      job.currentMunicipality = null;
      job.finishedAt = new Date().toISOString();
      for (const progress of [...(job.municipalities ?? []), ...(job.externalSources ?? [])]) {
        if (progress.status === 'running' || progress.status === 'pending') progress.status = 'interrupted';
      }
      await save(job);
    }
  }

  // Incremental state is used only with the same keywords, and is ignored
  // once a month so pages with stale sitemap dates are still revisited.
  async function loadState(sourceId, keywordsHash, incremental) {
    const stored = await stateModel.getSource(sourceId).catch(() => null);
    const valid = stored?.keywordsHash === keywordsHash ? stored : null;
    const fresh = Date.now() - Date.parse(valid?.lastFullCrawlAt) < fullCrawlIntervalDays * 86_400_000;
    return { valid, previousState: incremental && fresh ? valid : null };
  }

  async function saveState(job, source, keywordsHash, { valid, previousState }) {
    const mine = (record) => recordSourceId(record) === source.id;
    const crawled = new Set(job.pages.filter(mine).map(({ url }) => url));
    const matched = job.results.filter((record) => mine(record) && record.type !== 'pdf').map(({ url }) => url);
    const sites = { ...valid?.sites };
    // Only a site crawled to the end, not cut off by a page limit, can skip
    // unchanged pages next time.
    for (const site of job.sites.filter(mine)) if (site.status === 'completed') sites[site.host] = { completeCrawlAt: job.startedAt };
    await stateModel.saveSource(source.id, {
      sourceId: source.id, keywordsHash, sites, updatedAt: new Date().toISOString(),
      lastFullCrawlAt: previousState ? valid.lastFullCrawlAt : job.startedAt,
      // Pages that matched before are always fetched again.
      matchedUrls: [...new Set([...matched, ...(valid?.matchedUrls ?? []).filter((url) => !crawled.has(url))])],
    });
  }

  // Several sources crawl at once; `currentSource` lists those running.
  function showActive(job, active) {
    const ids = (filter) => [...active].filter(filter).map(({ id }) => id).join(', ') || null;
    job.currentSource = ids(() => true);
    job.currentMunicipality = ids(({ type }) => type !== 'external');
  }

  async function crawlSource(job, source, active) {
    const external = source.type === 'external';
    const progress = (external ? job.externalSources : job.municipalities).find(({ id }) => id === source.id);
    const identity = sourceMetadata(source);
    progress.status = 'running';
    progress.startedAt = new Date().toISOString();
    active.add(source);
    showActive(job, active);
    const keywordsHash = hashKeywords(job.options.keywords);
    const state = await loadState(source.id, keywordsHash, job.options.incremental !== false);
    progress.incremental = state.previousState !== null;
    await save(job);
    const recordError = async (error) => {
      job.failedPages += 1;
      progress.failedPages += 1;
      job.errors.push({ ...identity, code: 'crawl_error', recordedAt: new Date().toISOString(), ...error });
      await save(job);
    };
    const recordDocument = async (archive) => {
      const document = await documentModel.store(job.id, source, archive);
      if (!job.documents.some(({ id }) => id === document.id)) {
        job.documents.push(document);
        progress.documentCount += 1;
      }
      await save(job);
      return document.id;
    };
    try {
      await crawl({
        municipality: source,
        options: job.options,
        previousState: state.previousState,
        pdfCache: stateModel.pdfCache,
        onDocument: recordDocument,
        async onPdf(pdf) {
          const id = createHash('sha256').update(`${sourceKey(source)}:${pdf.url}`).digest('hex');
          const record = { ...pdf, id, ...identity, reviewStatus: 'unreviewed', type: 'pdf' };
          job.pdfs.push(record);
          progress.pdfsRead += 1;
          if (pdf.matchedKeywords.length) { job.results.push(record); progress.resultCount += 1; }
          await save(job);
        },
        async onBlockedPdf(pdf) {
          job.blockedPdfs.push({ ...pdf, ...identity });
          await save(job);
        },
        async onDuplicatePdf(pdf) {
          job.duplicatePdfs.push({ ...pdf, ...identity });
          await save(job);
        },
        async onSite(site) {
          const index = job.sites.findIndex((entry) => entry.host === site.host && recordSourceId(entry) === source.id);
          const record = { ...site, ...identity };
          if (index < 0) job.sites.push(record); else job.sites[index] = record;
          await save(job);
        },
        async onPage(article, archive, observation) {
          if (archive) article.documentId = await recordDocument(archive);
          job.pagesCrawled += 1;
          progress.pagesCrawled += 1;
          if (observation) job.pages.push({ ...observation, ...identity });
          if (article) {
            const id = createHash('sha256').update(`${sourceKey(source)}:${article.url}`).digest('hex');
            if (!job.results.some((result) => result.id === id)) {
              job.results.push({
                id,
                ...identity,
                reviewStatus: 'unreviewed',
                ...article,
              });
              progress.resultCount += 1;
            }
          }
          await save(job);
        },
        onError: recordError,
        async onSkipped() {
          job.robotsSkipped += 1;
          progress.robotsSkipped += 1;
          await save(job);
        },
      });
    } catch (error) {
      await recordError({ url: source.startUrls[0], message: error.message });
    }
    const siteErrors = job.errors.filter((entry) => recordSourceId(entry) === source.id);
    progress.status = progress.pagesCrawled > 0 ? (progress.failedPages ? 'completed_with_errors' : 'completed')
      : siteErrors.some(({ code }) => ['blocked', 'challenge', 'robots_unavailable', 'rate_limited'].includes(code)) || progress.robotsSkipped > 0 ? 'blocked'
        : progress.failedPages ? 'failed' : 'empty';
    progress.finishedAt = new Date().toISOString();
    if (completedStatuses.has(progress.status)) {
      try { await saveState(job, source, keywordsHash, state); }
      catch (error) { console.error(`Unable to save crawl state for ${source.id}:`, error); }
    }
    try {
      await save(job);
      release(job, source.id);
    } catch (error) {
      // The records stay in memory and the next save tries them again.
      console.error(`Unable to save ${source.id}:`, error);
    }
    active.delete(source);
    showActive(job, active);
  }

  async function run(job) {
    let finalStatus = 'failed';
    try {
      const queue = [...municipalities.filter(({ id }) => job.options.municipalityIds.includes(id)), ...externalSources];
      const active = new Set();
      const worker = async () => { for (let source; (source = queue.shift());) await crawlSource(job, source, active); };
      const workers = Array.from({ length: Math.min(job.options.maxConcurrentSources ?? 1, queue.length) }, worker);
      // Let the other sources finish before reporting a failure.
      const failure = (await Promise.allSettled(workers)).find(({ status }) => status === 'rejected');
      if (failure) throw failure.reason;
      finalStatus = job.failedPages ? 'completed_with_errors' : 'completed';
    } catch (error) {
      finalStatus = 'failed';
      job.errors.push({ message: error.message });
    } finally {
      job.currentMunicipality = null;
      job.currentSource = null;
      job.finishedAt = new Date().toISOString();
      try {
        // Publish terminal status only after storage and the active-job lock
        // are ready, so a client can start another run after observing it.
        await save({ ...job, status: finalStatus });
      } finally {
        job.status = finalStatus;
        activeJob = null;
      }
    }
  }

  return {
    getConfig() {
      return { municipalities, externalSources, defaultKeywords, defaults,
        sourcePolicy: { requireAllMunicipalities,
          requiredMunicipalityIds: requireAllMunicipalities ? municipalities.map(({ id }) => id) : [],
          requiredExternalSourceIds: externalSources.map(({ id }) => id) } };
    },
    async start(input) {
      const options = validateCrawlOptions(input, municipalities, { requireAllMunicipalities });
      if (activeJob) throw new ApiError(409, `Crawl ${activeJob.id} is already running.`);
      await recoverInterrupted();
      if (activeJob) throw new ApiError(409, `Crawl ${activeJob.id} is already running.`);
      const job = {
        id: randomUUID(),
        status: 'running',
        startedAt: new Date().toISOString(),
        finishedAt: null,
        currentMunicipality: null,
        currentSource: null,
        options,
        pagesCrawled: 0,
        failedPages: 0,
        robotsSkipped: 0,
        errors: [],
        results: [],
        documents: [],
        pages: [],
        pdfs: [],
        blockedPdfs: [],
        duplicatePdfs: [],
        sites: [],
        municipalities: options.municipalityIds.map((id) => sourceProgress(municipalities.find((source) => source.id === id))),
        externalSources: externalSources.map(sourceProgress),
      };
      activeJob = job;
      try {
        await save(job);
      } catch (error) {
        activeJob = null;
        throw error;
      }
      const response = crawlSummary(job);
      setImmediate(() => { run(job).catch((error) => console.error('Unable to save crawl:', error)); });
      return response;
    },
    async list() {
      if (crawlModel.listSummaries) {
        const summaries = (await crawlModel.listSummaries()).map((job) => (job.id === activeJob?.id
          ? crawlSummary(activeJob, releasedFor(job.id)) : crawlSummary(job)));
        return summaries.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
      }
      const jobs = [];
      for (const id of await crawlModel.listIds()) {
        jobs.push(crawlSummary(await readJob(id)));
      }
      return jobs.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    },
    async get(id) {
      const job = await readJob(id, { records: false });
      return crawlSummary(job, job === activeJob ? releasedFor(id) : undefined);
    },
    // With `municipalityIds`, storage that can query reads only those results.
    async results(id, { municipalityIds } = {}) {
      if (municipalityIds && crawlModel.findResults) {
        const wanted = new Set(municipalityIds);
        if (activeJob?.id !== id) return { id, ...await crawlModel.findResults(id, municipalityIds) };
        // Unreleased sources are in memory only; released ones are in storage.
        const { ids } = releasedFor(id);
        const stored = municipalityIds.filter((entry) => ids.has(entry));
        return { id, status: activeJob.status, results: [...(stored.length ? (await crawlModel.findResults(id, stored)).results : []),
          ...activeJob.results.filter(({ municipalityId }) => wanted.has(municipalityId))] };
      }
      const job = await readJob(id);
      return { id: job.id, status: job.status, results: job.results };
    },
    async documents(id) {
      const job = await readJob(id);
      return { id: job.id, status: job.status, documents: job.documents ?? [] };
    },
    async documentFile(id, documentId) {
      const job = await readJob(id);
      return documentModel.findFile(job, documentId);
    },
    async coverage(id) {
      return buildCoverageReport(await readJob(id), municipalities);
    },
    async pdfs(id) {
      const job = await readJob(id);
      return { id, status: job.status, pdfs: job.pdfs ?? [], blockedPdfs: job.blockedPdfs ?? [], duplicatePdfs: job.duplicatePdfs ?? [] };
    },
  };
}
