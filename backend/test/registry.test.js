import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { municipalities, registrySource, validateSkaneRegistry } from '../crawler/municipalities.js';

test('all 33 Skåne municipalities have unique codes, IDs and official websites', async () => {
  const { scores } = JSON.parse(await readFile(new URL('../../app/src/main/assets/municipality_scores.json', import.meta.url), 'utf8'));
  assert.equal(municipalities.length, 33);
  assert.equal(new Set(municipalities.map(({ id }) => id)).size, 33);
  assert.equal(new Set(municipalities.map(({ municipalityCode }) => municipalityCode)).size, 33);
  assert.deepEqual(municipalities.map(({ municipalityCode, name }) => [municipalityCode, name]).sort(), scores.map(({ municipalityCode, municipalityName }) => [municipalityCode, municipalityName]).sort());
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
