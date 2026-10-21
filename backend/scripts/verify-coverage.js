import '../config/env.js';
import { createCrawlService } from '../services/crawlService.js';

try {
  const service = await createCrawlService();
  const id = process.argv[2] || (await service.list())[0]?.id;
  if (!id) throw new Error('No saved crawl exists. Run npm run crawl first.');
  const report = await service.coverage(id);
  console.log(JSON.stringify(report, null, 2));
  if (!report.allMunicipalitiesCollected) process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
