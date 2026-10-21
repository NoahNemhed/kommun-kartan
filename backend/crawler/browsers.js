import { fileURLToPath } from 'node:url';

// `npm install` (postinstall) puts Chromium inside the project, so the same
// path works locally and on hosts that only keep the project directory, such
// as Render. An explicit PLAYWRIGHT_BROWSERS_PATH still takes precedence.
export const browsersPath = fileURLToPath(new URL('../.playwright/', import.meta.url));
process.env.PLAYWRIGHT_BROWSERS_PATH ||= browsersPath;
