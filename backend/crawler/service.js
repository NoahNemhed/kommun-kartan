import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { crawlMunicipality } from './crawl.js';
import { defaultKeywords } from './content.js';
import { municipalities as configuredMunicipalities } from './municipalities.js';

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const defaults = { maxPagesPerMunicipality: 100, maxDepth: 4 };
const jobIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export function validateCrawlOptions(input, municipalities) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ApiError(400, 'Expected a JSON object.');
  const allowedFields = ['municipalityIds', 'keywords', 'maxPagesPerMunicipality', 'maxDepth'];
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
  const maxPagesPerMunicipality = input.maxPagesPerMunicipality ?? defaults.maxPagesPerMunicipality;
  const maxDepth = input.maxDepth ?? defaults.maxDepth;
  if (!Number.isInteger(maxPagesPerMunicipality) || maxPagesPerMunicipality < 1 || maxPagesPerMunicipality > 1000) {
    throw new ApiError(400, 'maxPagesPerMunicipality must be an integer between 1 and 1000.');
  }
  if (!Number.isInteger(maxDepth) || maxDepth < 0 || maxDepth > 10) throw new ApiError(400, 'maxDepth must be an integer between 0 and 10.');
  return {
    municipalityIds: [...new Set(municipalityIds)],
    keywords: [...new Set(keywords.map((keyword) => keyword.normalize('NFC').trim()))],
    maxPagesPerMunicipality,
    maxDepth,
  };
}

function summary(job) {
  const { results, ...rest } = job;
  return { ...rest, resultCount: results.length };
}

export async function createCrawlService({
  dataDirectory = fileURLToPath(new URL('../data/crawls/', import.meta.url)),
  municipalities = configuredMunicipalities,
  crawl = crawlMunicipality,
} = {}) {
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
      await save(job);
    }
  }

  async function run(job) {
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
          job.errors.push({ municipalityId: municipality.id, ...error });
          await save(job);
        };
        try {
          await crawl({
            municipality,
            options: job.options,
            async onPage(article) {
              job.pagesCrawled += 1;
              progress.pagesCrawled += 1;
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
        progress.status = progress.failedPages ? 'completed_with_errors' : 'completed';
        progress.finishedAt = new Date().toISOString();
        await save(job);
      }
      job.status = job.failedPages ? 'completed_with_errors' : 'completed';
    } catch (error) {
      job.status = 'failed';
      job.errors.push({ message: error.message });
    } finally {
      job.currentMunicipality = null;
      job.finishedAt = new Date().toISOString();
      try {
        await save(job);
      } finally {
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
  };
}
