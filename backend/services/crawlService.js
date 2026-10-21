import { createHash, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { crawlMunicipality } from '../crawler/crawl.js';
import { defaultKeywords } from '../crawler/content.js';
import { municipalities as configuredMunicipalities, validateSkaneRegistry } from '../crawler/municipalities.js';
import { buildCoverageReport } from '../crawler/coverage.js';
import { ApiError } from '../errors/ApiError.js';
import { defaults } from '../config/crawler.js';
import { validateCrawlOptions } from '../validators/crawlValidator.js';
import { createCrawlModel } from '../models/crawlModel.js';
import { createDocumentModel } from '../models/documentModel.js';
import { crawlSummary } from '../views/crawlView.js';
import { externalSources as configuredExternalSources, recordSourceId, sourceKey, sourceMetadata } from '../config/crawlSources.js';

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
} = {}) {
  if (municipalities === configuredMunicipalities) validateSkaneRegistry();
  const crawlModel = await createCrawlModel({ dataDirectory, municipalities, externalSources });
  const documentModel = createDocumentModel({ dataDirectory });
  const save = (job) => crawlModel.save(job);
  let activeJob = null;

  async function readJob(id) {
    if (activeJob?.id === id) return activeJob;
    return crawlModel.findById(id);
  }

  // Saved results survive a restart. An interrupted job must be started again.
  for (const id of await crawlModel.listIds()) {
    const job = await readJob(id);
    if (job.status === 'running') {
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

  async function run(job) {
    let finalStatus = 'failed';
    try {
      for (const source of [...municipalities.filter(({ id }) => job.options.municipalityIds.includes(id)), ...externalSources]) {
        const external = source.type === 'external';
        const progress = (external ? job.externalSources : job.municipalities).find(({ id }) => id === source.id);
        const identity = sourceMetadata(source);
        progress.status = 'running';
        progress.startedAt = new Date().toISOString();
        job.currentSource = source.id;
        job.currentMunicipality = external ? null : source.id;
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
        await save(job);
      }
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
      const jobs = [];
      for (const id of await crawlModel.listIds()) {
        jobs.push(crawlSummary(await readJob(id)));
      }
      return jobs.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    },
    async get(id) {
      return crawlSummary(await readJob(id));
    },
    async results(id) {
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
