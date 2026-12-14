import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createServer } from 'node:http';
import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import tls from 'node:tls';
import { ServiceError } from '../src/errors.mjs';

const network = await import('../src/network.mjs').catch(() => ({}));

test('aborts an external request that has not received response headers', async (t) => {
  const server = createServer(() => {});
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  let notifyRequest;
  const requestReceived = new Promise((resolve) => { notifyRequest = resolve; });
  server.once('request', notifyRequest);
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });

  const controller = new AbortController();
  const request = network.requestExternal(`http://public.example:${address.port}/`, {
    addresses: [{ address: '127.0.0.1', family: 4 }],
    signal: controller.signal,
    timeoutMs: 5_000,
  }).then(() => true, () => true);
  await requestReceived;
  controller.abort();

  const settledPromptly = await Promise.race([
    request,
    new Promise((resolve) => setTimeout(() => resolve(false), 100)),
  ]);
  assert.equal(settledPromptly, true);
});

test('destroys an external response body when its request signal is aborted', async (t) => {
  const server = createServer((_request, response) => {
    response.writeHead(200);
    response.write('first');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });

  const controller = new AbortController();
  const result = await network.requestExternal(`http://public.example:${address.port}/`, {
    addresses: [{ address: '127.0.0.1', family: 4 }],
    signal: controller.signal,
    timeoutMs: 5_000,
  });
  controller.abort();

  const closedPromptly = await Promise.race([
    new Promise((resolve) => {
      if (result.body.destroyed) resolve(true);
      else result.body.once('close', () => resolve(true));
    }),
    new Promise((resolve) => setTimeout(() => resolve(false), 100)),
  ]);
  assert.equal(closedPromptly, true);
  assert.equal(result.body.destroyed, true);
});

test('reports self-signed certificate details while keeping TLS verification enabled', async (t) => {
  const certificate = {
    subject: { CN: 'public.example' },
    issuer: { CN: 'public.example' },
    valid_from: 'Dec 11 00:00:00 2025 GMT',
    valid_to: 'Dec 11 00:00:00 2030 GMT',
    subjectaltname: 'DNS:public.example',
  };
  const verificationError = Object.assign(new Error('self-signed certificate'), {
    code: 'DEPTH_ZERO_SELF_SIGNED_CERT',
  });
  const socket = new EventEmitter();
  socket.getPeerCertificate = () => certificate;
  socket.end = () => {};
  socket.destroy = () => {};
  const connect = t.mock.method(tls, 'connect', (options) => {
    queueMicrotask(() => {
      if (options.rejectUnauthorized) {
        socket.emit('error', verificationError);
      } else {
        socket.emit('secureConnect');
      }
    });
    return socket;
  });

  const result = await network.checkCertificate('public.example', 443, {
    lookup: async () => [{ address: '93.184.216.34', family: 4 }],
  });

  assert.equal(connect.mock.calls[0].arguments[0].rejectUnauthorized, true);
  assert.equal(result.ok, false);
  assert.equal(result.hostname, 'public.example');
  assert.deepEqual(result.subject, { CN: 'public.example' });
  assert.deepEqual(result.issuer, { CN: 'public.example' });
  assert.deepEqual(result.san, ['DNS:public.example']);
  assert.match(result.error, /TLS verification failed: DEPTH_ZERO_SELF_SIGNED_CERT/);
});

test('destroys a successful TLS socket and bounds the wait for it to close', async (t) => {
  const certificate = {
    subject: { CN: 'public.example' },
    issuer: { CN: 'test-ca' },
    valid_from: 'Dec 11 00:00:00 2025 GMT',
    valid_to: 'Dec 11 00:00:00 2030 GMT',
    subjectaltname: 'DNS:public.example',
  };
  const socket = new EventEmitter();
  let destroyCalls = 0;
  socket.getPeerCertificate = () => certificate;
  socket.end = () => {};
  socket.destroy = () => { destroyCalls += 1; };
  const connect = t.mock.method(tls, 'connect', (options) => {
    queueMicrotask(() => {
      assert.equal(options.rejectUnauthorized, true);
      socket.emit('secureConnect');
    });
    return socket;
  });

  const result = await network.checkCertificate('public.example', 443, {
    lookup: async () => [{ address: '93.184.216.34', family: 4 }],
    timeoutMs: 100,
    attemptTimeoutMs: 100,
  });
  await new Promise((resolve) => setTimeout(resolve, 125));

  assert.equal(connect.mock.calls.length, 1);
  assert.equal(result.ok, true);
  assert.equal(destroyCalls, 2);
});

