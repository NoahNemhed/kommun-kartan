import { createHash } from 'node:crypto';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { documentTypes, maxDocumentBytes } from '../config/documents.js';
import { ApiError } from '../errors/ApiError.js';

async function storeDocument(directory, municipality, source) {
  const bytes = Buffer.isBuffer(source.body) ? source.body : Buffer.from(source.body);
  if (!bytes.length || bytes.length > maxDocumentBytes) throw new Error('Document is empty or exceeds 20 MiB.');
  const extension = documentTypes[source.contentType];
  if (!extension) throw new Error(`Unsupported document type: ${source.contentType}`);
  const id = createHash('sha256').update(`${municipality.municipalityCode}:${source.sourceUrl}`).digest('hex');
  const filename = `${id}${extension}`;
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, `${filename}.tmp`), bytes);
  await rename(path.join(directory, `${filename}.tmp`), path.join(directory, filename));
  return {
    id,
    municipalityId: municipality.id,
    municipalityCode: municipality.municipalityCode,
    municipalityName: municipality.name,
    filename,
    sourceUrl: source.sourceUrl,
    finalUrl: source.finalUrl,
    sourcePageUrl: source.sourcePageUrl ?? null,
    sourceSitemapUrl: source.sourceSitemapUrl ?? null,
    title: source.title || source.name || null,
    name: source.name || source.title || null,
    ...(source.extractionStatus ? { extractionStatus: source.extractionStatus } : {}),
    publishedAt: source.publishedAt ?? null,
    sourcePagePublishedAt: source.sourcePagePublishedAt ?? null,
    collectedAt: new Date().toISOString(),
    contentType: source.contentType,
    sizeBytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    reviewStatus: 'unreviewed',
  };
}

export function createDocumentModel({ dataDirectory }) {
  return {
    store(jobId, municipality, source) {
      return storeDocument(path.join(dataDirectory, jobId, 'documents'), municipality, source);
    },
    findFile(job, documentId) {
      const document = (job.documents ?? []).find((entry) => entry.id === documentId);
      if (!document || !/^[a-f0-9]{64}\.[a-z0-9]+$/.test(document.filename)) throw new ApiError(404, 'Document not found.');
      return { filename: path.join(dataDirectory, job.id, 'documents', document.filename), document };
    },
  };
}
