import { fileURLToPath } from 'node:url';
import { createCrawlModel } from '../models/crawlModel.js';
import { createDocumentModel } from '../models/documentModel.js';
import { municipalities as configuredMunicipalities, validateSkaneRegistry } from '../crawler/municipalities.js';
import { externalSources as configuredExternalSources } from '../config/crawlSources.js';

export async function migrateCrawlData({
  dataDirectory = fileURLToPath(new URL('../data/crawls/', import.meta.url)),
  municipalities = configuredMunicipalities,
  externalSources = municipalities === configuredMunicipalities ? configuredExternalSources : [],
} = {}) {
  if (municipalities === configuredMunicipalities) validateSkaneRegistry();
  const crawls = await createCrawlModel({ dataDirectory, municipalities, externalSources });
  const documents = createDocumentModel({ dataDirectory });
  const jobs = await Promise.all((await crawls.listIds()).map((id) => crawls.findById(id)));
  if (jobs.some(({ status }) => status === 'running')) throw new Error('Wait for running crawls to finish before migrating data.');
  const migrated = [];
  for (const job of jobs) {
    await crawls.save(job);
    const movedDocuments = await documents.migrateLegacyFiles(job);
    migrated.push({ id: job.id, movedDocuments });
  }
  return migrated;
}