test('retrieves certificate details after strict Node TLS validation stops the handshake', async (t) => {
  const certificate = {
    subject: { CN: 'public.example' },
    issuer: { CN: 'test-ca' },
    valid_from: 'Dec 11 00:00:00 2025 GMT',
    valid_to: 'Dec 11 00:00:00 2030 GMT',
    subjectaltname: 'DNS:public.example',
  };
  const verificationError = Object.assign(new Error('self-signed certificate'), {
    code: 'DEPTH_ZERO_SELF_SIGNED_CERT',
  });
  const socket = new EventEmitter();
  socket.getPeerCertificate = () => ({});
  socket.end = () => {};
  socket.destroy = () => {};
  const connect = t.mock.method(tls, 'connect', (options) => {
    queueMicrotask(() => {
      assert.equal(options.rejectUnauthorized, true);
      socket.emit('error', verificationError);
    });
    return socket;
  });
  let inspected;

  const result = await network.checkCertificate('public.example', 443, {
    lookup: async () => [{ address: '93.184.216.34', family: 4 }],
    now: () => 0,
    inspectCertificate: async (options) => {
      inspected = options;
      return certificate;
    },
  });

  assert.equal(connect.mock.calls[0].arguments[0].rejectUnauthorized, true);
  // One OpenSSL attempt gets a slice of the 8 s budget, so a dropped handshake leaves time to retry.
  assert.deepEqual(inspected, {
    address: '93.184.216.34',
    family: 4,
    hostname: 'public.example',
    port: 443,
    timeoutMs: 3_200,
  });
  assert.equal(result.ok, false);
  assert.deepEqual(result.subject, { CN: 'public.example' });
  assert.deepEqual(result.issuer, { CN: 'test-ca' });
  assert.match(result.error, /TLS verification failed: DEPTH_ZERO_SELF_SIGNED_CERT/);
});

test('returns certificate details without waiting for OpenSSL to close its connection', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'virki-openssl-'));
  const certificatePath = join(directory, 'certificate.pem');
  const opensslPath = join(directory, 'openssl');
  const argsPath = join(directory, 'args.txt');
  const previousPath = process.env.PATH;
  const previousCertificatePath = process.env.VIRKI_TEST_CERTIFICATE;
  const previousArgsPath = process.env.VIRKI_TEST_ARGS;

  t.after(async () => {
    if (previousPath === undefined) delete process.env.PATH;
    else process.env.PATH = previousPath;
    if (previousCertificatePath === undefined) delete process.env.VIRKI_TEST_CERTIFICATE;
    else process.env.VIRKI_TEST_CERTIFICATE = previousCertificatePath;
    if (previousArgsPath === undefined) delete process.env.VIRKI_TEST_ARGS;
    else process.env.VIRKI_TEST_ARGS = previousArgsPath;
    await rm(directory, { recursive: true, force: true });
  });

  await writeFile(certificatePath, tls.rootCertificates[0]);
  await writeFile(
    opensslPath,
    '#!/bin/sh\nprintf \'%s\\n\' "$@" > "$VIRKI_TEST_ARGS"\nfor argument in "$@"; do\n  if [ "$argument" = "-verify_return_error" ] || [ "$argument" = "-ign_eof" ]; then exit 1; fi\ndone\ncat >/dev/null\ncat "$VIRKI_TEST_CERTIFICATE"\nexec sleep 30\n',
    { mode: 0o755 },
  );
  await chmod(opensslPath, 0o755);
  process.env.PATH = `${directory}${delimiter}${previousPath ?? ''}`;
  process.env.VIRKI_TEST_CERTIFICATE = certificatePath;
  process.env.VIRKI_TEST_ARGS = argsPath;

  const verificationError = Object.assign(new Error('self-signed certificate'), {
    code: 'DEPTH_ZERO_SELF_SIGNED_CERT',
  });
  const socket = new EventEmitter();
  socket.getPeerCertificate = () => ({});
  socket.end = () => {};
  socket.destroy = () => {};
  const connect = t.mock.method(tls, 'connect', (options) => {
    queueMicrotask(() => {
      assert.equal(options.rejectUnauthorized, true);
      socket.emit('error', verificationError);
    });
    return socket;
  });

  const result = await network.checkCertificate('public.example', 443, {
    lookup: async () => [{ address: '93.184.216.34', family: 4 }],
    timeoutMs: 1_500,
  });
  const args = await readFile(argsPath, 'utf8');
  assert.doesNotMatch(args, /-verify_return_error|-ign_eof/);
  assert.equal(connect.mock.calls[0].arguments[0].rejectUnauthorized, true);
  assert.equal(result.ok, false);
  assert.match(result.error, /TLS verification failed: DEPTH_ZERO_SELF_SIGNED_CERT/);
  assert.ok(result.subject);
  assert.ok(result.issuer);
  assert.ok(Array.isArray(result.san));
});

