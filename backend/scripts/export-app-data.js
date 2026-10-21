import '../config/env.js';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createClassificationService } from '../services/classificationService.js';
import { createCrawlService } from '../services/crawlService.js';

// Writes the stored classifications as the Android app's bundled assets.
const { values } = parseArgs({ options: { out: { type: 'string' } } });
const directory = path.resolve(values.out ?? fileURLToPath(new URL('../../app/src/main/assets/', import.meta.url)));
try {
  const service = createClassificationService({ crawlService: await createCrawlService() });
  const { scores, criteria, sources } = await service.exportForApp();
  if (!scores.scores.length) throw new Error('No classifications stored. Run npm run classify first.');
  await mkdir(directory, { recursive: true });
  for (const [name, value] of [['municipality_scores.json', scores], ['municipality_criteria.json', criteria], ['municipality_sources.json', sources]]) {
    await writeFile(path.join(directory, name), `${JSON.stringify(value, null, 2)}\n`);
  }
  console.log(`Wrote ${scores.scores.length} municipalities and ${sources.sources.length} sources to ${directory}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
