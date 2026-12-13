import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import test from 'node:test';

const serverModule = await import('../src/server.mjs').catch(() => ({}));

async function withServer(options, run) {
  const createApiServer = serverModule.createApiServer;
  assert.equal(typeof createApiServer, 'function', 'API server is not implemented yet');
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

test('serves a no-store health response and blocks private targets with a structured error', async () => {
  await withServer({}, async (baseUrl) => {
    const health = await fetch(`${baseUrl}/api/health`);
    assert.equal(health.status, 200);
    assert.match(health.headers.get('cache-control') ?? '', /no-store/);
    assert.deepEqual(await health.json(), { status: 'ok' });

    const blocked = await fetch(`${baseUrl}/api/v1/ping`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ target: '127.0.0.1', count: 1, timeout: 1 }),
    });
    assert.equal(blocked.status, 403);
    assert.equal((await blocked.json()).error.code, 'SSRF_BLOCKED');
  });
});

test('rate limits tool requests by caller', async () => {
  await withServer({ rateLimitMax: 1, rateLimitWindowMs: 60_000 }, async (baseUrl) => {
    const first = await fetch(`${baseUrl}/api/v1/ping`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ target: '127.0.0.1', count: 1, timeout: 1 }),
    });
    assert.equal(first.status, 403);

    const limited = await fetch(`${baseUrl}/api/v1/ping`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ target: '127.0.0.1', count: 1, timeout: 1 }),
    });
    assert.equal(limited.status, 429);
    assert.equal((await limited.json()).error.code, 'RATE_LIMITED');
  });
});

test('rejects malformed JSON with a structured error', async () => {
  await withServer({}, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/ping`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{',
    });
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error.code, 'INVALID_JSON');
  });
});

test('bounds DNS lookups and returns a structured timeout', async () => {
  await withServer({
    requestTimeoutMs: 1_000,
    lookup: () => new Promise(() => {}),
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/ports/check`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ host: 'example.com', port: 443 }),
    });
    assert.equal(response.status, 504);
    assert.equal((await response.json()).error.code, 'TIMEOUT');
  });
});

test('aborts a pending next file request when the client cancels a ZIP download', async () => {
  let notifySecondRequest;
  const secondRequestStarted = new Promise((resolve) => { notifySecondRequest = resolve; });
  let notifyAbort;
  const abortObserved = new Promise((resolve) => { notifyAbort = resolve; });
  let secondSignal;
  const request = async (url, options) => {
    if (url.pathname === '/first.txt') {
      return { statusCode: 200, headers: {}, body: Readable.from(['first']), durationMs: 1 };
    }

    secondSignal = options.signal;
    notifySecondRequest();
    return new Promise((resolve, reject) => {
      secondSignal?.addEventListener('abort', () => {
        notifyAbort();
        reject(new Error('upstream request aborted'));
      }, { once: true });
    });
  };

  await withServer({ lookup: async () => [{ address: '93.184.216.34', family: 4 }], request }, async (baseUrl) => {
    const clientAbort = new AbortController();
    const response = await fetch(`${baseUrl}/api/v1/downloads`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ urls: ['https://public.example/first.txt', 'https://public.example/second.txt'] }),
      signal: clientAbort.signal,
    });
    assert.equal(response.status, 200);
    await secondRequestStarted;

    const reader = response.body.getReader();
    await reader.read();
    clientAbort.abort();

    const didAbort = await Promise.race([
      abortObserved.then(() => true),
      new Promise((resolve) => setTimeout(() => resolve(false), 100)),
    ]);
    assert.equal(didAbort, true);
    assert.equal(secondSignal.aborted, true);
  });
});

test('destroys the active upstream body when the client cancels a single-file download', async () => {
  let emitted = false;
  const body = new Readable({
    read() {
      if (!emitted) {
        emitted = true;
        this.push('first');
      }
    },
  });
  let signal;
  const request = async (_url, options) => {
    signal = options.signal;
    return { statusCode: 200, headers: {}, body, durationMs: 1 };
  };

  await withServer({ lookup: async () => [{ address: '93.184.216.34', family: 4 }], request }, async (baseUrl) => {
    const clientAbort = new AbortController();
    const response = await fetch(`${baseUrl}/api/v1/downloads`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ urls: ['https://public.example/file.bin'] }),
      signal: clientAbort.signal,
    });
    assert.equal(response.status, 200);
    await response.body.getReader().read();
    clientAbort.abort();
    await new Promise((resolve) => setTimeout(resolve, 20));

    assert.equal(signal?.aborted, true);
    assert.equal(body.destroyed, true);
  });
});