test('keeps the original TLS verification error when certificate details cannot be collected', async (t) => {
  const verificationError = Object.assign(new Error('certificate has expired'), { code: 'CERT_HAS_EXPIRED' });
  const socket = new EventEmitter();
  socket.getPeerCertificate = () => ({});
  socket.end = () => {};
  socket.destroy = () => {};
  const connect = t.mock.method(tls, 'connect', (options) => {
    queueMicrotask(() => {
      assert.equal(options.rejectUnauthorized, true);
      socket.emit('error', verificationError);
    });
    return socket;
  });

  const result = await network.checkCertificate('public.example', 443, {
    lookup: async () => [{ address: '93.184.216.34', family: 4 }],
    inspectCertificate: async () => {
      throw new Error('OpenSSL could not collect the certificate');
    },
  });

  assert.equal(connect.mock.calls[0].arguments[0].rejectUnauthorized, true);
  assert.equal(result.ok, false);
  assert.equal(result.error, 'TLS verification failed: CERT_HAS_EXPIRED');
  assert.equal(result.subject, null);
  assert.equal(result.issuer, null);
  assert.deepEqual(result.san, []);
});

// Mock TLS sockets for the retry tests. Each entry scripts one tls.connect call.
function scriptedTlsConnect(t, script) {
  const calls = [];
  const connect = t.mock.method(tls, 'connect', (options) => {
    calls.push(options);
    const step = script[Math.min(calls.length - 1, script.length - 1)];
    const socket = new EventEmitter();
    socket.getPeerCertificate = () => step.certificate ?? {};
    socket.end = () => {};
    socket.destroy = () => {};
    if (step.event) queueMicrotask(() => socket.emit(step.event, step.error));
    return socket;
  });
  return { connect, calls };
}

const transient = (code) => Object.assign(new Error(`transient ${code}`), { code });
const badsslCertificate = {
  subject: { CN: '*.badssl.com' },
  issuer: { CN: '*.badssl.com' },
  valid_from: 'Dec 11 00:00:00 2025 GMT',
  valid_to: 'Dec 11 00:00:00 2030 GMT',
  subjectaltname: 'DNS:*.badssl.com, DNS:badssl.com',
};

test('retries the TLS handshake after a transient connection reset and keeps the certificate details', async (t) => {
  const verificationError = Object.assign(new Error('self-signed certificate'), { code: 'DEPTH_ZERO_SELF_SIGNED_CERT' });
  const { calls } = scriptedTlsConnect(t, [
    { event: 'error', error: transient('ECONNRESET') },
    { event: 'error', error: verificationError, certificate: badsslCertificate },
  ]);

  const result = await network.checkCertificate('self-signed.badssl.com', 443, {
    lookup: async () => [{ address: '104.154.89.105', family: 4 }],
    inspectCertificate: async () => assert.fail('the second handshake already carried the certificate'),
  });

  assert.equal(calls.length, 2);
  assert.ok(calls.every((options) => options.rejectUnauthorized === true));
  assert.equal(result.ok, false);
  assert.equal(result.error, 'TLS verification failed: DEPTH_ZERO_SELF_SIGNED_CERT');
  assert.deepEqual(result.subject, { CN: '*.badssl.com' });
  assert.deepEqual(result.san, ['DNS:*.badssl.com', 'DNS:badssl.com']);
});

test('retries a stalled TLS handshake instead of timing out the whole check', async (t) => {
  const { calls } = scriptedTlsConnect(t, [
    {}, // never answers
    { event: 'secureConnect', certificate: badsslCertificate },
  ]);
  const started = Date.now();

  const result = await network.checkCertificate('public.example', 443, {
    lookup: async () => [{ address: '93.184.216.34', family: 4 }],
    timeoutMs: 2_000,
    attemptTimeoutMs: 100,
  });

  assert.equal(calls.length, 2);
  assert.ok(calls.every((options) => options.rejectUnauthorized === true));
  assert.equal(result.ok, true);
  assert.deepEqual(result.subject, { CN: '*.badssl.com' });
  assert.ok(Date.now() - started < 1_000, 'the stalled attempt is abandoned after its own slice');
});

