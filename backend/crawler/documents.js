import { createHash } from 'node:crypto';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const documentTypes = {
  'text/html': '.html',
  'application/xhtml+xml': '.html',
  'application/pdf': '.pdf',
  'application/msword': '.doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.ms-excel': '.xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
  'application/vnd.ms-powerpoint': '.ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': '.pptx',
  'application/vnd.oasis.opendocument.text': '.odt',
  'application/vnd.oasis.opendocument.spreadsheet': '.ods',
  'application/vnd.oasis.opendocument.presentation': '.odp',
  'application/rtf': '.rtf',
};
export const maxDocumentBytes = 20 * 1024 * 1024;

export async function storeDocument(directory, municipality, source) {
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
