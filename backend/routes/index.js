import { Router } from 'express';
import { createClassificationController } from '../controllers/classificationController.js';
import { health, welcome } from '../controllers/healthController.js';

// The API only serves the classifications to the app. Crawls and Gemini
// classification run from the command line (scripts/), never over HTTP.
export function createRoutes(classificationService) {
  const router = Router();
  const classification = createClassificationController(classificationService);

  router.get('/', welcome);
  router.get('/health', health);
  router.get('/api/app/municipalities', classification.app);

  return router;
}
