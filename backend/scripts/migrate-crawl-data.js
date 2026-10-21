import { migrateCrawlData } from '../services/crawlMigrationService.js';

try {
  console.log(JSON.stringify(await migrateCrawlData(), null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
