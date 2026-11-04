import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../app.js';
import { rateLimitOptionsFromEnv } from '../middleware/rateLimit.js';

const service = { forApp: async () => ({ municipalities: [] }) };

async function start(t, rateLimit) {
  const server = createApp(service, { logRequests: false, rateLimit }).listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

test('the municipalities endpoint answers 429 with Retry-After once the limit is used up', async (t) => {
  const base = await start(t, { max: 2, windowMs: 60_000 });
  const first = await fetch(`${base}/api/app/municipalities`);
  assert.equal(first.status, 200);
  assert.equal(first.headers.get('ratelimit-limit'), '2');
  assert.equal(first.headers.get('ratelimit-remaining'), '1');
  assert.equal((await fetch(`${base}/api/app/municipalities`)).status, 200);

  const limited = await fetch(`${base}/api/app/municipalities`);
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get('ratelimit-remaining'), '0');
  assert.ok(Number(limited.headers.get('retry-after')) > 0);
  assert.match((await limited.json()).error, /Too many requests/);
});

test('health checks are not rate limited', async (t) => {
  const base = await start(t, { max: 1, windowMs: 60_000 });
  for (let i = 0; i < 3; i++) assert.equal((await fetch(`${base}/health`)).status, 200);
});

test('the limit resets after the window', async (t) => {
  const base = await start(t, { max: 1, windowMs: 200 });
  assert.equal((await fetch(`${base}/api/app/municipalities`)).status, 200);
  assert.equal((await fetch(`${base}/api/app/municipalities`)).status, 429);
  await new Promise((resolve) => setTimeout(resolve, 250));
  assert.equal((await fetch(`${base}/api/app/municipalities`)).status, 200);
});

test('rate limit options come from the environment and ignore invalid values', () => {
  assert.deepEqual(rateLimitOptionsFromEnv({ RATE_LIMIT_MAX: '100', RATE_LIMIT_WINDOW_MS: '30000' }), { max: 100, windowMs: 30_000 });
  assert.deepEqual(rateLimitOptionsFromEnv({ RATE_LIMIT_MAX: 'abc', RATE_LIMIT_WINDOW_MS: '-5' }), {});
  assert.deepEqual(rateLimitOptionsFromEnv({}), {});
});
