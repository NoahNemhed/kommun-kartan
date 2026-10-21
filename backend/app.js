import express from 'express';
import { createRoutes } from './routes/index.js';
import { errorHandler } from './middleware/errorHandler.js';

export function createApp(crawlService) {
  const app = express();
  app.use(express.json({ limit: '32kb' }));
  app.use(createRoutes(crawlService));
  app.use(errorHandler);
  return app;
}
