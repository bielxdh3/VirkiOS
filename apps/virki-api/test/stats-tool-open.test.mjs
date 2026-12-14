import assert from 'node:assert/strict';
import test from 'node:test';

import { createApiServer } from '../src/server.mjs';

async function withServer(options, run) {
  const server = createApiServer(options);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }
}

function postOpen(baseUrl, body, headers = {}) {
  return fetch(`${baseUrl}/api/v1/stats/tool-open`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body,
  });
}

test('records a registered tool open for the current UTC day and returns no content', async () => {
  const recorded = [];
  await withServer({
    now: () => Date.UTC(2026, 11, 15, 0, 0, 1),
    statsStore: { recordToolOpen: async (...values) => recorded.push(values) },
  }, async (baseUrl) => {
    const response = await postOpen(baseUrl, JSON.stringify({ toolId: '/acceleration-converter' }));
    assert.equal(response.status, 204);
    assert.equal(await response.text(), '');
  });
  assert.deepEqual(recorded, [['/acceleration-converter', '2026-12-15']]);
});

test('rejects missing and unregistered tool IDs without recording them', async () => {
  const recorded = [];
  await withServer({ statsStore: { recordToolOpen: async (...values) => recorded.push(values) } }, async (baseUrl) => {
    const missing = await postOpen(baseUrl, '{}');
    assert.equal(missing.status, 400);
    assert.equal((await missing.json()).error.code, 'INVALID_INPUT');

    const unknown = await postOpen(baseUrl, JSON.stringify({ toolId: '/not-a-registered-tool' }));
    assert.equal(unknown.status, 400);
    assert.equal((await unknown.json()).error.code, 'INVALID_INPUT');
  });
  assert.deepEqual(recorded, []);
});

test('DNT and Sec-GPC opt-outs return 204 without parsing or recording the body', async () => {
  const recorded = [];
  await withServer({ statsStore: { recordToolOpen: async (...values) => recorded.push(values) } }, async (baseUrl) => {
    for (const header of [{ dnt: '1' }, { 'sec-gpc': '1' }]) {
      const response = await postOpen(baseUrl, '{', header);
      assert.equal(response.status, 204);
      assert.equal(await response.text(), '');
    }
  });
  assert.deepEqual(recorded, []);
});

test('keeps the existing per-client POST rate limit for tool opens', async () => {
  const recorded = [];
  const logEntries = [];
  await withServer({
    rateLimitMax: 1,
    logger: (entry) => logEntries.push(entry),
    statsStore: { recordToolOpen: async (...values) => recorded.push(values) },
  }, async (baseUrl) => {
    const payload = JSON.stringify({ toolId: '/acceleration-converter' });
    const first = await postOpen(baseUrl, payload);
    assert.equal(first.status, 204);
    const limited = await postOpen(baseUrl, payload);
    assert.equal(limited.status, 429);
    assert.equal((await limited.json()).error.code, 'RATE_LIMITED');
  });
  assert.equal(recorded.length, 1);
  assert.deepEqual(logEntries, [], 'stats requests must not leave identifying request or rate-limit logs');
});

test('applies the per-client POST rate limit to opt-out requests without recording or logging them', async () => {
  const recorded = [];
  const logEntries = [];
  await withServer({
    rateLimitMax: 1,
    logger: (entry) => logEntries.push(entry),
    statsStore: { recordToolOpen: async (...values) => recorded.push(values) },
  }, async (baseUrl) => {
    const first = await postOpen(baseUrl, '{', { dnt: '1' });
    assert.equal(first.status, 204);

    const limited = await postOpen(baseUrl, '{', { 'sec-gpc': '1' });
    assert.equal(limited.status, 429);
    assert.equal((await limited.json()).error.code, 'RATE_LIMITED');
  });
  assert.deepEqual(recorded, []);
  assert.deepEqual(logEntries, [], 'stats opt-out requests must not leave client-identifying logs');
});

test('returns 204 silently when the stats database write fails', async () => {
  const logEntries = [];
  await withServer({
    logger: (entry) => logEntries.push(entry),
    statsStore: { recordToolOpen: async () => { throw new Error('database password must not be logged'); } },
  }, async (baseUrl) => {
    const response = await postOpen(baseUrl, JSON.stringify({ toolId: '/acceleration-converter' }));
    assert.equal(response.status, 204);
    assert.equal(await response.text(), '');
  });
  assert.deepEqual(logEntries, []);
});
