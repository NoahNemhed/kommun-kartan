import { ApiError } from '../errors/ApiError.js';

// { municipalityIds?: string[], missingOnly?: boolean } — omitted IDs mean every
// municipality; missingOnly skips those that already have a classification.
export function validateClassificationInput(input, municipalities) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) throw new ApiError(400, 'Request body must be a JSON object.');
  const unknown = Object.keys(input).filter((key) => !['municipalityIds', 'missingOnly'].includes(key));
  if (unknown.length) throw new ApiError(400, `Unknown option: ${unknown.join(', ')}.`);
  if (input.missingOnly !== undefined && typeof input.missingOnly !== 'boolean') throw new ApiError(400, 'missingOnly must be a boolean.');
  const missingOnly = input.missingOnly ?? false;
  if (input.municipalityIds === undefined) return { municipalityIds: municipalities.map(({ id }) => id), missingOnly };
  const ids = input.municipalityIds;
  if (!Array.isArray(ids) || !ids.length || ids.some((id) => typeof id !== 'string')) {
    throw new ApiError(400, 'municipalityIds must be a non-empty array of municipality IDs.');
  }
  const missing = ids.filter((id) => !municipalities.some((municipality) => municipality.id === id));
  if (missing.length) throw new ApiError(400, `Unknown municipality: ${missing.join(', ')}.`);
  return { municipalityIds: [...new Set(ids)], missingOnly };
}
