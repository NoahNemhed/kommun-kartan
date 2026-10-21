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

export async function createCrawlService({
  dataDirectory = fileURLToPath(new URL('../data/crawls/', import.meta.url)),
  municipalities = configuredMunicipalities,
  crawl = crawlMunicipality,
} = {}) {
  if (municipalities === configuredMunicipalities) validateSkaneRegistry();
  const crawlModel = await createCrawlModel({ dataDirectory, municipalities });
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
      job.finishedAt = new Date().toISOString();
      for (const progress of job.municipalities ?? []) {
        if (progress.status === 'running' || progress.status === 'pending') progress.status = 'interrupted';
      }
      await save(job);
    }
  }

  async function run(job) {
    let finalStatus = 'failed';
    try {
      for (const municipality of municipalities.filter(({ id }) => job.options.municipalityIds.includes(id))) {
        const progress = job.municipalities.find(({ id }) => id === municipality.id);
        progress.status = 'running';
        progress.startedAt = new Date().toISOString();
        job.currentMunicipality = municipality.id;
        await save(job);
        const recordError = async (error) => {
          job.failedPages += 1;
          progress.failedPages += 1;
          job.errors.push({ municipalityId: municipality.id, code: 'crawl_error', recordedAt: new Date().toISOString(), ...error });
          await save(job);
        };
        const recordDocument = async (source) => {
          const document = await documentModel.store(job.id, municipality, source);
          if (!job.documents.some(({ id }) => id === document.id)) {
            job.documents.push(document);
            progress.documentCount += 1;
          }
          await save(job);
          return document.id;
        };
        try {
          await crawl({
            municipality,
            options: job.options,
            onDocument: recordDocument,
            async onPdf(pdf) {
              const id = createHash('sha256').update(`${municipality.municipalityCode}:${pdf.url}`).digest('hex');
              const record = { ...pdf, id, municipalityId: municipality.id, municipalityCode: municipality.municipalityCode,
                municipalityName: municipality.name, reviewStatus: 'unreviewed', type: 'pdf' };
              job.pdfs.push(record);
              progress.pdfsRead += 1;
              if (pdf.matchedKeywords.length) { job.results.push(record); progress.resultCount += 1; }
              await save(job);
            },
            async onBlockedPdf(pdf) {
              job.blockedPdfs.push({ ...pdf, municipalityId: municipality.id, municipalityCode: municipality.municipalityCode });
              await save(job);
            },
            async onDuplicatePdf(pdf) {
              job.duplicatePdfs.push({ ...pdf, municipalityId: municipality.id });
              await save(job);
            },
            async onSite(site) {
              const index = job.sites.findIndex((entry) => entry.host === site.host && entry.municipalityId === municipality.id);
              const record = { ...site, municipalityId: municipality.id, municipalityCode: municipality.municipalityCode };
              if (index < 0) job.sites.push(record); else job.sites[index] = record;
              await save(job);
            },
            async onPage(article, archive, observation) {
              if (archive) article.documentId = await recordDocument(archive);
              job.pagesCrawled += 1;
              progress.pagesCrawled += 1;
              if (observation) job.pages.push({ ...observation, municipalityId: municipality.id, municipalityCode: municipality.municipalityCode });
              if (article) {
                const id = createHash('sha256').update(`${municipality.municipalityCode}:${article.url}`).digest('hex');
                if (!job.results.some((result) => result.id === id)) {
                  job.results.push({
                    id,
                    municipalityId: municipality.id,
                    municipalityCode: municipality.municipalityCode,
                    municipalityName: municipality.name,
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
          await recordError({ url: municipality.startUrls[0], message: error.message });
        }
        const siteErrors = job.errors.filter(({ municipalityId }) => municipalityId === municipality.id);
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
      return { municipalities, defaultKeywords, defaults };
    },
    async start(input) {
      const options = validateCrawlOptions(input, municipalities);
      if (activeJob) throw new ApiError(409, `Crawl ${activeJob.id} is already running.`);
      const job = {
        id: randomUUID(),
        status: 'running',
        startedAt: new Date().toISOString(),
        finishedAt: null,
        currentMunicipality: null,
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
        municipalities: options.municipalityIds.map((id) => ({
          id,
          municipalityCode: municipalities.find((municipality) => municipality.id === id).municipalityCode,
          name: municipalities.find((municipality) => municipality.id === id).name,
          status: 'pending',
          startedAt: null,
          finishedAt: null,
          pagesCrawled: 0,
          failedPages: 0,
          robotsSkipped: 0,
          resultCount: 0,
          documentCount: 0,
          pdfsRead: 0,
        })),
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
