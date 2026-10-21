import path from 'node:path';
import { ApiError } from '../errors/ApiError.js';

export const jobIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export function crawlDirectory(dataDirectory, jobId) {
  if (!jobIdPattern.test(jobId)) throw new ApiError(404, 'Crawl not found.');
  return path.resolve(dataDirectory, jobId);
}

export function municipalityDirectory(dataDirectory, municipalityId) {
  if (typeof municipalityId !== 'string' || !/^[a-z0-9][a-z0-9_-]*$/.test(municipalityId)) {
    throw new Error('Invalid municipality storage ID.');
  }
  return path.resolve(dataDirectory, municipalityId);
}

export function municipalityCrawlDirectory(dataDirectory, municipalityId, jobId) {
  const directory = municipalityDirectory(dataDirectory, municipalityId);
  // Validate IDs before using them as path segments, including during migration.
  crawlDirectory(dataDirectory, jobId);
  return path.join(directory, jobId);
}
