import { Router } from 'express';
import { createCrawlController } from '../controllers/crawlController.js';
import { health, welcome } from '../controllers/healthController.js';

export function createRoutes(crawlService) {
  const router = Router();
  const crawl = createCrawlController(crawlService);

  router.get('/', welcome);
  router.get('/health', health);
  router.get('/api/crawler/config', crawl.config);
  router.post('/api/crawls', crawl.start);
  router.get('/api/crawls', crawl.list);
  router.get('/api/crawls/:id', crawl.get);
  router.get('/api/crawls/:id/results', crawl.results);
  router.get('/api/crawls/:id/coverage', crawl.coverage);
  router.get('/api/crawls/:id/pdfs', crawl.pdfs);
  router.get('/api/crawls/:id/documents', crawl.documents);
  router.get('/api/crawls/:id/documents/:documentId/download', crawl.download);

  return router;
}
