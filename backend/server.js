import { createApp } from './app.js';
import { createCrawlService } from './crawler/service.js';

const crawlService = await createCrawlService();
const app = createApp(crawlService);
const port = process.env.PORT || 3000;

app.listen(port, () => {
  console.log(`Kommun-kartan API listening on port ${port}`);
});
