import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Local settings from backend/.env. Variables already set in the environment
// (for example on Render) take precedence. Tests do not load this file.
const envFile = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);
