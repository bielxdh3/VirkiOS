import { execFile as execFileCallback, spawn } from 'node:child_process';
import { X509Certificate } from 'node:crypto';
import { lookup as dnsLookup } from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import tls from 'node:tls';
import { promisify } from 'node:util';
import { blockedAddress, invalidInput, ServiceError, timeoutFailure, upstreamFailure } from './errors.mjs';
import { normalizeHostname, parseExternalUrl, resolvePublicAddresses } from './security.mjs';

const execFile = promisify(execFileCallback);
const DEFAULT_TIMEOUT_MS = 8_000;
const MAX_REDIRECTS = 10;
const MAX_CERTIFICATE_OUTPUT_BYTES = 1024 * 1024;
const CERTIFICATE_VERIFICATION_ERRORS = new Set([
  'CERT_HAS_EXPIRED',
  'CERT_NOT_YET_VALID',
  'DEPTH_ZERO_SELF_SIGNED_CERT',
  'ERR_TLS_CERT_ALTNAME_INVALID',
  'ERR_TLS_CERT_SIGNATURE_FAILURE',
  'SELF_SIGNED_CERT_IN_CHAIN',
  'UNABLE_TO_GET_ISSUER_CERT',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
]);
const ALLOWED_TCP_PORTS = new Set([21, 22, 25, 53, 80, 110, 143, 443, 465, 587, 993, 995, 8080, 8443]);
const SAFE_RESPONSE_HEADERS = [
  'cache-control',
  'content-length',
  'content-type',
  'date',
  'expires',
  'last-modified',
  'location',
  'server',
  'strict-transport-security',
  'x-content-type-options',
];

function hostnameOf(url) {
  return url.hostname.replace(/^\[|\]$/g, '');
}

// Separate Strict-Transport-Security field values of a hop, kept out of the public hop object.
// Node joins repeated fields with ", ", which cannot be told apart from one malformed field.
const stsFieldsByHop = new WeakMap();

function stsFieldsOf(rawHeaders) {
  const fields = [];
  if (Array.isArray(rawHeaders)) {
    for (let i = 0; i + 1 < rawHeaders.length; i += 2) {
      if (String(rawHeaders[i]).toLowerCase() === 'strict-transport-security') {
        fields.push(String(rawHeaders[i + 1]));
      }
    }
  }
  return fields;
}

function safeHeaders(headers = {}) {
  const result = {};
  for (const name of SAFE_RESPONSE_HEADERS) {
    const value = headers[name];
    if (typeof value === 'string' || typeof value === 'number') {
      result[name] = String(value).slice(0, 512);
    }
  }
  return result;
}

function disposeBody(body) {
  if (typeof body?.destroy === 'function') {
    body.destroy();
  }
}

async function readPreview(body, maxBytes) {
  const chunks = [];
  let size = 0;
  let truncated = false;
  for await (const value of body) {
    const chunk = Buffer.from(value);
    const wanted = maxBytes + 1 - size;
    if (wanted > 0) {
      const piece = chunk.subarray(0, wanted);
      chunks.push(piece);
      size += piece.length;
    }
    if (size > maxBytes) {
      truncated = true;
      disposeBody(body);
      break;
    }
  }
  return { text: Buffer.concat(chunks).subarray(0, maxBytes).toString('utf8'), truncated };
}

export function validatePort(value) {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw invalidInput('Enter a port between 1 and 65535.');
  }
  return port;
}

export function validateTcpPort(value) {
  const port = validatePort(value);
  if (!ALLOWED_TCP_PORTS.has(port)) {
    throw invalidInput('Choose one of the supported public TCP service ports.');
  }
  return port;
}

