import { mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ApiError } from '../errors/ApiError.js';

const municipalityIdPattern = /^[a-z0-9-]+$/;

// Latest classification per municipality, one JSON file each.
export function createClassificationModel({ directory }) {
  const filename = (id) => path.join(directory, `${id}.json`);
  return {
    async save(record) {
      if (!municipalityIdPattern.test(record.municipalityId)) throw new Error(`Invalid municipality ID: ${record.municipalityId}`);
      await mkdir(directory, { recursive: true });
      await writeFile(`${filename(record.municipalityId)}.tmp`, JSON.stringify(record, null, 2), 'utf8');
      await rename(`${filename(record.municipalityId)}.tmp`, filename(record.municipalityId));
    },
    async findById(id) {
      if (!municipalityIdPattern.test(id)) throw new ApiError(404, 'Classification not found.');
      try { return JSON.parse(await readFile(filename(id), 'utf8')); }
      catch (error) { if (error.code === 'ENOENT') throw new ApiError(404, 'Classification not found.'); throw error; }
    },
    async list() {
      let names;
      try { names = await readdir(directory); }
      catch (error) { if (error.code === 'ENOENT') return []; throw error; }
      return Promise.all(names.filter((name) => name.endsWith('.json')).map(async (name) => JSON.parse(await readFile(path.join(directory, name), 'utf8'))));
    },
  };
}
