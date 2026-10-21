import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

const sourceIdPattern = /^[a-z0-9-]+$/;
const hashPattern = /^[a-f0-9]{64}$/;

async function readJson(filename) {
  try { return JSON.parse(await readFile(filename, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

async function writeJson(filename, value) {
  await mkdir(path.dirname(filename), { recursive: true });
  await writeFile(`${filename}.tmp`, JSON.stringify(value), 'utf8');
  await rename(`${filename}.tmp`, filename);
}

// Memory between crawls: per-source incremental state and extracted PDF text
// by content hash. Losing it only makes the next crawl a full one.
export function createCrawlStateModel({ directory }) {
  return {
    async getSource(sourceId) {
      if (!sourceIdPattern.test(sourceId)) throw new Error(`Invalid source ID: ${sourceId}`);
      return readJson(path.join(directory, 'sources', `${sourceId}.json`));
    },
    async saveSource(sourceId, state) {
      if (!sourceIdPattern.test(sourceId)) throw new Error(`Invalid source ID: ${sourceId}`);
      await writeJson(path.join(directory, 'sources', `${sourceId}.json`), state);
    },
    pdfCache: {
      async get(hash) {
        if (!hashPattern.test(hash)) return null;
        return readJson(path.join(directory, 'pdfs', `${hash}.json`));
      },
      async put(hash, extraction) {
        if (!hashPattern.test(hash)) return;
        await writeJson(path.join(directory, 'pdfs', `${hash}.json`), extraction);
      },
    },
  };
}
