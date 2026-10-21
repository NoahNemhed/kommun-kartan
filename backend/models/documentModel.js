import { createHash } from 'node:crypto';
import { access, copyFile, mkdir, readFile, rename, rmdir, unlink, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { documentTypes, maxDocumentBytes } from '../config/documents.js';
import { ApiError } from '../errors/ApiError.js';
import { crawlDirectory, municipalityCrawlDirectory } from './crawlStorage.js';
import { recordSourceId, sourceKey, sourceMetadata } from '../config/crawlSources.js';

function documentPaths(dataDirectory, jobId, document) {
  if (!/^[a-f0-9]{64}\.[a-z0-9]+$/.test(document.filename)) throw new ApiError(404, 'Document not found.');
  return {
    current: path.join(municipalityCrawlDirectory(dataDirectory, recordSourceId(document), jobId), 'documents', document.filename),
    legacy: path.join(crawlDirectory(dataDirectory, jobId), 'documents', document.filename),
  };
}

// Metadata shared by archived and non-archived (Firestore) originals.
export function documentMetadata(municipality, source) {
  const bytes = Buffer.isBuffer(source.body) ? source.body : Buffer.from(source.body);
  if (!bytes.length || bytes.length > maxDocumentBytes) throw new Error('Document is empty or exceeds 20 MiB.');
  const extension = documentTypes[source.contentType];
  if (!extension) throw new Error(`Unsupported document type: ${source.contentType}`);
  const id = createHash('sha256').update(`${sourceKey(municipality)}:${source.sourceUrl}`).digest('hex');
  return { bytes, metadata: {
    id,
    ...sourceMetadata(municipality),
    filename: `${id}${extension}`,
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
  } };
}

async function storeDocument(directory, municipality, source) {
  const { bytes, metadata } = documentMetadata(municipality, source);
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, `${metadata.filename}.tmp`), bytes);
  await rename(path.join(directory, `${metadata.filename}.tmp`), path.join(directory, metadata.filename));
  return metadata;
}

export function createDocumentModel({ dataDirectory }) {
  return {
    store(jobId, municipality, source) {
      return storeDocument(path.join(municipalityCrawlDirectory(dataDirectory, municipality.id, jobId), 'documents'), municipality, source);
    },
    async findFile(job, documentId) {
      const document = (job.documents ?? []).find((entry) => entry.id === documentId);
      if (!document) throw new ApiError(404, 'Document not found.');
      const paths = documentPaths(dataDirectory, job.id, document);
      try { await access(paths.current); return { filename: paths.current, document }; }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
      try { await access(paths.legacy); return { filename: paths.legacy, document }; }
      catch (error) { if (error.code === 'ENOENT') throw new ApiError(404, 'Document not found.'); throw error; }
    },
    async migrateLegacyFiles(job) {
      let moved = 0;
      for (const document of job.documents ?? []) {
        const paths = documentPaths(dataDirectory, job.id, document);
        let original;
        try { original = await readFile(paths.legacy); }
        catch (error) {
          if (error.code !== 'ENOENT') throw error;
          await access(paths.current); // Already migrated, or report a missing original.
          continue;
        }
        await mkdir(path.dirname(paths.current), { recursive: true });
        try { await copyFile(paths.legacy, paths.current, constants.COPYFILE_EXCL); }
        catch (error) { if (error.code !== 'EEXIST') throw error; }
        const copied = await readFile(paths.current);
        if (!original.equals(copied)) throw new Error(`Conflicting document during migration: ${document.filename}`);
        await unlink(paths.legacy); // Remove only after verifying the destination bytes.
        moved += 1;
      }
      for (const directory of [path.join(crawlDirectory(dataDirectory, job.id), 'documents'), crawlDirectory(dataDirectory, job.id)]) {
        try { await rmdir(directory); }
        catch (error) { if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes(error.code)) throw error; }
      }
      return moved;
    },
  };
}
