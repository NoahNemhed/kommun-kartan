import { Router } from 'express';
import { createClassificationController } from '../controllers/classificationController.js';
import { health, welcome } from '../controllers/healthController.js';
import { rateLimit as createRateLimit } from '../middleware/rateLimit.js';

// The API only serves the classifications to the app. Crawls and Gemini
// classification run from the command line (scripts/), never over HTTP.
// /api routes are rate limited per client; / and /health are not, so Render's
// health checks never hit the limit.
export function createRoutes(classificationService, { rateLimit = {} } = {}) {
  const router = Router();
  const classification = createClassificationController(classificationService);

  router.get('/', welcome);
  router.get('/health', health);
  router.use('/api', createRateLimit(rateLimit));
  router.get('/api/app/municipalities', classification.app);

  return router;
}
