import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { ApiError } from '../errors/ApiError.js';
import { crawlDirectory, jobIdPattern, municipalityCrawlDirectory, municipalityDirectory } from './crawlStorage.js';
import { recordSourceId } from '../config/crawlSources.js';

const collections = ['results', 'documents', 'pages', 'pdfs', 'blockedPdfs', 'duplicatePdfs', 'sites', 'errors'];

async function writeJson(filename, value) {
  await mkdir(path.dirname(filename), { recursive: true });
  await writeFile(`${filename}.tmp`, JSON.stringify(value, null, 2), 'utf8');
  await rename(`${filename}.tmp`, filename);
}

function partitionJob(job) {
  const keys = collections.filter((key) => Array.isArray(job[key]));
  const ids = [...new Set([
    ...(job.options?.municipalityIds ?? []),
    ...(job.municipalities ?? []).map(({ id }) => id),
    ...(job.externalSources ?? []).map(({ id }) => id),
    ...keys.flatMap((key) => job[key].map(recordSourceId).filter(Boolean)),
  ])];
  const manifest = { ...job, municipalityData: { version: 1, ids, keys, recordIndexes: {} } };
  const partitions = ids.map((municipalityId) => {
    const external = job.externalSources?.find(({ id }) => id === municipalityId);
    const progress = external ?? job.municipalities?.find(({ id }) => id === municipalityId);
    const identity = external ? { sourceId: municipalityId, sourceType: 'external', sourceName: external.name }
      : { municipalityId, municipalityCode: progress?.municipalityCode, municipalityName: progress?.name };
    return { crawlId: job.id, ...identity, status: progress?.status, recordIndexes: {} };
  });
  for (const key of keys) {
    manifest[key] = [];
    manifest.municipalityData.recordIndexes[key] = [];
    for (const partition of partitions) { partition[key] = []; partition.recordIndexes[key] = []; }
    job[key].forEach((record, index) => {
      const partition = partitions.find((entry) => recordSourceId(entry) === recordSourceId(record));
      if (partition) { partition[key].push(record); partition.recordIndexes[key].push(index); }
      else { manifest[key].push(record); manifest.municipalityData.recordIndexes[key].push(index); }
    });
  }
  return { manifest, partitions };
}

// Filesystem persistence only. The service owns live jobs and restart recovery.
export async function createCrawlModel({ dataDirectory, municipalities = [], externalSources = [] }) {
  const directories = [...municipalities, ...externalSources].map(({ id }) => municipalityDirectory(dataDirectory, id));
  await mkdir(dataDirectory, { recursive: true });
  await Promise.all(directories.map((directory) => mkdir(directory, { recursive: true })));
  let writes = Promise.resolve();
  const savedPartitions = new Map();

  return {
    // `released.ids` are finished sources whose records the service has saved
    // and dropped from memory; their files are complete and never rewritten.
    save(job, released = { ids: new Set() }) {
      const snapshot = JSON.parse(JSON.stringify(job));
      const filename = `${crawlDirectory(dataDirectory, snapshot.id)}.json`;
      const { manifest, partitions } = partitionJob(snapshot);
      // Validate every target before writing any part of a snapshot.
      const files = partitions.filter((partition) => !released.ids.has(recordSourceId(partition))).map((partition) => ({ partition,
        filename: path.join(municipalityCrawlDirectory(dataDirectory, recordSourceId(partition), snapshot.id), 'crawl.json') }));
      // Capture each snapshot before queuing it; concurrent callbacks must not
      // race on the same temporary file or publish an older snapshot last.
      writes = writes.catch(() => {}).then(async () => {
        for (const file of files) {
          const fingerprint = createHash('sha256').update(JSON.stringify(file.partition)).digest('hex');
          if (savedPartitions.get(file.filename) === fingerprint) continue;
          await writeJson(file.filename, file.partition);
          savedPartitions.set(file.filename, fingerprint);
        }
        // Publish the batch manifest after all municipality files exist.
        await writeJson(filename, manifest);
      });
      return writes;
    },
    async findById(id) {
      if (!jobIdPattern.test(id)) throw new ApiError(404, 'Crawl not found.');
      try {
        const stored = JSON.parse(await readFile(`${crawlDirectory(dataDirectory, id)}.json`, 'utf8'));
        if (!stored.municipalityData) return stored; // Legacy combined manifests remain readable.
        const { municipalityData, ...job } = stored;
        if (municipalityData.version !== 1) throw new Error('Unsupported crawl storage version.');
        const partitions = await Promise.all(municipalityData.ids.map(async (municipalityId) =>
          JSON.parse(await readFile(path.join(municipalityCrawlDirectory(dataDirectory, municipalityId, id), 'crawl.json'), 'utf8'))));
        for (const key of municipalityData.keys) {
          // Preserve original API ordering, including unassigned job-level errors.
          const records = [stored, ...partitions].flatMap((part) => (part[key] ?? []).map((record, index) => ({
            record, index: (part === stored ? municipalityData : part).recordIndexes[key][index],
          })));
          job[key] = records.sort((a, b) => a.index - b.index).map(({ record }) => record);
        }
        return job;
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