export function requestExternal(input, { addresses, method = 'GET', userAgent = 'Virki API', timeoutMs = DEFAULT_TIMEOUT_MS, signal } = {}) {
  const url = input instanceof URL ? input : parseExternalUrl(input);
  if (!Array.isArray(addresses) || addresses.length === 0) {
    return Promise.reject(blockedAddress());
  }
  if (signal?.aborted) {
    return Promise.reject(signal.reason ?? new Error('The request was aborted.'));
  }
  const hostname = hostnameOf(url);
  const address = addresses[0];
  const transport = url.protocol === 'https:' ? https : http;

  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
    let settled = false;
    let timer;
    let responseBody;
    let request;
    const cleanup = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    };
    const finishError = (error) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      reject(error instanceof ServiceError ? error : upstreamFailure());
    };
    const onAbort = () => {
      request.destroy();
      responseBody?.destroy();
      if (settled) cleanup();
      else finishError(signal.reason ?? new Error('The request was aborted.'));
    };
    request = transport.request(
      {
        protocol: url.protocol,
        hostname,
        port: url.port || undefined,
        path: `${url.pathname}${url.search}`,
        method,
        headers: { 'user-agent': userAgent, 'accept-encoding': 'identity' },
        agent: false,
        lookup: (_name, options, callback) => {
          if (options?.all) {
            callback(null, addresses);
          } else {
            callback(null, address.address, address.family);
          }
        },
        servername: net.isIP(hostname) ? undefined : hostname,
      },
      (response) => {
        responseBody = response;
        response.once('end', cleanup);
        response.once('close', cleanup);
        if (signal?.aborted) {
          response.destroy();
          finishError(signal.reason ?? new Error('The request was aborted.'));
          return;
        }
        settled = true;
        resolve({
          statusCode: response.statusCode ?? 0,
          headers: response.headers,
          rawHeaders: response.rawHeaders,
          body: response,
          durationMs: Date.now() - startedAt,
        });
      },
    );
    request.once('error', finishError);
    signal?.addEventListener('abort', onAbort, { once: true });
    timer = setTimeout(() => request.destroy(timeoutFailure()), Math.max(1, timeoutMs));
    timer.unref?.();
    request.end();
  });
}

export async function followRedirectChain(
  input,
  {
    method = 'GET',
    maxHops = 8,
    userAgent = 'Virki Redirect Checker',
    includeBody = false,
    previewBytes = 0,
    deadlineMs = 20_000,
  } = {},
  { lookup = dnsLookup, request = requestExternal, now = Date.now, timeoutMs = DEFAULT_TIMEOUT_MS } = {},
) {
  const startUrl = parseExternalUrl(input);
  if (!['GET', 'HEAD'].includes(method) || !Number.isInteger(maxHops) || maxHops < 1 || maxHops > MAX_REDIRECTS) {
    throw invalidInput('The redirect check options are outside the allowed limits.');
  }
  if (typeof userAgent !== 'string' || userAgent.length > 120 || /[\r\n\u0000-\u001f\u007f]/.test(userAgent)) {
    throw invalidInput('Enter a user agent of at most 120 characters.');
  }
  if (!Number.isInteger(previewBytes) || previewBytes < 0 || previewBytes > 4_096) {
    throw invalidInput('The body preview cannot be larger than 4096 bytes.');
  }

  const deadline = now() + deadlineMs;
  const visited = new Set();
  const chain = [];
  let current = startUrl;
  let httpsFallbackUsed = false;

  for (let index = 0; index < maxHops; index++) {
    if (visited.has(current.href)) {
      throw new ServiceError('REDIRECT_LOOP', 'The destination redirected in a loop.', 422);
    }
    visited.add(current.href);

    const addresses = await resolvePublicAddresses(hostnameOf(current), lookup);
    const remainingMs = deadline - now();
    if (remainingMs <= 0) {
      throw timeoutFailure();
    }
    let startedAt = now();
    let response;
    try {
      response = await request(current, {
        addresses,
        method,
        userAgent,
        timeoutMs: Math.min(timeoutMs, remainingMs),
      });
    } catch (error) {
      if (index !== 0 || current.protocol !== 'http:' || current.port || error?.code !== 'TIMEOUT') {
        throw error;
      }

      const httpsUrl = new URL(current.href);
      httpsUrl.protocol = 'https:';
      const httpsAddresses = await resolvePublicAddresses(hostnameOf(httpsUrl), lookup);
      const fallbackRemainingMs = deadline - now();
      if (fallbackRemainingMs <= 0) {
        throw timeoutFailure();
      }

      current = httpsUrl;
      httpsFallbackUsed = true;
      startedAt = now();
      response = await request(current, {
        addresses: httpsAddresses,
        method,
        userAgent,
        timeoutMs: Math.min(timeoutMs, fallbackRemainingMs),
      });
    }
    const statusCode = Number(response.statusCode) || 0;
    const headers = safeHeaders(response.headers);
    const rawLocation = typeof response.headers?.location === 'string' ? response.headers.location : null;
    const location = typeof headers.location === 'string' ? headers.location : null;
    const isRedirect = statusCode >= 300 && statusCode < 400 && Boolean(rawLocation);
    const hop = {
      index: index + 1,
      url: current.href,
      status_code: statusCode,
      duration_ms: Number(response.durationMs) || Math.max(0, now() - startedAt),
      headers,
      is_redirect: isRedirect,
      location,
      body_preview: null,
      body_truncated: false,
    };
    stsFieldsByHop.set(hop, stsFieldsOf(response.rawHeaders));
    chain.push(hop);

    if (isRedirect) {
      disposeBody(response.body);
      let next;
      try {
        next = new URL(rawLocation, current);
      } catch {
        throw new ServiceError('INVALID_REDIRECT', 'The destination returned an invalid redirect.', 502);
      }
      if (index + 1 >= maxHops) {
        throw new ServiceError('TOO_MANY_REDIRECTS', 'The destination redirected too many times.', 422);
      }
      current = parseExternalUrl(next.href);
      continue;
    }

    if (includeBody && method === 'GET' && previewBytes > 0 && response.body) {
      const preview = await readPreview(response.body, previewBytes);
      hop.body_preview = preview.text;
      hop.body_truncated = preview.truncated;
    } else {
      disposeBody(response.body);
    }

    return {
      input_url: startUrl.href,
      final_url: current.href,
      hop_count: chain.length,
      chain,
      warnings: statusCode >= 400 ? [`The destination returned HTTP ${statusCode}.`] : [],
      ...(httpsFallbackUsed ? { https_fallback: true } : {}),
    };
  }

  throw new ServiceError('TOO_MANY_REDIRECTS', 'The destination redirected too many times.', 422);
}

