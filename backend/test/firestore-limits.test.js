import assert from 'node:assert/strict';
import test from 'node:test';
import { createFirestoreCrawlModel } from '../models/firestore/crawlModel.js';
import { createFirestoreCrawlStateModel } from '../models/firestore/crawlStateModel.js';
import { byteSize } from '../models/firestore/limits.js';

const documentLimit = 1_048_576;

// Records every document written, and rejects one over the limit like Firestore.
function fakeDb() {
  const written = new Map();
  const counts = { reads: 0 };
  const read = (entries) => { counts.reads += Math.max(entries.length, 1); return { docs: entries.map(([path, data]) => ({ id: path.split('/').at(-1), data: () => data })) }; };
  const children = (prefix) => [...written].filter(([path]) => path.startsWith(`${prefix}/`) && !path.slice(prefix.length + 1).includes('/'));
  const set = async (path, data) => {
    if (byteSize(data) > documentLimit) throw new Error(`${path} exceeds the maximum allowed size`);
    written.set(path, data);
  };
  const collection = (prefix) => ({
    doc: (id) => ({ set: (data) => set(`${prefix}/${id}`, data), collection: (name) => collection(`${prefix}/${id}/${name}`),
      async get() { counts.reads += 1; const data = written.get(`${prefix}/${id}`); return { exists: Boolean(data), data: () => data }; } }),
    async get() { return read(children(prefix)); },
    where(field, operator, value) {
      const query = { select: () => query, async get() {
        if (operator === '==') return read(children(prefix).filter(([, data]) => data[field] === value));
        assert.equal(operator, 'in');
        assert.ok(value.length <= 30, 'Firestore allows at most 30 values in an in filter');
        return read(children(prefix).filter(([, data]) => value.includes(data[field])));
      } };
      return query;
    },
  });
  return { written, counts, collection,
    bulkWriter() {
      const pending = [];
      return { set: (reference, data) => { const write = reference.set(data); pending.push(write.catch(() => {})); return write; },
        close: () => Promise.all(pending) };
    } };
}

// A catalogue link like the ones Burlöv's library produced, about 1.5 kB long.
const longUrl = (index) => `https://bibliotek.burlov.se/web/arena/startsida?p_p_id=crDetailWicket_WAR_arenaportlet&p_p_lifecycle=1&${index}=${'x'.repeat(1500)}`;
const identity = { municipalityId: 'burlov', municipalityCode: '1231', sourceId: 'burlov' };

test('a source with very long URLs is saved in documents under the Firestore limit', async () => {
  const db = fakeDb();
  const model = createFirestoreCrawlModel({ db });
  const records = (count, make) => Array.from({ length: count }, (_value, index) => ({ ...make(index), ...identity }));
  const job = { id: '00000000-0000-4000-8000-000000000001', status: 'running', startedAt: '2026-10-22T08:00:00Z',
    municipalities: [{ id: 'burlov', status: 'completed' }], externalSources: [],
    sites: records(200, (index) => ({ host: `site-${index}.burlov.se`, origin: longUrl(index), status: 'completed' })),
    errors: records(500, (index) => ({ url: longUrl(index), code: 'not_found', message: 'HTTP 404' })),
    blockedPdfs: records(500, (index) => ({ url: longUrl(index) })),
    duplicatePdfs: records(500, (index) => ({ url: longUrl(index) })),
    documents: records(500, (index) => ({ id: `doc-${index}`, sourceUrl: longUrl(index) })),
    pages: records(4000, (index) => ({ url: longUrl(index), crawledAt: '2026-10-22T08:00:00Z' })),
    results: [], pdfs: [] };

  await model.save(job);
  const source = db.written.get(`crawls/${job.id}/sources/burlov`);
  assert.ok(source, 'the source document is written');
  assert.ok(byteSize(source) < documentLimit);
  assert.equal(source.pageCount, 4000);
  assert.equal(source.errorCount, 500);
  assert.ok(source.errors.length > 0 && source.errors.length < 500);
  assert.equal(source.errors.at(-1).url, longUrl(499), 'the newest errors are kept');
  assert.ok(db.written.has(`crawls/${job.id}`), 'the job document is written after its source');
});

