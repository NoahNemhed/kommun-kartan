import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createGeminiClient, modelKey, QuotaExhaustedError } from '../classifier/gemini.js';
import { buildPrompt, promptVersion, responseSchema } from '../classifier/prompt.js';
import { collectRecords, selectSources } from '../classifier/sources.js';
import { validateClassification } from '../classifier/validate.js';
import { classificationLimits, criteria, maturityLevel } from '../config/criteria.js';

const finishedStatuses = new Set(['completed', 'completed_with_errors']);
import { municipalities as configuredMunicipalities } from '../crawler/municipalities.js';
import { ApiError } from '../errors/ApiError.js';
import { createClassificationModel } from '../models/classificationModel.js';
import { connectFirestore } from '../models/firestore/client.js';
import { createFirestoreClassificationModel } from '../models/firestore/classificationModel.js';
import { validateClassificationInput } from '../validators/classificationValidator.js';
import { appMunicipalities } from '../views/classificationView.js';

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

  function geminiClient() {
    try { client ??= createGeminiClient(); }
    catch (error) { throw new ApiError(503, error.message); }
    return client;
  }

  // Each municipality is classified from the newest crawl in which it
  // finished: incremental crawls fetch every earlier match again, so that crawl
  // holds all current material. A crawl where the municipality failed or was
  // blocked is passed over, so an outage does not erase its sources. A crawl
  // still running counts for the municipalities it has already finished.
  async function loadRecords(municipalityIds) {
    const crawls = await crawlService.list();
    // Each municipality uses its newest crawl; each crawl is read once, for
    // only the municipalities that use it.
    const chosen = new Map();
    for (const id of municipalityIds) {
      const crawl = crawls.find(({ municipalities: progress = [] }) => progress.some((entry) => entry.id === id && finishedStatuses.has(entry.status)));
      if (crawl) chosen.set(crawl.id, [...(chosen.get(crawl.id) ?? []), id]);
    }
    const byMunicipality = new Map();
    for (const [crawlId, ids] of chosen) {
      const results = (await crawlService.results(crawlId, { municipalityIds: ids })).results ?? [];
      for (const id of ids) {
        const records = results.filter(({ municipalityId }) => municipalityId === id);
        byMunicipality.set(id, { crawlId, records: collectRecords([{ id: crawlId, results: records }]).get(id) ?? [] });
      }
    }
    return byMunicipality;
  }

  async function classifyMunicipality(municipality, { crawlId = null, records = [] } = {}, gemini) {
    const sources = selectSources(records, limits);
    const base = {
      municipalityId: municipality.id, municipalityCode: municipality.municipalityCode, municipalityName: municipality.name,
      classifiedAt: new Date().toISOString(), model: gemini.model, promptVersion, crawlId, sourcesReviewed: sources.length,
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
      const records = await loadRecords(municipalityIds.filter((id) => !existing.has(id)));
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
          const record = await classifyMunicipality(municipality, records.get(id), gemini);
          await model.save(record);
          Object.assign(progress, { status: record.status, totalScore: record.totalScore, sourcesReviewed: record.sourcesReviewed,
            sourcesCited: record.sources.length, model: record.model });
        } catch (error) {
          Object.assign(progress, { status: error instanceof QuotaExhaustedError ? 'skipped' : 'failed', error: error.message });
          if (error instanceof QuotaExhaustedError) Object.assign(job, { quotaExhausted: true, error: error.message });
        }
        onProgress?.(job, progress);
      }
      job.status = job.quotaExhausted ? 'quota_exhausted'
        : job.municipalities.some(({ status }) => status === 'failed') ? 'completed_with_errors' : 'completed';
      // The models that answered; a used-up quota moves the client on to the next one.
      job.models = [...new Set(job.municipalities.map(({ status, model: used }) => status === 'classified' && used).filter(Boolean))];
    } catch (error) {
      job.status = 'failed';
      job.error = error.message;
    }
    job.finishedAt = new Date().toISOString();
    return job;
  }

  return {
    // Classifies the given municipalities (all by default) and waits for the
    // result. Runs from the command line (npm run classify).
    async classify(input, { onProgress } = {}) {
      if (activeRun) throw new ApiError(409, 'A classification is already running.');
      const { municipalityIds, missingOnly } = validateClassificationInput(input ?? {}, municipalities);
      const gemini = geminiClient();
      const job = { id: randomUUID(), status: 'running', startedAt: new Date().toISOString(), finishedAt: null, model: gemini.model, promptVersion, missingOnly,
        municipalities: municipalityIds.map((id) => ({ id, status: 'pending' })) };
      activeRun = job;
      try {
        return await run(job, municipalityIds, gemini, onProgress);
      } finally {
        activeRun = null;
      }
    },
    async list() {
      return (await model.list()).sort((a, b) => a.municipalityCode.localeCompare(b.municipalityCode));
    },
    get(municipalityId) {
      return model.findById(municipalityId);
    },
    async forApp() {
      return appMunicipalities(await model.list());
    },
  };
}
