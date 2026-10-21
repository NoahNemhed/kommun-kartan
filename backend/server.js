import './config/env.js';
import { createApp } from './app.js';
import { createClassificationService } from './services/classificationService.js';

// Serves the stored classifications only; it never crawls or calls Gemini.
const classificationService = createClassificationService();
const app = createApp(classificationService);
const port = process.env.PORT || 3000;

app.listen(port, () => {
  console.log(`Kommun-kartan API listening on port ${port}`);
});
