import assert from 'node:assert/strict';
import test from 'node:test';
import { createFirestoreCrawlModel } from '../models/firestore/crawlModel.js';
import { createFirestoreCrawlStateModel } from '../models/firestore/crawlStateModel.js';
import { byteSize } from '../models/firestore/limits.js';

const documentLimit = 1_048_576;

// Records every document written, and rejects one over the limit like Firestore.
function fakeDb() {
  const written = new Map();
  const set = async (path, data) => {
    if (byteSize(data) > documentLimit) throw new Error(`${path} exceeds the maximum allowed size`);
    written.set(path, data);
  };
  const collection = (prefix) => ({
    doc: (id) => ({ set: (data) => set(`${prefix}/${id}`, data), collection: (name) => collection(`${prefix}/${id}/${name}`) }),
  });
  return { written, collection,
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
