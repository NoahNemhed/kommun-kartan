import { Router } from 'express';
import { createCrawlController } from '../controllers/crawlController.js';
import { createClassificationController } from '../controllers/classificationController.js';
import { health, welcome } from '../controllers/healthController.js';

export function createRoutes(crawlService, classificationService) {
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

  if (classificationService) {
    const classification = createClassificationController(classificationService);
    router.post('/api/classifications', classification.start);
    router.get('/api/classifications', classification.list);
    router.get('/api/classifications/run', classification.status);
    router.get('/api/classifications/export', classification.export);
    router.get('/api/classifications/:municipalityId', classification.get);
  }

  return router;
}