test('retries the OpenSSL certificate fallback after a transient failure', async (t) => {
  const verificationError = Object.assign(new Error('certificate has expired'), { code: 'CERT_HAS_EXPIRED' });
  const { calls } = scriptedTlsConnect(t, [{ event: 'error', error: verificationError }]);
  let inspections = 0;

  const result = await network.checkCertificate('expired.badssl.com', 443, {
    lookup: async () => [{ address: '104.154.89.105', family: 4 }],
    inspectCertificate: async () => {
      inspections += 1;
      if (inspections === 1) throw new ServiceError('UPSTREAM_ERROR', 'unexpected eof while reading', 502);
      return badsslCertificate;
    },
  });

  assert.equal(calls.length, 1, 'a verification error is a real answer, not a transient failure');
  assert.equal(inspections, 2);
  assert.equal(result.ok, false);
  assert.equal(result.error, 'TLS verification failed: CERT_HAS_EXPIRED');
  assert.deepEqual(result.subject, { CN: '*.badssl.com' });
});

test('keeps every certificate retry inside the overall timeout', async (t) => {
  const { calls } = scriptedTlsConnect(t, [{}]); // every attempt stalls
  const started = Date.now();

  await assert.rejects(
    network.checkCertificate('public.example', 443, {
      lookup: async () => [{ address: '93.184.216.34', family: 4 }],
      timeoutMs: 600,
      attemptTimeoutMs: 200,
    }),
    (error) => error.code === 'TIMEOUT',
  );

  const elapsed = Date.now() - started;
  assert.ok(calls.length >= 2 && calls.length <= 3, `bounded attempts, got ${calls.length}`);
  assert.ok(elapsed < 900, `stays near the 600 ms budget, took ${elapsed} ms`);
});

test('does not retry a handshake refused for a non-transient reason', async (t) => {
  const { calls } = scriptedTlsConnect(t, [{ event: 'error', error: transient('ECONNREFUSED') }]);

  await assert.rejects(
    network.checkCertificate('public.example', 443, { lookup: async () => [{ address: '93.184.216.34', family: 4 }] }),
    (error) => error.code === 'UPSTREAM_ERROR',
  );
  assert.equal(calls.length, 1);
});

test('rechecks DNS and refuses a redirect to a private address', async () => {
  assert.equal(typeof network.followRedirectChain, 'function', 'redirect checker is not implemented yet');
  const requests = [];
  const lookup = async (hostname) =>
    hostname === 'public.example'
      ? [{ address: '93.184.216.34', family: 4 }]
      : [{ address: '127.0.0.1', family: 4 }];
  const request = async (url, options) => {
    requests.push({ url: url.href, address: options.addresses[0].address });
    return {
      statusCode: 302,
      headers: { location: 'http://private.example/admin' },
      body: Readable.from([]),
      durationMs: 1,
    };
  };

  await assert.rejects(
    network.followRedirectChain('https://public.example/', {}, { lookup, request }),
    (error) => error.code === 'SSRF_BLOCKED',
  );
  assert.deepEqual(requests, [{ url: 'https://public.example/', address: '93.184.216.34' }]);
});

test('uses the address checked by DNS for the outbound request', async () => {
  assert.equal(typeof network.followRedirectChain, 'function', 'redirect checker is not implemented yet');
  let requestedAddress;
  const response = await network.followRedirectChain(
    'https://public.example/',
    {},
    {
      lookup: async () => [{ address: '93.184.216.34', family: 4 }],
      request: async (_url, options) => {
        requestedAddress = options.addresses[0].address;
        return {
          statusCode: 200,
          headers: { 'content-type': 'text/plain' },
          body: Readable.from(['ok']),
          durationMs: 1,
        };
      },
    },
  );

  assert.equal(requestedAddress, '93.184.216.34');
  assert.equal(response.final_url, 'https://public.example/');
  assert.equal(response.chain[0].status_code, 200);
});

