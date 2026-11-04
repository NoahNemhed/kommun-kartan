import express from 'express';
import morgan from 'morgan';
import { createRoutes } from './routes/index.js';
import { errorHandler } from './middleware/errorHandler.js';
import { rateLimitOptionsFromEnv } from './middleware/rateLimit.js';

// Requests are logged with morgan: short colored lines locally, Apache
// combined format in production (Render).
//
// Render sits behind a proxy, so req.ip must come from X-Forwarded-For for the
// per-client rate limit to work. TRUST_PROXY overrides the hop count.
export function createApp(classificationService, { logRequests = true, rateLimit = rateLimitOptionsFromEnv() } = {}) {
  const app = express();
  const trustProxy = process.env.TRUST_PROXY ?? (process.env.NODE_ENV === 'production' ? '1' : '');
  if (trustProxy) app.set('trust proxy', /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy);
  if (logRequests) app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
  app.use(createRoutes(classificationService, { rateLimit }));
  app.use(errorHandler);
  return app;
}
