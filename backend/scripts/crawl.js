import { parseArgs } from 'node:util';
import { createCrawlService } from '../crawler/service.js';

// Uses exactly the same persisted pipeline as POST /api/crawls.
const { values } = parseArgs({ options: {
  municipality: { type: 'string' },
  'max-pages': { type: 'string' },
  'max-depth': { type: 'string' },
} });
try {
  const service = await createCrawlService();
  const input = {};
  if (values.municipality) input.municipalityIds = values.municipality.split(',');
  if (values['max-pages']) input.maxPagesPerMunicipality = Number(values['max-pages']);
  if (values['max-depth']) input.maxDepth = Number(values['max-depth']);
  const job = await service.start(input);
  console.log(`Crawl ${job.id}`);
  let status;
  let previous;
  do {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    status = await service.get(job.id);
    if (previous !== status.currentMunicipality) {
      console.log(`Municipality: ${status.currentMunicipality || 'finished'}`);
      previous = status.currentMunicipality;
    }
  } while (status.status === 'running');
  console.log(JSON.stringify(status, null, 2));
  if (status.status !== 'completed') process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