test('follows the full Location value while limiting only its displayed copy', async () => {
  const longLocation = `https://next.example/?token=${'a'.repeat(600)}`;
  const requested = [];
  const response = await network.followRedirectChain(
    'https://start.example/',
    {},
    {
      lookup: async () => [{ address: '93.184.216.34', family: 4 }],
      request: async (url) => {
        requested.push(url.href);
        return {
          statusCode: requested.length === 1 ? 302 : 200,
          headers: requested.length === 1 ? { location: longLocation } : {},
          body: Readable.from([]),
          durationMs: 1,
        };
      },
    },
  );

  assert.deepEqual(requested, ['https://start.example/', longLocation]);
  assert.equal(response.final_url, longLocation);
  assert.equal(response.chain[0].location.length, 512);
  assert.equal(response.chain[0].headers.location.length, 512);
});

test('runs ping from PATH and parses the ICMP result', async () => {
  const invocations = [];
  const result = await network.pingTarget('1.1.1.1', 1, 2, {
    lookup: async () => [{ address: '1.1.1.1', family: 4 }],
    execFile: async (command, args, options) => {
      invocations.push({ command, args, options });
      return {
        stdout: '1 packets transmitted, 1 received, 0% packet loss\nrtt min/avg/max/mdev = 0.100/0.200/0.300/0.050 ms',
        stderr: '',
      };
    },
  });

  assert.deepEqual(invocations, [
    {
      command: 'ping',
      args: ['-n', '-q', '-c', '1', '-W', '2', '1.1.1.1'],
      options: { timeout: 4_000, maxBuffer: 16 * 1024 },
    },
  ]);
  assert.deepEqual(result, {
    ok: true,
    target: '1.1.1.1',
    ip: '1.1.1.1',
    reachable: true,
    avg_rtt_ms: 0.2,
    packet_loss: 0,
    error: null,
  });
});

test('checks HTTPS after the initial HTTP request times out and identifies the fallback', async () => {
  const lookups = [];
  const requests = [];
  const response = await network.followRedirectChain(
    'http://public.example/',
    { method: 'HEAD' },
    {
      lookup: async (hostname) => {
        lookups.push(hostname);
        return [{ address: '93.184.216.34', family: 4 }];
      },
      request: async (url, options) => {
        requests.push({ url: url.href, address: options.addresses[0].address });
        if (url.protocol === 'http:') {
          throw new ServiceError('TIMEOUT', 'The request timed out.', 504);
        }
        return {
          statusCode: 200,
          headers: { 'strict-transport-security': 'max-age=31536000' },
          body: Readable.from([]),
          durationMs: 3,
        };
      },
    },
  );

  assert.deepEqual(requests, [
    { url: 'http://public.example/', address: '93.184.216.34' },
    { url: 'https://public.example/', address: '93.184.216.34' },
  ]);
  assert.deepEqual(lookups, ['public.example', 'public.example']);
  assert.equal(response.input_url, 'http://public.example/');
  assert.equal(response.final_url, 'https://public.example/');
  assert.equal(response.hop_count, 1);
  assert.equal(response.chain[0].url, 'https://public.example/');
  assert.equal(response.chain[0].status_code, 200);
  assert.equal(response.chain[0].is_redirect, false);
  assert.equal(response.https_fallback, true);
});

test('rechecks the HTTPS destination before using the timeout fallback', async () => {
  let lookups = 0;
  let requests = 0;

  await assert.rejects(
    network.followRedirectChain(
      'http://public.example/',
      { method: 'HEAD' },
      {
        lookup: async () => {
          lookups += 1;
          return [{ address: lookups === 1 ? '93.184.216.34' : '127.0.0.1', family: 4 }];
        },
        request: async () => {
          requests += 1;
          throw new ServiceError('TIMEOUT', 'The request timed out.', 504);
        },
      },
    ),
    (error) => error.code === 'SSRF_BLOCKED',
  );

  assert.equal(lookups, 2);
  assert.equal(requests, 1);
});

test('does not apply the HTTPS fallback after a redirect response', async () => {
  const requested = [];

  await assert.rejects(
    network.followRedirectChain(
      'http://start.example/',
      { method: 'HEAD' },
      {
        lookup: async () => [{ address: '93.184.216.34', family: 4 }],
        request: async (url) => {
          requested.push(url.href);
          if (requested.length === 1) {
            return {
              statusCode: 302,
              headers: { location: 'http://next.example/' },
              body: Readable.from([]),
              durationMs: 1,
            };
          }
          throw new ServiceError('TIMEOUT', 'The request timed out.', 504);
        },
      },
    ),
    (error) => error.code === 'TIMEOUT',
  );

  assert.deepEqual(requested, ['http://start.example/', 'http://next.example/']);
});

