import express from 'express';
import { createRoutes } from './routes/index.js';
import { errorHandler } from './middleware/errorHandler.js';

export function createApp(crawlService, classificationService) {
  const app = express();
  app.use(createRoutes(crawlService, classificationService));
  app.use(errorHandler);
  return app;
}
