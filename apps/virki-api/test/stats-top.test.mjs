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

test('GET top tools defaults to eight and returns the store results in the API shape', async () => {
  const requestedLimits = [];
  const tools = [{ toolId: '/acceleration-converter', count: 41 }];
  await withServer({
    statsStore: { getTopTools: async (limit) => { requestedLimits.push(limit); return tools; } },
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/stats/top`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { tools });
  });
  assert.deepEqual(requestedLimits, [8]);
});

test('GET top tools passes explicit limits up to twenty to the store', async () => {
  const requestedLimits = [];
  const tools = [
    { toolId: '/acceleration-converter', count: 41 },
    { toolId: '/json-prettify', count: 24 },
  ];
  await withServer({
    statsStore: { getTopTools: async (limit) => { requestedLimits.push(limit); return tools.slice(0, limit); } },
  }, async (baseUrl) => {
    const two = await fetch(`${baseUrl}/api/v1/stats/top?limit=2`);
    assert.equal(two.status, 200);
    assert.deepEqual(await two.json(), { tools });

    const twenty = await fetch(`${baseUrl}/api/v1/stats/top?limit=20`);
    assert.equal(twenty.status, 200);
    assert.deepEqual(await twenty.json(), { tools });
  });
  assert.deepEqual(requestedLimits, [2, 20]);
});

test('GET top tools rejects invalid, duplicate, and extra query parameters without querying the store', async () => {
  let storeCalls = 0;
  const invalidQueries = [
    'limit=0',
    'limit=21',
    'limit=1.5',
    'limit=not-a-number',
    'limit=1&limit=2',
    'limit=2&extra=1',
  ];
  await withServer({ statsStore: { getTopTools: async () => { storeCalls += 1; return []; } } }, async (baseUrl) => {
    for (const query of invalidQueries) {
      const response = await fetch(`${baseUrl}/api/v1/stats/top?${query}`);
      assert.equal(response.status, 400, query);
      const error = (await response.json()).error;
      assert.equal(error.code, 'INVALID_INPUT', query);
      assert.match(error.message, /limit/i, query);
    }
  });
  assert.equal(storeCalls, 0);
});

test('GET top tools returns a generic 503 when stats storage is unavailable', async () => {
  const logEntries = [];
  await withServer({
    logger: (entry) => logEntries.push(entry),
    statsStore: { getTopTools: async () => { throw new Error('postgres password must not be exposed'); } },
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/stats/top`);
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
      error: { code: 'STATS_UNAVAILABLE', message: 'Tool statistics are temporarily unavailable.' },
    });
  });
  assert.deepEqual(logEntries, []);
});