export async function checkHttpRedirect(domain, dependencies = {}) {
  const host = normalizeHostname(domain);
  const urlHost = host.includes(':') ? `[${host}]` : host;
  const httpUrl = `http://${urlHost}/`;
  const result = await followRedirectChain(httpUrl, { method: 'HEAD', maxHops: 8 }, dependencies);
  const final = new URL(result.final_url);
  const lastHop = result.chain.at(-1);
  const httpsFallback = result.https_fallback === true;
  return {
    ok: true,
    http_url: httpUrl,
    redirected: !httpsFallback && result.chain.length > 1 && final.protocol === 'https:',
    final_url: result.final_url,
    status_code: lastHop.status_code,
    redirect_chain: result.chain.map(({ status_code, url, headers }) => ({ status_code, url, headers })),
    https_fallback: httpsFallback,
  };
}

const HTTP_TOKEN = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;

// Tokenizes one Strict-Transport-Security header field (RFC 6797 6.1, quoted-string from RFC 7230 3.2.6):
//   directive *( OWS ";" OWS directive ), directive = name [ "=" ( token / quoted-string ) ]
// A ";" or "," inside a quoted-string is part of the value; "\" escapes the next character there.
// A "," outside quotes is not valid in one field. The caller passes a single field value, taken from
// the raw headers, so several fields are never mistaken for one. Returns null when the grammar is broken.
function tokenizeHsts(header) {
  const directives = [];
  const length = header.length;
  let i = 0;
  const skipSpace = () => {
    while (i < length && (header[i] === ' ' || header[i] === '\t')) {
      i += 1;
    }
  };

  for (;;) {
    skipSpace();
    let name = '';
    while (i < length && !';='.includes(header[i])) {
      name += header[i];
      i += 1;
    }
    name = name.trim();
    let value = null;
    if (header[i] === '=') {
      i += 1;
      skipSpace();
      if (header[i] === '"') {
        i += 1;
        value = '';
        for (;;) {
          if (i >= length) {
            return null;
          }
          const char = header[i];
          i += 1;
          if (char === '\\') {
            if (i >= length) {
              return null;
            }
            value += header[i];
            i += 1;
          } else if (char === '"') {
            break;
          } else {
            value += char;
          }
        }
        skipSpace();
        if (i < length && header[i] !== ';') {
          return null;
        }
      } else {
        let token = '';
        while (i < length && header[i] !== ';') {
          token += header[i];
          i += 1;
        }
        value = token.trim();
        if (!HTTP_TOKEN.test(value)) {
          return null;
        }
      }
    }
    if (name !== '' || value !== null) {
      if (!HTTP_TOKEN.test(name)) {
        return null;
      }
      directives.push({ name: name.toLowerCase(), value });
    }
    if (i >= length) {
      return directives;
    }
    i += 1; // the ";"
  }
}

