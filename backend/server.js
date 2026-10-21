import './config/env.js';
import { createApp } from './app.js';
import { createClassificationService } from './services/classificationService.js';
import { createCrawlService } from './services/crawlService.js';

const crawlService = await createCrawlService();
const classificationService = createClassificationService({ crawlService });
const app = createApp(crawlService, classificationService);
const port = process.env.PORT || 3000;

app.listen(port, () => {
  console.log(`Kommun-kartan API listening on port ${port}`);
});
