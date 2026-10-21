import { mkdir, writeFile } from 'node:fs/promises';
import { createCrawlService } from '../services/crawlService.js';
import { registrySource } from '../crawler/municipalities.js';

// Small real-site audit, deliberately separate from the offline test suite.
const service = await createCrawlService();
const job = await service.start({ maxPagesPerMunicipality: 3, maxDepth: 1, maxDocumentsPerMunicipality: 2 });
console.log(`Audit crawl: ${job.id}`);
let previous;
let status;
do {
  await new Promise((resolve) => setTimeout(resolve, 1000));
  status = await service.get(job.id);
  if (previous !== status.currentMunicipality) {
    console.log(`${new Date().toISOString()} municipality=${status.currentMunicipality ?? 'finished'} pages=${status.pagesCrawled} matches=${status.resultCount} documents=${status.documentCount} errors=${status.failedPages}`);
    previous = status.currentMunicipality;
  }
} while (status.status === 'running');
const report = { ...await service.coverage(job.id), registrySource, options: status.options };
await mkdir(new URL('../reports/', import.meta.url), { recursive: true });
await writeFile(new URL('../reports/latest-coverage.json', import.meta.url), `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({ jobId: job.id, status: status.status, collected: report.collectedCount, expected: report.expectedCount,
  municipalitiesWithAiMatches: report.municipalitiesWithAiMatches, missingMunicipalities: report.missingMunicipalities }, null, 2));
if (!report.allMunicipalitiesCollected) process.exitCode = 1;