// includeSubDomains takes no value, max-age takes a number, each may appear once, and max-age is required;
// otherwise the header is not a valid policy and nothing from it counts. Unknown directives are ignored.
function parseHstsPolicy(header) {
  const invalid = { maxAge: null, includeSubdomains: false, preload: false };
  const directives = tokenizeHsts(String(header ?? ''));
  if (!directives) {
    return invalid;
  }
  let maxAge = null;
  let includeSubdomains = false;
  let preload = false;
  for (const { name, value } of directives) {
    if (name === 'max-age') {
      if (maxAge !== null || value === null || !/^\d+$/.test(value)) {
        return invalid;
      }
      maxAge = Math.min(Number(value), Number.MAX_SAFE_INTEGER);
    } else if (name === 'includesubdomains') {
      if (includeSubdomains || value !== null) {
        return invalid;
      }
      includeSubdomains = true;
    } else if (name === 'preload' && value === null) {
      preload = true;
    }
  }
  return maxAge === null ? invalid : { maxAge, includeSubdomains, preload };
}

export async function checkHsts(input, dependencies = {}) {
  const result = await followRedirectChain(input, { method: 'HEAD', maxHops: 8 }, dependencies);
  const finalHop = result.chain.at(-1);
  const rawHeader = finalHop.headers['strict-transport-security'] ?? null;
  const policyHeader = new URL(result.final_url).protocol === 'https:' ? rawHeader : null;
  // RFC 6797 8.1: with several STS fields only the first one is processed.
  const fields = stsFieldsByHop.get(finalHop) ?? [];
  const policy = parseHstsPolicy(policyHeader && fields.length > 0 ? fields[0] : policyHeader);
  const maxAgeSeconds = policy.maxAge;
  return {
    ok: true,
    url: result.final_url,
    hsts_present: Boolean(policyHeader),
    hsts_active: Boolean(policyHeader) && maxAgeSeconds !== null && maxAgeSeconds > 0,
    max_age: maxAgeSeconds,
    include_subdomains: policy.includeSubdomains,
    preload: policy.preload,
    raw_header: rawHeader,
  };
}

export async function checkTcpPort(host, portInput, { lookup = dnsLookup, connectTimeoutMs = 3_000 } = {}) {
  const hostname = normalizeHostname(host);
  const port = validateTcpPort(portInput);
  const addresses = await resolvePublicAddresses(hostname, lookup);
  const address = addresses[0];

  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: address.address, family: address.family, port });
    const timer = setTimeout(() => {
      socket.destroy();
      resolve({ host: hostname, port, open: false, status: 'timeout' });
    }, connectTimeoutMs);
    timer.unref?.();
    socket.once('connect', () => {
      clearTimeout(timer);
      socket.destroy();
      resolve({ host: hostname, port, open: true, status: 'open' });
    });
    socket.once('error', (error) => {
      clearTimeout(timer);
      if (['ECONNREFUSED', 'EHOSTUNREACH', 'ENETUNREACH', 'ETIMEDOUT'].includes(error.code)) {
        resolve({ host: hostname, port, open: false, status: error.code === 'ETIMEDOUT' ? 'timeout' : 'closed' });
      } else {
        reject(upstreamFailure());
      }
    });
  });
}

function parseDistinguishedName(value = '') {
  return Object.fromEntries(
    value.split('\n').flatMap((line) => {
      const separator = line.indexOf('=');
      return separator > 0 ? [[line.slice(0, separator), line.slice(separator + 1)]] : [];
    }),
  );
}

