import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createGeminiClient, modelKey, QuotaExhaustedError } from '../classifier/gemini.js';
import { buildPrompt, promptVersion, responseSchema } from '../classifier/prompt.js';
import { collectRecords, selectSources } from '../classifier/sources.js';
import { validateClassification } from '../classifier/validate.js';
import { classificationLimits, criteria, maturityLevel } from '../config/criteria.js';
import { municipalities as configuredMunicipalities } from '../crawler/municipalities.js';
import { ApiError } from '../errors/ApiError.js';
import { createClassificationModel } from '../models/classificationModel.js';
import { connectFirestore } from '../models/firestore/client.js';
import { createFirestoreClassificationModel } from '../models/firestore/classificationModel.js';
import { validateClassificationInput } from '../validators/classificationValidator.js';
import { appExport } from '../views/classificationView.js';

// Scores each municipality on the five criteria with Gemini, from the crawled
// AI matches, and stores the latest result per municipality with its sources.
export function createClassificationService({
  crawlService,
  directory = fileURLToPath(new URL('../data/classifications/', import.meta.url)),
  municipalities = configuredMunicipalities,
  storage = process.env.CRAWL_STORAGE || 'local',
  firestore = storage === 'firestore' ? connectFirestore() : null,
  // { model, generateJson(prompt, schema) }; created on first use so the API starts without a key.
  gemini = null,
  limits = classificationLimits,
} = {}) {
  const model = firestore ? createFirestoreClassificationModel({ db: firestore }) : createClassificationModel({ directory });
  let client = gemini;
  let activeRun = null;
  let lastRun = null;

  function geminiClient() {
    try { client ??= createGeminiClient(); }
    catch (error) { throw new ApiError(503, error.message); }
    return client;
  }

  // Newest finished crawls first, so the newest copy of a page wins.
  async function loadRecords() {
    const crawls = (await crawlService.list()).filter(({ status }) => status !== 'running').slice(0, limits.maxCrawls);
    const loaded = [];
    for (const { id } of crawls) loaded.push({ id, results: (await crawlService.results(id)).results ?? [] });
    return { crawlIds: crawls.map(({ id }) => id), records: collectRecords(loaded) };
  }

  async function classifyMunicipality(municipality, records, crawlIds, gemini) {
    const sources = selectSources(records, limits);
    const base = {
      municipalityId: municipality.id, municipalityCode: municipality.municipalityCode, municipalityName: municipality.name,
      classifiedAt: new Date().toISOString(), model: gemini.model, promptVersion, crawlIds, sourcesReviewed: sources.length,
    };
    if (!sources.length) {
      return { ...base, status: 'no_sources', totalScore: 0, maturityLevel: maturityLevel(0), summary: '', rejectedEvidence: 0, sources: [],
        criteria: criteria.map(({ id, title, maximumPoints }) => ({ id, title, points: 0, maximumPoints, rationale: 'Inga insamlade källor.', evidence: [] })) };
    }
    const response = await gemini.generateJson(buildPrompt({ municipality, sources }), responseSchema);
    const result = validateClassification(response, sources, limits);
    const cited = new Set(result.criteria.flatMap(({ evidence }) => evidence.map(({ sourceId }) => sourceId)));
    return {
      ...base, model: response[modelKey] ?? gemini.model, status: 'classified', ...result,
      sources: sources.filter(({ id }) => cited.has(id)).map(({ id, crawlId, url, title, type, publishedAt, crawledAt, sha256 }) => ({
        id, crawlId, url, title, type, publishedAt, crawledAt, sha256,
        criterionIds: result.criteria.filter(({ evidence }) => evidence.some(({ sourceId }) => sourceId === id)).map(({ id: criterionId }) => criterionId),
      })),
    };
  }

  // Municipalities are classified one at a time. A failure keeps that
  // municipality's previous classification. When the daily Gemini quota is
  // used up the run stops; the rest are `skipped` and can be run later with
  // `missingOnly`.
  async function run(job, municipalityIds, gemini, onProgress) {
    try {
      const existing = job.missingOnly ? new Set((await model.list()).map(({ municipalityId }) => municipalityId)) : new Set();
      const { crawlIds, records } = await loadRecords();
      for (const id of municipalityIds) {
        const municipality = municipalities.find((entry) => entry.id === id);
        const progress = job.municipalities.find((entry) => entry.id === id);
        if (existing.has(id)) {
          progress.status = 'already_classified';
          continue;
        }
        if (job.quotaExhausted) {
          progress.status = 'skipped';
          continue;
        }
        progress.status = 'running';
        onProgress?.(job, progress);
        try {
          const record = await classifyMunicipality(municipality, records.get(id) ?? [], crawlIds, gemini);
          await model.save(record);
          Object.assign(progress, { status: record.status, totalScore: record.totalScore, sourcesCited: record.sources.length, model: record.model });
        } catch (error) {
          Object.assign(progress, { status: error instanceof QuotaExhaustedError ? 'skipped' : 'failed', error: error.message });
          if (error instanceof QuotaExhaustedError) Object.assign(job, { quotaExhausted: true, error: error.message });
        }
        onProgress?.(job, progress);
      }
      job.status = job.quotaExhausted ? 'quota_exhausted'
        : job.municipalities.some(({ status }) => status === 'failed') ? 'completed_with_errors' : 'completed';
    } catch (error) {
      job.status = 'failed';
      job.error = error.message;
    }
    job.finishedAt = new Date().toISOString();
    return job;
  }

  function begin(input) {
    if (activeRun) throw new ApiError(409, 'A classification is already running.');
    const { municipalityIds, missingOnly } = validateClassificationInput(input ?? {}, municipalities);
    const gemini = geminiClient();
    const job = { id: randomUUID(), status: 'running', startedAt: new Date().toISOString(), finishedAt: null, model: gemini.model, promptVersion, missingOnly,
      municipalities: municipalityIds.map((id) => ({ id, status: 'pending' })) };
    activeRun = job;
    return { job, municipalityIds, gemini };
  }

  function finish(job) {
    lastRun = job;
    activeRun = null;
    return job;
  }

  return {
    // Starts in the background (HTTP API); poll status().
    start(input) {
      const { job, municipalityIds, gemini } = begin(input);
      run(job, municipalityIds, gemini).then(finish);
      return job;
    },
    // Waits for the result (command line).
    async classify(input, { onProgress } = {}) {
      const { job, municipalityIds, gemini } = begin(input);
      return finish(await run(job, municipalityIds, gemini, onProgress));
    },
    status() {
      const job = activeRun ?? lastRun;
      if (!job) throw new ApiError(404, 'No classification has run since the server started.');
      return job;
    },
    async list() {
      return (await model.list()).sort((a, b) => a.municipalityCode.localeCompare(b.municipalityCode));
    },
    get(municipalityId) {
      return model.findById(municipalityId);
    },
    async exportForApp() {
      return appExport(await model.list());
    },
  };
}