test('keeps an HSTS header as diagnostics but does not count it from a final HTTP response', async () => {
  const rawHeader = 'max-age=31536000; includeSubDomains; preload';
  const result = await network.checkHsts('http://public.example/', {
    lookup: async () => [{ address: '93.184.216.34', family: 4 }],
    request: async () => ({
      statusCode: 200,
      headers: { 'strict-transport-security': rawHeader },
      body: Readable.from([]),
      durationMs: 1,
    }),
  });

  assert.deepEqual(result, {
    ok: true,
    url: 'http://public.example/',
    hsts_present: false,
    hsts_active: false,
    max_age: null,
    include_subdomains: false,
    preload: false,
    raw_header: rawHeader,
  });
});

test('parses an HSTS policy from a final HTTPS response', async () => {
  const rawHeader = 'max-age=31536000; includeSubDomains; preload';
  const result = await network.checkHsts('https://public.example/', {
    lookup: async () => [{ address: '93.184.216.34', family: 4 }],
    request: async () => ({
      statusCode: 200,
      headers: { 'strict-transport-security': rawHeader },
      body: Readable.from([]),
      durationMs: 1,
    }),
  });

  assert.deepEqual(result, {
    ok: true,
    url: 'https://public.example/',
    hsts_present: true,
    hsts_active: true,
    max_age: 31536000,
    include_subdomains: true,
    preload: true,
    raw_header: rawHeader,
  });
});

test('keeps a zero-age HSTS header diagnostic while reporting the policy inactive', async () => {
  const rawHeader = 'max-age=0';
  const result = await network.checkHsts('https://public.example/', {
    lookup: async () => [{ address: '93.184.216.34', family: 4 }],
    request: async () => ({
      statusCode: 200,
      headers: { 'strict-transport-security': rawHeader },
      body: Readable.from([]),
      durationMs: 1,
    }),
  });

  assert.deepEqual(result, {
    ok: true,
    url: 'https://public.example/',
    hsts_present: true,
    hsts_active: false,
    max_age: 0,
    include_subdomains: false,
    preload: false,
    raw_header: rawHeader,
  });
});