function parseOpenSslCertificate(pem) {
  const certificate = new X509Certificate(pem);
  return {
    subject: parseDistinguishedName(certificate.subject),
    issuer: parseDistinguishedName(certificate.issuer),
    valid_from: certificate.validFrom,
    valid_to: certificate.validTo,
    subjectaltname: certificate.subjectAltName ?? '',
  };
}

function inspectCertificateWithOpenSsl({ address, hostname, port, timeoutMs }) {
  const connectAddress = address.includes(':') ? `[${address}]:${port}` : `${address}:${port}`;
  const args = ['s_client', '-connect', connectAddress, '-showcerts', '-verify', '10'];
  if (net.isIP(hostname)) {
    args.push('-verify_ip', hostname);
  } else {
    args.push('-servername', hostname, '-verify_hostname', hostname);
  }

  return new Promise((resolve, reject) => {
    const child = spawn('openssl', args, { stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let outputBytes = 0;
    let settled = false;
    let timer;
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      callback(value);
    };
    const collectCertificate = () => {
      const pem = stdout.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/)?.[0];
      if (!pem) return false;
      try {
        const certificate = parseOpenSslCertificate(pem);
        child.kill();
        finish(resolve, certificate);
      } catch {
        child.kill();
        finish(reject, upstreamFailure());
      }
      return true;
    };
    timer = setTimeout(() => {
      child.kill();
      finish(reject, timeoutFailure());
    }, timeoutMs);
    timer.unref?.();

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      outputBytes += Buffer.byteLength(chunk);
      if (outputBytes > MAX_CERTIFICATE_OUTPUT_BYTES) {
        child.kill();
        finish(reject, upstreamFailure());
        return;
      }
      stdout += chunk;
      collectCertificate();
    });
    child.stderr.resume();
    child.once('error', () => finish(reject, upstreamFailure()));
    child.once('close', () => {
      if (!collectCertificate()) finish(reject, upstreamFailure());
    });
    child.stdin.end();
  });
}

function certificateDetails(hostname, port, certificate, verificationError) {
  const expiry = Date.parse(certificate?.valid_to ?? '');
  const daysUntilExpiry = Number.isFinite(expiry) ? Math.floor((expiry - Date.now()) / 86_400_000) : null;
  const san = typeof certificate?.subjectaltname === 'string'
    ? certificate.subjectaltname.split(/,\s*/).filter(Boolean)
    : [];
  return {
    ok: !verificationError,
    hostname,
    port,
    not_before: certificate?.valid_from ? new Date(certificate.valid_from).toISOString() : null,
    not_after: certificate?.valid_to ? new Date(certificate.valid_to).toISOString() : null,
    days_until_expiry: daysUntilExpiry,
    subject: certificate?.subject ?? null,
    issuer: certificate?.issuer ?? null,
    san,
    error: verificationError ? `TLS verification failed: ${verificationError.code ?? 'TLS_ERROR'}` : null,
  };
}

const hasCertificate = (certificate) => Boolean(certificate) && Object.keys(certificate).length > 0;

// One strict TLS handshake. Resolves { certificate, verificationError } once the server answered
// (a verification error is an answer), rejects on a network failure or when the attempt runs out of time.
function tlsHandshake({ address, hostname, port, timeoutMs }) {
  return new Promise((resolve, reject) => {
    const socket = tls.connect({
      host: address.address,
      family: address.family,
      port,
      servername: net.isIP(hostname) ? undefined : hostname,
      rejectUnauthorized: true,
    });
    let settled = false;
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      callback(value);
    };
    // Keep the bound armed after settling until the socket actually closes.
    const timer = setTimeout(() => {
      finish(reject, timeoutFailure());
      socket.destroy();
    }, Math.max(1, timeoutMs));
    timer.unref?.();
    socket.once('close', () => clearTimeout(timer));
    socket.once('secureConnect', () => {
      finish(resolve, { certificate: socket.getPeerCertificate(), verificationError: null });
      socket.destroy();
    });
    socket.once('error', (error) => {
      if (CERTIFICATE_VERIFICATION_ERRORS.has(error?.code)) {
        finish(resolve, { certificate: socket.getPeerCertificate(), verificationError: error });
      } else {
        finish(reject, error);
      }
      socket.destroy();
    });
  });
}