test('crawl state with many long matched URLs is saved under the Firestore limit, newest first', async () => {
  const db = fakeDb();
  const model = createFirestoreCrawlStateModel({ db });
  const matchedUrls = Array.from({ length: 1000 }, (_value, index) => longUrl(index));
  await model.saveSource('burlov', { sourceId: 'burlov', keywordsHash: 'abc', sites: { 'burlov.se': { completeCrawlAt: '2026-10-22T08:00:00Z' } }, matchedUrls });
  const state = db.written.get('crawlState/burlov');
  assert.ok(byteSize(state) < documentLimit);
  assert.ok(state.matchedUrls.length > 0 && state.matchedUrls.length < 1000);
  assert.deepEqual(state.matchedUrls, matchedUrls.slice(0, state.matchedUrls.length));
  assert.equal(state.keywordsHash, 'abc');
});

test('classification reads only the asked-for municipality results, not the whole crawl', async () => {
  const db = fakeDb();
  const model = createFirestoreCrawlModel({ db });
  const ids = Array.from({ length: 34 }, (_value, index) => `kommun-${index}`);
  const records = (type) => ids.flatMap((municipalityId) => Array.from({ length: 20 }, (_value, index) => (
    { id: `${type}-${municipalityId}-${index}`, municipalityId, sourceId: municipalityId, url: `https://${municipalityId}.se/${type}-${index}`, text: 'AI', type })));
  const job = { id: '00000000-0000-4000-8000-000000000002', status: 'completed', startedAt: '2026-10-22T08:00:00Z',
    municipalities: ids.map((id) => ({ id, status: 'completed' })), externalSources: [],
    results: records('page'), pdfs: records('pdf'), pages: [], errors: [], sites: [], documents: [], blockedPdfs: [], duplicatePdfs: [] };
  await model.save(job);

  db.counts.reads = 0;
  const one = await model.findResults(job.id, ['kommun-3']);
  assert.equal(one.status, 'completed');
  assert.equal(one.results.length, 20);
  assert.ok(one.results.every(({ municipalityId }) => municipalityId === 'kommun-3'));
  assert.equal(db.counts.reads, 21, 'the crawl document and the results of one municipality');

  const all = await model.findResults(job.id, ids);
  assert.equal(all.results.length, 34 * 20, 'more than 30 municipalities are queried in chunks');

  db.counts.reads = 0;
  await model.findById(job.id);
  assert.ok(db.counts.reads > 1300, `reading the whole crawl costs ${db.counts.reads} reads`);
});

test('during a crawl, results of a finished municipality come from storage and of a running one from memory', async () => {
  const { createCrawlService } = await import('../services/crawlService.js');
  const db = fakeDb();
  const sources = ['malmo', 'lund'].map((id, index) => ({ id, municipalityCode: `128${index}`, name: id, websiteUrl: `https://${id}.se/`, startUrls: [`https://${id}.se/`] }));
  let service;
  let jobId;
  let during;
  service = await createCrawlService({ storage: 'firestore', firestore: db, municipalities: sources, externalSources: [], requireAllMunicipalities: false,
    async crawl({ municipality, onPage }) {
      const url = `${municipality.websiteUrl}ai`;
      await onPage({ url, title: 'AI', text: 'Kommunen använder AI.', matchedKeywords: ['AI'], score: 1 }, null, { url, crawledAt: '2026-10-22T12:00:00Z', statusCode: 200 });
      if (municipality.id === 'lund') during = await service.results(jobId, { municipalityIds: ['malmo', 'lund'] });
    } });
  jobId = (await service.start({ municipalityIds: ['malmo', 'lund'], maxConcurrentSources: 1 })).id;
  for (let i = 0; i < 200 && (await service.get(jobId)).status === 'running'; i += 1) await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual(during.results.map(({ municipalityId }) => municipalityId).sort(), ['lund', 'malmo']);
  const after = await service.results(jobId, { municipalityIds: ['lund'] });
  assert.deepEqual(after.results.map(({ municipalityId }) => municipalityId), ['lund']);
});
