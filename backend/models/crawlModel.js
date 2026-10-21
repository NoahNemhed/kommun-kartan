import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ApiError } from '../errors/ApiError.js';

const jobIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

// Filesystem persistence only. The service owns live jobs and restart recovery.
export async function createCrawlModel({ dataDirectory }) {
  await mkdir(dataDirectory, { recursive: true });
  let writes = Promise.resolve();

  return {
    save(job) {
      const json = JSON.stringify(job, null, 2);
      const filename = path.join(dataDirectory, `${job.id}.json`);
      // Capture each snapshot before queuing it; concurrent callbacks must not
      // race on the same temporary file or publish an older snapshot last.
      writes = writes.catch(() => {}).then(async () => {
        await writeFile(`${filename}.tmp`, json, 'utf8');
        await rename(`${filename}.tmp`, filename);
      });
      return writes;
    },
    async findById(id) {
      if (!jobIdPattern.test(id)) throw new ApiError(404, 'Crawl not found.');
      try {
        return JSON.parse(await readFile(path.join(dataDirectory, `${id}.json`), 'utf8'));
      } catch (error) {
        if (error.code === 'ENOENT') throw new ApiError(404, 'Crawl not found.');
        throw error;
      }
    },
    async listIds() {
      return (await readdir(dataDirectory))
        .filter((filename) => filename.endsWith('.json') && jobIdPattern.test(filename.slice(0, -5)))
        .map((filename) => filename.slice(0, -5));
    },
  };
}