// Network failures worth another try on a flaky path: a dropped or reset handshake, or an attempt
// that stalled past its own time slice. A refused connection or a DNS failure is not retried.
const TRANSIENT_NETWORK_ERRORS = new Set(['ECONNRESET', 'EPIPE', 'ETIMEDOUT', 'ECONNABORTED', 'TIMEOUT']);
const MAX_CERTIFICATE_ATTEMPTS = 3;
const MIN_ATTEMPT_MS = 250;

export async function checkCertificate(
  host,
  portInput,
  {
    lookup = dnsLookup,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    attemptTimeoutMs = Math.max(3_000, Math.floor(timeoutMs * 0.4)),
    now = Date.now,
    inspectCertificate = inspectCertificateWithOpenSsl,
  } = {},
) {
  const deadline = now() + timeoutMs;
  const hostname = normalizeHostname(host);
  const port = validateTcpPort(portInput);
  const addresses = await resolvePublicAddresses(hostname, lookup);
  const address = addresses[0];
  // Every attempt, handshake or OpenSSL, shares one deadline; the last allowed attempt gets all that is left.
  const sliceFor = (attempt) => {
    const remaining = deadline - now();
    return attempt === MAX_CERTIFICATE_ATTEMPTS ? remaining : Math.min(remaining, attemptTimeoutMs);
  };
  // Too little budget left for a useful attempt (never demand more than one configured slice).
  const outOfTime = () => deadline - now() < Math.min(MIN_ATTEMPT_MS, attemptTimeoutMs);

  let handshake;
  for (let attempt = 1; ; attempt += 1) {
    const slice = sliceFor(attempt);
    if (attempt > 1 && outOfTime()) throw timeoutFailure();
    try {
      handshake = await tlsHandshake({ address, hostname, port, timeoutMs: slice });
      break;
    } catch (error) {
      const retryable = TRANSIENT_NETWORK_ERRORS.has(error?.code) && attempt < MAX_CERTIFICATE_ATTEMPTS;
      if (!retryable) {
        if (error?.code === 'TIMEOUT') throw timeoutFailure();
        throw error instanceof ServiceError ? error : upstreamFailure();
      }
    }
  }

  const { certificate, verificationError } = handshake;
  if (hasCertificate(certificate)) return certificateDetails(hostname, port, certificate, verificationError);
  if (!verificationError) throw upstreamFailure();

  // Strict validation stopped the handshake before Node exposed the certificate: read it with OpenSSL,
  // retrying a dropped connection, and keep the original verification error either way.
  for (let attempt = 1; attempt <= MAX_CERTIFICATE_ATTEMPTS; attempt += 1) {
    const slice = sliceFor(attempt);
    if (outOfTime()) break;
    try {
      const inspected = await inspectCertificate({ address: address.address, family: address.family, hostname, port, timeoutMs: slice });
      if (!hasCertificate(inspected)) throw upstreamFailure();
      return certificateDetails(hostname, port, inspected, verificationError);
    } catch {
      // Try again while time is left.
    }
  }
  return certificateDetails(hostname, port, null, verificationError);
}