for (const { name, rawHeader, active, maxAge, includeSubdomains, preload } of [
  { name: 'a quoted positive max-age', rawHeader: 'max-age="31536000"', active: true, maxAge: 31536000, includeSubdomains: false, preload: false },
  { name: 'a quoted zero max-age as revoked', rawHeader: 'max-age="0"', active: false, maxAge: 0, includeSubdomains: false, preload: false },
  { name: 'case-insensitive names with spaces around = and ;', rawHeader: 'MAX-AGE = "600" ; IncludeSubDomains ; PRELOAD', active: true, maxAge: 600, includeSubdomains: true, preload: true },
  { name: 'an unquoted max-age after other directives', rawHeader: 'includeSubDomains; max-age=300', active: true, maxAge: 300, includeSubdomains: true, preload: false },
  { name: 'a header without max-age as present but invalid', rawHeader: 'includeSubDomains', active: false, maxAge: null, includeSubdomains: false, preload: false },
  { name: 'includeSubDomains with a value as an invalid policy', rawHeader: 'max-age=300; includeSubDomains=foo', active: false, maxAge: null, includeSubdomains: false, preload: false },
  { name: 'includeSubDomains with a quoted value as an invalid policy', rawHeader: 'max-age=300; includeSubDomains="x"; preload', active: false, maxAge: null, includeSubdomains: false, preload: false },
  { name: 'a duplicated max-age as an invalid policy', rawHeader: 'max-age=300; max-age=600', active: false, maxAge: null, includeSubdomains: false, preload: false },
  { name: 'a duplicated includeSubDomains as an invalid policy', rawHeader: 'max-age=300; includeSubDomains; includeSubDomains', active: false, maxAge: null, includeSubdomains: false, preload: false },
  { name: 'a malformed max-age as an invalid policy', rawHeader: 'max-age=abc; includeSubDomains', active: false, maxAge: null, includeSubdomains: false, preload: false },
  { name: 'an unknown extension directive while ignoring it', rawHeader: 'max-age=300; foo=bar; includeSubDomains', active: true, maxAge: 300, includeSubdomains: true, preload: false },
  { name: 'a quoted semicolon inside an extension value', rawHeader: 'max-age=31536000; foo="a;max-age=0"; includeSubDomains', active: true, maxAge: 31536000, includeSubdomains: true, preload: false },
  { name: 'max-age text inside a quoted extension value without revoking the policy', rawHeader: 'max-age=300; foo="max-age=0"', active: true, maxAge: 300, includeSubdomains: false, preload: false },
  { name: 'an escaped quote inside an extension value', rawHeader: 'max-age=300; foo="a\\"b;max-age=0"; preload', active: true, maxAge: 300, includeSubdomains: false, preload: true },
  { name: 'a comma inside a quoted extension value', rawHeader: 'max-age=300; foo="a, b"', active: true, maxAge: 300, includeSubdomains: false, preload: false },
  { name: 'an unterminated quote as an invalid policy', rawHeader: 'max-age=300; foo="abc', active: false, maxAge: null, includeSubdomains: false, preload: false },
  { name: 'a single field with a stray comma as an invalid policy', rawHeader: 'max-age=31536000, garbage=', active: false, maxAge: null, includeSubdomains: false, preload: false },
  { name: 'text after a closing quote as an invalid policy', rawHeader: 'max-age="300"x', active: false, maxAge: null, includeSubdomains: false, preload: false },
  { name: 'an empty max-age value as an invalid policy', rawHeader: 'max-age=', active: false, maxAge: null, includeSubdomains: false, preload: false },
  { name: 'an empty quoted max-age as an invalid policy', rawHeader: 'max-age=""; includeSubDomains', active: false, maxAge: null, includeSubdomains: false, preload: false },
  { name: 'a directive name that is not a token as an invalid policy', rawHeader: 'max-age=300; fo o', active: false, maxAge: null, includeSubdomains: false, preload: false },
  { name: 'empty directives and tab whitespace', rawHeader: 'max-age=300;;\tincludeSubDomains;', active: true, maxAge: 300, includeSubdomains: true, preload: false },
  { name: 'an enormous max-age capped at the largest safe integer', rawHeader: `max-age=${'9'.repeat(30)}`, active: true, maxAge: Number.MAX_SAFE_INTEGER, includeSubdomains: false, preload: false },
]) {
  test(`parses ${name} in an HSTS policy`, async () => {
    const result = await network.checkHsts('https://public.example/', {
      lookup: async () => [{ address: '93.184.216.34', family: 4 }],
      request: async () => ({
        statusCode: 200,
        headers: { 'strict-transport-security': rawHeader },
        body: Readable.from([]),
        durationMs: 1,
      }),
    });

    assert.equal(result.hsts_present, true);
    assert.equal(result.hsts_active, active);
    assert.equal(result.max_age, maxAge);
    assert.equal(result.include_subdomains, includeSubdomains);
    assert.equal(result.preload, preload);
    assert.equal(result.raw_header, rawHeader);
  });
}

test('uses only the first of several separate Strict-Transport-Security fields', async () => {
  const result = await network.checkHsts('https://public.example/', {
    lookup: async () => [{ address: '93.184.216.34', family: 4 }],
    request: async () => ({
      statusCode: 200,
      headers: { 'strict-transport-security': 'max-age=300; includeSubDomains, max-age=0' },
      rawHeaders: ['Content-Type', 'text/html', 'Strict-Transport-Security', 'max-age=300; includeSubDomains', 'strict-transport-security', 'max-age=0'],
      body: Readable.from([]),
      durationMs: 1,
    }),
  });

  assert.equal(result.hsts_active, true);
  assert.equal(result.max_age, 300);
  assert.equal(result.include_subdomains, true);
  assert.equal(result.raw_header, 'max-age=300; includeSubDomains, max-age=0');
});

test('treats one field that contains a comma outside quotes as invalid, not as two fields', async () => {
  const result = await network.checkHsts('https://public.example/', {
    lookup: async () => [{ address: '93.184.216.34', family: 4 }],
    request: async () => ({
      statusCode: 200,
      headers: { 'strict-transport-security': 'max-age=31536000, garbage=' },
      rawHeaders: ['Strict-Transport-Security', 'max-age=31536000, garbage='],
      body: Readable.from([]),
      durationMs: 1,
    }),
  });

  assert.equal(result.hsts_present, true);
  assert.equal(result.hsts_active, false);
  assert.equal(result.max_age, null);
});

test('keeps a comma inside a quoted value of a single field valid', async () => {
  const result = await network.checkHsts('https://public.example/', {
    lookup: async () => [{ address: '93.184.216.34', family: 4 }],
    request: async () => ({
      statusCode: 200,
      headers: { 'strict-transport-security': 'max-age=300; foo="a, b"' },
      rawHeaders: ['Strict-Transport-Security', 'max-age=300; foo="a, b"'],
      body: Readable.from([]),
      durationMs: 1,
    }),
  });

  assert.equal(result.hsts_active, true);
  assert.equal(result.max_age, 300);
});

