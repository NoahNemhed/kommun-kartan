import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { crawlMunicipality } from './crawl.js';
import { defaultKeywords } from './content.js';
import { municipalities as configuredMunicipalities, validateSkaneRegistry } from './municipalities.js';
import { storeDocument } from './documents.js';
import { buildCoverageReport } from './coverage.js';
import { parseSince } from './discovery.js';

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const defaults = { maxPagesPerMunicipality: null, maxPagesPerSite: 2000, maxDepth: 10,
  maxDocumentsPerMunicipality: 1000, maxConcurrentSites: 4, maxPdfsPerAiPage: 5, since: '2025-01-01', ocr: true };
const jobIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export function validateCrawlOptions(input, municipalities) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ApiError(400, 'Expected a JSON object.');
  const allowedFields = ['municipalityIds', 'keywords', ...Object.keys(defaults), 'limit'];
  if (Object.keys(input).some((key) => !allowedFields.includes(key))) throw new ApiError(400, `Allowed fields: ${allowedFields.join(', ')}.`);
  const municipalityIds = input.municipalityIds ?? municipalities.map(({ id }) => id);
  if (!Array.isArray(municipalityIds) || !municipalityIds.length
    || municipalityIds.some((id) => !municipalities.some((municipality) => municipality.id === id))) {
    throw new ApiError(400, 'municipalityIds must be a non-empty array of configured municipality IDs.');
  }
  const keywords = input.keywords ?? defaultKeywords;
  if (!Array.isArray(keywords) || !keywords.length || keywords.length > 50
    || keywords.some((keyword) => typeof keyword !== 'string' || !keyword.trim() || keyword.length > 80)) {
    throw new ApiError(400, 'keywords must contain 1–50 non-empty strings, each at most 80 characters.');
  }
  if (input.limit !== undefined && input.maxPagesPerMunicipality !== undefined && input.limit !== input.maxPagesPerMunicipality) {
    throw new ApiError(400, 'limit and maxPagesPerMunicipality must agree when both are provided.');
  }
  const maxPagesPerMunicipality = input.limit ?? input.maxPagesPerMunicipality ?? defaults.maxPagesPerMunicipality;
  const maxDepth = input.maxDepth ?? defaults.maxDepth;
  const maxDocumentsPerMunicipality = input.maxDocumentsPerMunicipality ?? defaults.maxDocumentsPerMunicipality;
  if (!Number.isInteger(maxDocumentsPerMunicipality) || maxDocumentsPerMunicipality < 0 || maxDocumentsPerMunicipality > 10000) {
    throw new ApiError(400, 'maxDocumentsPerMunicipality must be an integer between 0 and 10000.');
  }
  if (maxPagesPerMunicipality !== null && (!Number.isInteger(maxPagesPerMunicipality) || maxPagesPerMunicipality < 1 || maxPagesPerMunicipality > 100000)) {
    throw new ApiError(400, 'maxPagesPerMunicipality/limit must be null or an integer between 1 and 100000.');
  }
  if (!Number.isInteger(maxDepth) || maxDepth < 0 || maxDepth > 10) throw new ApiError(400, 'maxDepth must be an integer between 0 and 10.');
  const extra = {};
  for (const [key, min, max] of [['maxPagesPerSite', 1, 2000], ['maxConcurrentSites', 1, 16], ['maxPdfsPerAiPage', 0, 5]]) {
    extra[key] = input[key] ?? defaults[key];
    if (!Number.isInteger(extra[key]) || extra[key] < min || extra[key] > max) throw new ApiError(400, `${key} must be an integer between ${min} and ${max}.`);
  }
  if (input.ocr !== undefined && typeof input.ocr !== 'boolean') throw new ApiError(400, 'ocr must be a boolean.');
  try { extra.since = parseSince(input.since ?? defaults.since); }
  catch (error) { throw new ApiError(400, error.message); }
  return {
    municipalityIds: [...new Set(municipalityIds)],
    keywords: [...new Set(keywords.map((keyword) => keyword.normalize('NFC').trim()))],
    maxPagesPerMunicipality,
    maxDepth,
    maxDocumentsPerMunicipality,
    ...extra,
    ocr: input.ocr ?? defaults.ocr,
  };
}

function summary(job) {
  const { results, documents, pages, pdfs, ...rest } = job;
  return { ...rest, resultCount: results.length, documentCount: documents?.length ?? 0, pdfCount: pdfs?.length ?? 0 };
}

export async function createCrawlService({
  dataDirectory = fileURLToPath(new URL('../data/crawls/', import.meta.url)),
  municipalities = configuredMunicipalities,
  crawl = crawlMunicipality,
} = {}) {
  if (municipalities === configuredMunicipalities) validateSkaneRegistry();
  await mkdir(dataDirectory, { recursive: true });
  let activeJob = null;
  let writes = Promise.resolve();

  function save(job) {
    const json = JSON.stringify(job, null, 2);
    const filename = path.join(dataDirectory, `${job.id}.json`);
    writes = writes.catch(() => {}).then(async () => {
      await writeFile(`${filename}.tmp`, json, 'utf8');
      await rename(`${filename}.tmp`, filename);
    });
    return writes;
  }

  async function readJob(id) {
    if (!jobIdPattern.test(id)) throw new ApiError(404, 'Crawl not found.');
    if (activeJob?.id === id) return activeJob;
    try {
      return JSON.parse(await readFile(path.join(dataDirectory, `${id}.json`), 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT') throw new ApiError(404, 'Crawl not found.');
      throw error;
    }
  }

  // Saved results survive a restart. An interrupted job must be started again.
  for (const filename of await readdir(dataDirectory)) {
    const id = filename.replace(/\.json$/, '');
    if (!filename.endsWith('.json') || !jobIdPattern.test(id)) continue;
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
          const document = await storeDocument(path.join(dataDirectory, job.id, 'documents'), municipality, source);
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
      const response = summary(job);
      setImmediate(() => { run(job).catch((error) => console.error('Unable to save crawl:', error)); });
      return response;
    },
    async list() {
      const jobs = [];
      for (const filename of await readdir(dataDirectory)) {
        const id = filename.replace(/\.json$/, '');
        if (filename.endsWith('.json') && jobIdPattern.test(id)) jobs.push(summary(await readJob(id)));
      }
      return jobs.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    },
    async get(id) {
      return summary(await readJob(id));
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
      const document = (job.documents ?? []).find((entry) => entry.id === documentId);
      if (!document || !/^[a-f0-9]{64}\.[a-z0-9]+$/.test(document.filename)) throw new ApiError(404, 'Document not found.');
      return { filename: path.join(dataDirectory, id, 'documents', document.filename), document };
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
