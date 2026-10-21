import express from 'express';
import { ApiError } from './crawler/service.js';

export function createApp(crawlService) {
  const app = express();
  app.use(express.json({ limit: '32kb' }));

  app.get('/', (_req, res) => res.json({ message: 'Kommun-kartan API' }));
  app.get('/health', (_req, res) => res.json({ status: 'ok' }));
  app.get('/api/crawler/config', (_req, res) => res.json(crawlService.getConfig()));

  app.post('/api/crawls', async (req, res) => {
    const job = await crawlService.start(req.body ?? {});
    const statusUrl = `/api/crawls/${job.id}`;
    res.status(202).location(statusUrl).json({ ...job, statusUrl, resultsUrl: `${statusUrl}/results` });
  });
  app.get('/api/crawls', async (_req, res) => res.json(await crawlService.list()));
  app.get('/api/crawls/:id', async (req, res) => res.json(await crawlService.get(req.params.id)));
  app.get('/api/crawls/:id/results', async (req, res) => res.json(await crawlService.results(req.params.id)));
  app.get('/api/crawls/:id/coverage', async (req, res) => res.json(await crawlService.coverage(req.params.id)));
  app.get('/api/crawls/:id/pdfs', async (req, res) => res.json(await crawlService.pdfs(req.params.id)));
  app.get('/api/crawls/:id/documents', async (req, res) => res.json(await crawlService.documents(req.params.id)));
  app.get('/api/crawls/:id/documents/:documentId/download', async (req, res, next) => {
    const { filename, document } = await crawlService.documentFile(req.params.id, req.params.documentId);
    res.set('X-Content-Type-Options', 'nosniff');
    res.download(filename, document.filename, (error) => { if (error) next(error); });
  });

  app.use((error, _req, res, _next) => {
    if (error instanceof ApiError) return res.status(error.status).json({ error: error.message });
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON request body.' });
    if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Request body exceeds 32 KB.' });
    console.error(error);
    res.status(500).json({ error: 'An internal server error occurred.' });
  });
  return app;
}
