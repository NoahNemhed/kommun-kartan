import '../config/env.js';
import { parseArgs } from 'node:util';
import { createClassificationService } from '../services/classificationService.js';
import { createCrawlService } from '../services/crawlService.js';

// Same pipeline as POST /api/classifications, but waits for the result.
const { values } = parseArgs({ options: { municipality: { type: 'string', multiple: true }, missing: { type: 'boolean' } } });
try {
  const crawlService = await createCrawlService();
  const service = createClassificationService({ crawlService });
  const job = await service.classify({ ...(values.municipality ? { municipalityIds: values.municipality } : {}), ...(values.missing ? { missingOnly: true } : {}) }, {
    onProgress(_job, { id, status, totalScore, sourcesReviewed, sourcesCited, model, error }) {
      if (status === 'running' || status === 'already_classified') return;
      const result = totalScore === undefined ? '' : ` score=${totalScore} reviewed=${sourcesReviewed} cited=${sourcesCited}${status === 'classified' ? ` model=${model}` : ''}`;
      console.log(`${id}: ${status}${result}${error ? ` (${error})` : ''}`);
    },
  });
  console.log(`Classification ${job.status}${job.models?.length ? ` with ${job.models.join(', ')}` : ''} (prompt v${job.promptVersion}).`);
  if (job.error) console.error(job.error);
  if (job.status !== 'completed') process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
