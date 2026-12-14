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

test('bounds concurrent network requests and releases capacity after completion', async () => {
  let notifyFirstRequest;
  const firstRequestStarted = new Promise((resolve) => { notifyFirstRequest = resolve; });
  let releaseFirstRequest;
  const firstRequestGate = new Promise((resolve) => { releaseFirstRequest = resolve; });
  const logEntries = [];
  let upstreamRequests = 0;
  const request = async () => {
    upstreamRequests += 1;
    if (upstreamRequests === 1) {
      notifyFirstRequest();
      await firstRequestGate;
    }
    return { statusCode: 200, headers: {}, body: Readable.from([]), durationMs: 1 };
  };

  await withServer({
    maxConcurrentRequests: 1,
    lookup: async () => [{ address: '93.184.216.34', family: 4 }],
    request,
    logger: (entry) => logEntries.push(entry),
  }, async (baseUrl) => {
    const options = {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ domain: 'public.example' }),
    };
    let first;
    try {
      first = fetch(`${baseUrl}/api/v1/https/redirect`, options);
      await firstRequestStarted;
      const limited = await fetch(`${baseUrl}/api/v1/https/redirect`, options);
      assert.equal(limited.status, 503);
      assert.equal((await limited.json()).error.code, 'CONCURRENCY_LIMITED');
    } finally {
      releaseFirstRequest();
    }

    assert.equal((await first).status, 200);
    const afterRelease = await fetch(`${baseUrl}/api/v1/https/redirect`, options);
    assert.equal(afterRelease.status, 200);
    await afterRelease.json();
  });

  assert.equal(upstreamRequests, 2, 'the saturated request must not reach the destination');
  assert.ok(logEntries.some((entry) => entry.event === 'concurrency_limited' && entry.level === 'warn'));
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

const publicLookup = async () => [{ address: '93.184.216.34', family: 4 }];

function postJson(baseUrl, path, body, headers = {}) {
  return fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

const blockedPing = { target: '10.1.2.3', count: 1, timeout: 1 };

test('ignores X-Real-IP unless a trusted proxy is configured', async () => {
  await withServer({ rateLimitMax: 1, rateLimitWindowMs: 60_000 }, async (baseUrl) => {
    const first = await postJson(baseUrl, '/api/v1/ping', blockedPing, { 'x-real-ip': '198.51.100.1' });
    assert.equal(first.status, 403);
    const second = await postJson(baseUrl, '/api/v1/ping', blockedPing, { 'x-real-ip': '198.51.100.2' });
    assert.equal(second.status, 429, 'a spoofed header must not give the caller a fresh rate-limit bucket');
  });
});

test('uses X-Real-IP as the caller when a trusted proxy is configured', async () => {
  await withServer({ rateLimitMax: 1, rateLimitWindowMs: 60_000, trustedProxy: true }, async (baseUrl) => {
    const first = await postJson(baseUrl, '/api/v1/ping', blockedPing, { 'x-real-ip': '198.51.100.1' });
    const other = await postJson(baseUrl, '/api/v1/ping', blockedPing, { 'x-real-ip': '198.51.100.2' });
    const again = await postJson(baseUrl, '/api/v1/ping', blockedPing, { 'x-real-ip': '198.51.100.1' });
    assert.deepEqual([first.status, other.status, again.status], [403, 403, 429]);
  });
});

test('falls back to the socket address when the trusted header is not an IP address', async () => {
  await withServer({ rateLimitMax: 1, rateLimitWindowMs: 60_000, trustedProxy: true }, async (baseUrl) => {
    const first = await postJson(baseUrl, '/api/v1/ping', blockedPing, { 'x-real-ip': 'not-an-ip' });
    const second = await postJson(baseUrl, '/api/v1/ping', blockedPing, { 'x-real-ip': 'also-not-an-ip' });
    assert.deepEqual([first.status, second.status], [403, 429]);
  });
});

test('reads TRUSTED_PROXY as an explicit on switch only', () => {
  const { parseTrustedProxy } = serverModule;
  assert.equal(typeof parseTrustedProxy, 'function');
  for (const on of ['1', 'true', 'TRUE', 'yes']) assert.equal(parseTrustedProxy(on), true, on);
  for (const off of [undefined, '', '0', 'false', 'no', 'maybe']) assert.equal(parseTrustedProxy(off), false, String(off));
});

test('logs one structured access entry per tool request without the request body', async () => {
  const entries = [];
  await withServer({ logger: (entry) => entries.push(entry) }, async (baseUrl) => {
    await fetch(`${baseUrl}/api/health`);
    const response = await postJson(baseUrl, '/api/v1/ping', blockedPing);
    assert.equal(response.status, 403);
  });
  const access = entries.filter((entry) => entry.event === 'access');
  assert.equal(access.length, 1, 'health checks are not logged');
  assert.equal(access[0].method, 'POST');
  assert.equal(access[0].path, '/api/v1/ping');
  assert.equal(access[0].status, 403);
  assert.equal(access[0].level, 'info');
  assert.equal(typeof access[0].duration_ms, 'number');
  assert.equal(typeof access[0].client, 'string');
  assert.doesNotMatch(JSON.stringify(entries), /10\.1\.2\.3/, 'request bodies must not be logged');
});

test('logs blocked destinations and rate limiting as warnings', async () => {
  const entries = [];
  await withServer({ rateLimitMax: 1, rateLimitWindowMs: 60_000, logger: (entry) => entries.push(entry) }, async (baseUrl) => {
    await postJson(baseUrl, '/api/v1/ping', blockedPing);
    await postJson(baseUrl, '/api/v1/ping', blockedPing);
  });
  const blocked = entries.find((entry) => entry.event === 'blocked');
  assert.deepEqual([blocked?.level, blocked?.code, blocked?.path], ['warn', 'SSRF_BLOCKED', '/api/v1/ping']);
  const limited = entries.find((entry) => entry.event === 'rate_limited');
  assert.deepEqual([limited?.level, limited?.path], ['warn', '/api/v1/ping']);
  assert.equal(typeof limited?.client, 'string');
  assert.equal(entries.filter((entry) => entry.event === 'access').at(-1).status, 429);
});

test('logs server-side failures as errors without the underlying message', async () => {
  const entries = [];
  await withServer({
    lookup: publicLookup,
    request: async () => { throw new TypeError('secret-internal-detail'); },
    logger: (entry) => entries.push(entry),
  }, async (baseUrl) => {
    const response = await postJson(baseUrl, '/api/v1/redirects', { url: 'https://public.example/' });
    assert.ok(response.status >= 500);
  });
  const failure = entries.find((entry) => entry.event === 'error');
  assert.equal(failure?.level, 'error');
  assert.ok(failure?.status >= 500);
  assert.equal(typeof failure?.code, 'string');
  assert.doesNotMatch(JSON.stringify(entries), /secret-internal-detail|public\.example/);
});

test('writes JSON lines to stdout by default', async () => {
  const { createJsonLogger } = serverModule;
  assert.equal(typeof createJsonLogger, 'function');
  const lines = [];
  const log = createJsonLogger((line) => lines.push(line), () => 1_700_000_000_000);
  log({ level: 'info', event: 'access', status: 200 });
  assert.deepEqual(JSON.parse(lines[0]), { ts: '2023-11-14T22:13:20.000Z', level: 'info', event: 'access', status: 200 });
});
