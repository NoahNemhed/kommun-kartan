import { ApiError } from '../errors/ApiError.js';
import { defaults } from '../config/crawler.js';
import { defaultKeywords } from '../crawler/content.js';
import { parseSince } from '../crawler/discovery.js';

export function validateCrawlOptions(input, municipalities, { requireAllMunicipalities = false } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ApiError(400, 'Expected a JSON object.');
  const allowedFields = ['municipalityIds', 'keywords', ...Object.keys(defaults), 'limit'];
  if (Object.keys(input).some((key) => !allowedFields.includes(key))) throw new ApiError(400, `Allowed fields: ${allowedFields.join(', ')}.`);
  const municipalityIds = input.municipalityIds ?? municipalities.map(({ id }) => id);
  if (!Array.isArray(municipalityIds) || !municipalityIds.length
    || municipalityIds.some((id) => !municipalities.some((municipality) => municipality.id === id))) {
    throw new ApiError(400, 'municipalityIds must be a non-empty array of configured municipality IDs.');
  }
  if (requireAllMunicipalities && municipalities.some(({ id }) => !municipalityIds.includes(id))) {
    throw new ApiError(400, `Every crawl must include all ${municipalities.length} configured municipalities. Omit municipalityIds to use all required sources.`);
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
  for (const [key, min, max] of [['maxPagesPerSite', 1, 2000], ['maxConcurrentSites', 1, 16], ['maxConcurrentSources', 1, 4], ['requestsPerSecond', 1, 4], ['maxPdfsPerAiPage', 0, 5]]) {
    extra[key] = input[key] ?? defaults[key];
    if (!Number.isInteger(extra[key]) || extra[key] < min || extra[key] > max) throw new ApiError(400, `${key} must be an integer between ${min} and ${max}.`);
  }
  if (input.ocr !== undefined && typeof input.ocr !== 'boolean') throw new ApiError(400, 'ocr must be a boolean.');
  if (input.render !== undefined && typeof input.render !== 'boolean') throw new ApiError(400, 'render must be a boolean.');
  if (input.incremental !== undefined && typeof input.incremental !== 'boolean') throw new ApiError(400, 'incremental must be a boolean.');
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
    render: input.render ?? defaults.render,
    incremental: input.incremental ?? defaults.incremental,
  };
}