export async function pingTarget(target, countInput = 1, timeoutInput = 2, { lookup = dnsLookup, execFile: run = execFile } = {}) {
  const count = Number(countInput);
  const timeout = Number(timeoutInput);
  if (!Number.isInteger(count) || count < 1 || count > 5 || !Number.isInteger(timeout) || timeout < 1 || timeout > 3) {
    throw invalidInput('Ping count must be 1–5 and timeout must be 1–3 seconds.');
  }
  const hostname = normalizeHostname(target);
  const addresses = await resolvePublicAddresses(hostname, lookup);
  const address = addresses[0];
  const familyArgs = address.family === 6 ? ['-6'] : [];
  const deadline = (count * timeout + 2) * 1_000;

  try {
    const { stdout } = await run('ping', [...familyArgs, '-n', '-q', '-c', String(count), '-W', String(timeout), address.address], {
      timeout: deadline,
      maxBuffer: 16 * 1024,
    });
    const packetLoss = stdout.match(/([\d.]+)% packet loss/i)?.[1];
    const average = stdout.match(/(?:round-trip|rtt) min\/avg\/max\/(?:stddev|mdev)\s*=\s*[^/]+\/([^/]+)\//i)?.[1];
    return {
      ok: true,
      target,
      ip: address.address,
      reachable: packetLoss ? Number(packetLoss) < 100 : false,
      avg_rtt_ms: average ? Number(average) : null,
      packet_loss: packetLoss ? Number(packetLoss) : null,
      error: null,
    };
  } catch (error) {
    if (error?.code === 'ETIMEDOUT' || error?.signal === 'SIGTERM') {
      throw timeoutFailure();
    }
    if (typeof error?.stdout === 'string' && /packet loss/i.test(error.stdout)) {
      const packetLoss = error.stdout.match(/([\d.]+)% packet loss/i)?.[1];
      return {
        ok: true,
        target,
        ip: address.address,
        reachable: packetLoss ? Number(packetLoss) < 100 : false,
        avg_rtt_ms: null,
        packet_loss: packetLoss ? Number(packetLoss) : 100,
        error: null,
      };
    }
    throw upstreamFailure();
  }
}

export async function expandShortUrls(urls, dependencies = {}) {
  if (!Array.isArray(urls) || urls.length < 1 || urls.length > 10 || urls.some((url) => typeof url !== 'string')) {
    throw invalidInput('Enter between 1 and 10 URLs.');
  }
  const results = [];
  for (let offset = 0; offset < urls.length; offset += 4) {
    const batch = await Promise.all(
      urls.slice(offset, offset + 4).map(async (value) => {
        try {
          const result = await followRedirectChain(
            value,
            { method: 'HEAD', maxHops: 8, deadlineMs: 15_000 },
            { ...dependencies, timeoutMs: Math.min(dependencies.timeoutMs ?? DEFAULT_TIMEOUT_MS, 3_000) },
          );
          const expanded = result.chain.some((hop) => hop.is_redirect) ? result.final_url : null;
          return {
            short: value,
            expanded,
            ok: true,
            status: expanded ? 'expanded' : 'no_redirect',
            https_fallback: result.https_fallback === true,
          };
        } catch (error) {
          return { short: value, expanded: null, ok: false, status: error?.code === 'SSRF_BLOCKED' ? 'blocked' : 'failed' };
        }
      }),
    );
    results.push(...batch);
  }
  return results;
}

export async function openDownloadUrl(
  input,
  { lookup = dnsLookup, request = requestExternal, deadlineMs = 30_000, timeoutMs = DEFAULT_TIMEOUT_MS, signal } = {},
) {
  const original = parseExternalUrl(input);
  const deadline = Date.now() + deadlineMs;
  const visited = new Set();
  let current = original;
  for (let index = 0; index < 8; index++) {
    if (signal?.aborted) throw signal.reason ?? new Error('The request was aborted.');
    if (visited.has(current.href)) {
      throw new ServiceError('REDIRECT_LOOP', 'The destination redirected in a loop.', 422);
    }
    visited.add(current.href);
    const addresses = await resolvePublicAddresses(hostnameOf(current), lookup);
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) {
      throw timeoutFailure();
    }
    const response = await request(current, {
      addresses,
      method: 'GET',
      userAgent: 'Virki Downloader',
      timeoutMs: Math.min(timeoutMs, remainingMs),
      signal,
    });
    const location = response.headers?.location;
    if (response.statusCode >= 300 && response.statusCode < 400 && typeof location === 'string') {
      disposeBody(response.body);
      try {
        current = parseExternalUrl(new URL(location, current).href);
      } catch (error) {
        if (error instanceof ServiceError) {
          throw error;
        }
        throw new ServiceError('INVALID_REDIRECT', 'The destination returned an invalid redirect.', 502);
      }
      continue;
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      disposeBody(response.body);
      throw upstreamFailure();
    }
    return { finalUrl: current, headers: safeHeaders(response.headers), body: response.body };
  }
  throw new ServiceError('TOO_MANY_REDIRECTS', 'The destination redirected too many times.', 422);
}