test('does not report an HTTPS redirect as an HTTP-to-HTTPS redirect after timeout fallback', async () => {
  const response = await network.checkHttpRedirect('public.example', {
    lookup: async () => [{ address: '93.184.216.34', family: 4 }],
    request: async (url) => {
      if (url.protocol === 'http:') {
        throw new ServiceError('TIMEOUT', 'The request timed out.', 504);
      }
      return {
        statusCode: url.hostname === 'public.example' ? 302 : 200,
        headers: url.hostname === 'public.example' ? { location: 'https://final.example/' } : {},
        body: Readable.from([]),
        durationMs: 1,
      };
    },
  });

  assert.equal(response.redirected, false);
  assert.equal(response.https_fallback, true);
  assert.equal(response.final_url, 'https://final.example/');
});

test('does not count an HTTPS timeout fallback as a short URL expansion', async () => {
  const results = await network.expandShortUrls(['http://short.example/'], {
    lookup: async () => [{ address: '93.184.216.34', family: 4 }],
    request: async (url) => {
      if (url.protocol === 'http:') {
        throw new ServiceError('TIMEOUT', 'The request timed out.', 504);
      }
      return { statusCode: 200, headers: {}, body: Readable.from([]), durationMs: 1 };
    },
  });

  assert.deepEqual(results, [
    { short: 'http://short.example/', expanded: null, ok: true, status: 'no_redirect', https_fallback: true },
  ]);
});

test('brackets IPv6 literals when checking HTTP redirects', async () => {
  const requested = [];
  const response = await network.checkHttpRedirect('[2606:4700:4700::1111]', {
    lookup: async () => [{ address: '2606:4700:4700::1111', family: 6 }],
    request: async (url) => {
      requested.push(url.href);
      return { statusCode: 200, headers: {}, body: Readable.from([]), durationMs: 1 };
    },
  });

  assert.deepEqual(requested, ['http://[2606:4700:4700::1111]/']);
  assert.equal(response.http_url, 'http://[2606:4700:4700::1111]/');
});

test('limits TCP checks to the documented public service ports', () => {
  assert.equal(network.validateTcpPort(443), 443);
  assert.throws(() => network.validateTcpPort(3306), (error) => error.code === 'INVALID_INPUT');
});

test('rejects unsupported certificate ports before resolving the host', async () => {
  let lookupCalled = false;
  await assert.rejects(
    network.checkCertificate('public.example', 3306, {
      lookup: async () => {
        lookupCalled = true;
        throw new Error('DNS lookup should not run for a denied port');
      },
    }),
    (error) => error.code === 'INVALID_INPUT',
  );
  assert.equal(lookupCalled, false);
});

test('streams a standards-compliant ZIP with files and a central directory', async () => {
  const zip = await import('../src/zip.mjs').catch(() => ({}));
  assert.equal(typeof zip.writeZip, 'function', 'streaming ZIP writer is not implemented yet');

  const output = new (await import('node:stream')).PassThrough();
  const chunks = [];
  output.on('data', (chunk) => chunks.push(chunk));
  await zip.writeZip([{ name: 'hello.txt', body: Readable.from(['hello']) }], output, { maxBytes: 16 });

  const archive = Buffer.concat(chunks);
  assert.equal(archive.readUInt32LE(0), 0x04034b50);
  assert.equal(archive.readUInt32LE(archive.length - 22), 0x06054b50);
  assert.equal(archive.readUInt16LE(archive.length - 12), 1);
  assert.notEqual(archive.indexOf(Buffer.from('hello.txt')), -1);
  assert.notEqual(archive.indexOf(Buffer.from('hello')), -1);
});

test('stops the ZIP stream when the total downloaded size exceeds the cap', async () => {
  const zip = await import('../src/zip.mjs').catch(() => ({}));
  assert.equal(typeof zip.writeZip, 'function', 'streaming ZIP writer is not implemented yet');
  const output = new (await import('node:stream')).PassThrough();

  await assert.rejects(
    zip.writeZip([{ name: 'large.txt', body: Readable.from(['12345']) }], output, { maxBytes: 4 }),
    (error) => error.code === 'DOWNLOAD_LIMIT',
  );
  output.destroy();
});
