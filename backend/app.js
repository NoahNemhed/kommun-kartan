import express from 'express';
import morgan from 'morgan';
import { createRoutes } from './routes/index.js';
import { errorHandler } from './middleware/errorHandler.js';

// Requests are logged with morgan: short colored lines locally, Apache
// combined format in production (Render).
export function createApp(classificationService, { logRequests = true } = {}) {
  const app = express();
  if (logRequests) app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
  app.use(createRoutes(classificationService));
  app.use(errorHandler);
  return app;
}
