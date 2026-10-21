import '../config/env.js';
import { parseArgs } from 'node:util';
import { createCrawlService } from '../services/crawlService.js';

// Uses exactly the same persisted pipeline as POST /api/crawls.
const { values } = parseArgs({ options: {
  municipality: { type: 'string' },
  'max-pages': { type: 'string' },
  'max-depth': { type: 'string' },
  limit: { type: 'string' },
  since: { type: 'string' },
  'max-site-pages': { type: 'string' },
  'max-documents': { type: 'string' },
  concurrency: { type: 'string' },
  'no-ocr': { type: 'boolean' },
  'no-render': { type: 'boolean' },
  full: { type: 'boolean' },
} });
try {
  if (values.municipality !== undefined) {
    throw new Error('Municipality selection is no longer supported. Use all required sources: all 33 Skåne municipalities and Dataportal. Omit --municipality.');
  }
  const service = await createCrawlService();
  const input = {};
  if (values['max-pages']) input.maxPagesPerMunicipality = Number(values['max-pages']);
  if (values['max-depth']) input.maxDepth = Number(values['max-depth']);
  if (values.limit) input.limit = Number(values.limit);
  if (values.since) input.since = values.since;
  if (values['max-site-pages']) input.maxPagesPerSite = Number(values['max-site-pages']);
  if (values['max-documents']) input.maxDocumentsPerMunicipality = Number(values['max-documents']);
  if (values.concurrency) input.maxConcurrentSites = Number(values.concurrency);
  if (values['no-ocr']) input.ocr = false;
  if (values['no-render']) input.render = false;
  if (values.full) input.incremental = false;
  const job = await service.start(input);
  console.log(`Crawl ${job.id}`);
  let status;
  let previous;
  do {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    status = await service.get(job.id);
    const currentSource = status.currentSource ?? status.currentMunicipality;
    const progress = JSON.stringify([currentSource, status.pagesCrawled, status.pdfCount, status.sites.filter(({ status }) => status === 'running').map(({ host }) => host)]);
    if (previous !== progress) {
      console.log(`Source: ${currentSource ?? 'finished'} | pages=${status.pagesCrawled} PDFs=${status.pdfCount} blockedPDFs=${status.blockedPdfs.length} | sites=${status.sites.filter(({ status }) => status === 'running').map(({ host }) => host).join(', ')}`);
      previous = progress;
    }
  } while (status.status === 'running');
  console.log(JSON.stringify(status, null, 2));
  if (status.status !== 'completed') process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
