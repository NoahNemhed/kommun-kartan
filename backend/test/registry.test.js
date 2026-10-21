import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { municipalities, registrySource, validateSkaneRegistry } from '../crawler/municipalities.js';

test('all 33 Skåne municipalities have unique codes, IDs and official websites', async () => {
  // The app's map of Skåne lists the same 33 municipalities.
  const { features } = JSON.parse(await readFile(new URL('../../app/src/main/assets/skane.geojson', import.meta.url), 'utf8'));
  assert.equal(municipalities.length, 33);
  assert.equal(new Set(municipalities.map(({ id }) => id)).size, 33);
  assert.equal(new Set(municipalities.map(({ municipalityCode }) => municipalityCode)).size, 33);
  assert.deepEqual(municipalities.map(({ municipalityCode, name }) => [municipalityCode, name]).sort(), features.map(({ properties }) => [properties.kommunkod, properties.kommunnamn]).sort());
  for (const municipality of municipalities) {
    assert.match(municipality.municipalityCode, /^12\d{2}$/);
    assert.equal(new URL(municipality.websiteUrl).protocol, 'https:');
    for (const seed of municipality.startUrls) assert.ok(municipality.allowedHosts.includes(new URL(seed).hostname));
  }
  assert.match(registrySource.url, /^https:\/\/skaneskommuner.se\//);
});

test('runtime registry validation rejects missing and duplicate municipalities', () => {
  assert.doesNotThrow(() => validateSkaneRegistry());
  assert.throws(() => validateSkaneRegistry(municipalities.slice(1)));
  assert.throws(() => validateSkaneRegistry([...municipalities.slice(1), municipalities[1]]));
});

test('all municipality homepages match the permanent crawl entrypoints', () => {
  const expectedWebsites = {
    1260: 'https://www.bjuv.se/',
    1272: 'https://www.bromolla.se/',
    1231: 'https://burlov.se/',
    1278: 'https://www.bastad.se/',
    1285: 'https://www.eslov.se/',
    1283: 'https://helsingborg.se/',
    1293: 'https://www.hassleholm.se/',
    1284: 'https://www.hoganas.se/',
    1266: 'https://www.horby.se/',
    1267: 'https://www.hoor.se/',
    1276: 'https://www.klippan.se/',
    1290: 'https://www.kristianstad.se/',
    1261: 'https://www.kavlinge.se/',
    1282: 'https://www.landskrona.se/',
    1262: 'https://lomma.se/',
    1281: 'https://lund.se/',
    1280: 'https://malmo.se/',
    1273: 'https://www.osby.se/',
    1275: 'https://www.perstorp.se/',
    1291: 'https://www.simrishamn.se/',
    1265: 'https://www.sjobo.se/',
    1264: 'https://www.skurup.se/',
    1230: 'https://www.staffanstorp.se/',
    1214: 'https://www.svalov.se/',
    1263: 'https://www.svedala.se/',
    1270: 'https://tomelilla.se/',
    1287: 'https://www.trelleborg.se/',
    1233: 'https://vellinge.se/',
    1286: 'https://ystad.se/',
    1292: 'https://www.engelholm.se/',
    1277: 'https://astorp.se/',
    1257: 'https://www.orkelljunga.se/',
    1256: 'https://www.ostragoinge.se/',
  };
  assert.deepEqual(Object.fromEntries(municipalities.map(({ municipalityCode, websiteUrl }) => [municipalityCode, websiteUrl])), expectedWebsites);
  for (const municipality of municipalities) {
    assert.ok(municipality.startUrls.includes(expectedWebsites[municipality.municipalityCode]), `${municipality.name} must always seed its homepage`);
  }
});
