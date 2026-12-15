import { createServer } from 'node:http';
import { lookup as dnsLookup } from 'node:dns/promises';
import { readFileSync } from 'node:fs';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { checkCertificate, checkHsts, checkHttpRedirect, checkTcpPort, expandShortUrls, followRedirectChain, openDownloadUrl, pingTarget } from './network.mjs';
import { invalidInput, ServiceError, timeoutFailure } from './errors.mjs';
import { parseExternalUrl } from './security.mjs';
import { createPostgresStatsStore } from './stats-store.mjs';
import { writeZip } from './zip.mjs';

const MAX_REQUEST_BYTES = 64 * 1024;
const MAX_DOWNLOAD_FILES = 10;
const DEFAULT_DOWNLOAD_BYTES = 20 * 1024 * 1024;
const DEFAULT_MAX_CONCURRENT_REQUESTS = 8;
const TOOL_IDS = new Set(JSON.parse(readFileSync(new URL('./tool-registry.json', import.meta.url), 'utf8')));

function boundedInteger(value, fallback, min, max) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : fallback;
}

function createTimedLookup(lookup, timeoutMs) {
  return (hostname, options) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(timeoutFailure()), timeoutMs);
    timer.unref?.();
    Promise.resolve()
      .then(() => lookup(hostname, options))
      .then(resolve, reject)
      .finally(() => clearTimeout(timer));
  });
}

function jsonResponse(response, statusCode, body) {
  if (response.destroyed || response.writableEnded) {
    return;
  }
  response.writeHead(statusCode, {
    'cache-control': 'no-store',
    'content-type': 'application/json; charset=utf-8',
    'x-content-type-options': 'nosniff',
  });
  response.end(JSON.stringify(body));
}

function noContentResponse(response) {
  if (response.destroyed || response.writableEnded) {
    return;
  }
  response.writeHead(204, { 'cache-control': 'no-store' });
  response.end();
}

function errorResponse(response, error) {
  if (response.headersSent) {
    response.destroy();
    return;
  }
  if (error instanceof ServiceError) {
    jsonResponse(response, error.statusCode, { error: { code: error.code, message: error.message } });
    return;
  }
  jsonResponse(response, 500, {
    error: { code: 'INTERNAL_ERROR', message: 'The request could not be completed.' },
  });
}

async function readJson(request) {
  const contentType = request.headers['content-type'] ?? '';
  if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
    throw new ServiceError('INVALID_CONTENT_TYPE', 'Send the request as JSON.', 415);
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_REQUEST_BYTES) {
      throw new ServiceError('REQUEST_TOO_LARGE', 'The request is too large.', 413);
    }
    chunks.push(chunk);
  }
  if (size === 0) {
    return {};
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error('Object expected');
    }
    return value;
  } catch {
    throw new ServiceError('INVALID_JSON', 'The request body is not valid JSON.', 400);
  }
}

function requiredString(body, key, maxLength = 2048) {
  const value = body[key];
  if (typeof value !== 'string' || !value.trim() || value.length > maxLength) {
    throw invalidInput(`Enter a valid ${key.replaceAll('_', ' ')}.`);
  }
  return value.trim();
}

// TRUSTED_PROXY=1 says a reverse proxy we control (the portal nginx, which overwrites X-Real-IP from
// its own trusted real_ip chain) sits in front of this API. Only then is X-Real-IP believed;
// otherwise any caller that can reach the API could pick its own rate-limit bucket.
export function parseTrustedProxy(value) {
  return ['1', 'true', 'yes'].includes(String(value ?? '').trim().toLowerCase());
}

function clientAddress(request, trustedProxy) {
  const forwardedAddress = request.headers['x-real-ip'];
  if (trustedProxy && typeof forwardedAddress === 'string' && net.isIP(forwardedAddress.trim())) {
    return forwardedAddress.trim();
  }
  return request.socket.remoteAddress || 'unknown';
}

// One JSON object per line on stdout, for `docker logs` and any log shipper. Entries carry a timestamp,
// a level and an event name plus a few scalar fields; request bodies and error messages are never added.
export function createJsonLogger(write = (line) => process.stdout.write(`${line}\n`), now = Date.now) {
  return (entry) => write(JSON.stringify({ ts: new Date(now()).toISOString(), ...entry }));
}

function createRateLimiter(maxRequests, windowMs, now) {
  const clients = new Map();
  return (address) => {
    const timestamp = now();
    const current = clients.get(address);
    if (!current || current.resetAt <= timestamp) {
      if (clients.size >= 10_000) {
        for (const [client, record] of clients) {
          if (record.resetAt <= timestamp) {
            clients.delete(client);
          }
        }
        if (clients.size >= 10_000) {
          clients.delete(clients.keys().next().value);
        }
      }
      clients.set(address, { count: 1, resetAt: timestamp + windowMs });
      return true;
    }
    if (current.count >= maxRequests) {
      return false;
    }
    current.count++;
    return true;
  };
}

function createConcurrencyLimiter(maxConcurrentRequests) {
  let active = 0;
  return () => {
    if (active >= maxConcurrentRequests) return null;
    active += 1;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      active -= 1;
    };
  };
}

function normalizeDownloadUrls(value, maxFiles) {
  if (!Array.isArray(value) || value.length < 1 || value.length > maxFiles || value.some((url) => typeof url !== 'string')) {
    throw invalidInput(`Enter between 1 and ${maxFiles} links.`);
  }
  return value.map((url) => {
    const parsed = parseExternalUrl(url);
    return parsed.href;
  });
}

function safeFileName(url) {
  let name = url.pathname.split('/').filter(Boolean).at(-1) || 'downloaded_file';
  try {
    name = decodeURIComponent(name);
  } catch {}
  name = name.replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, '_').replace(/[^\x20-\x7e]/g, '_').replace(/^\.+/, '').trim().slice(0, 120);
  return name || 'downloaded_file';
}

function uniqueFileName(name, used) {
  let candidate = name;
  const extensionAt = name.lastIndexOf('.');
  const stem = extensionAt > 0 ? name.slice(0, extensionAt) : name;
  const extension = extensionAt > 0 ? name.slice(extensionAt) : '';
  let suffix = 1;
  while (used.has(candidate.toLowerCase())) {
    candidate = `${stem} (${suffix++})${extension}`;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

async function writeSingleDownload(body, response, maxBytes) {
  let total = 0;
  for await (const value of body) {
    if (response.destroyed || response.writableEnded) {
      throw new Error('The download stream closed.');
    }
    const chunk = Buffer.from(value);
    total += chunk.length;
    if (total > maxBytes) {
      throw new ServiceError('DOWNLOAD_LIMIT', 'The download is larger than the allowed size.', 413);
    }
    if (!response.write(chunk)) {
      if (response.destroyed || response.writableEnded) {
        throw new Error('The download stream closed.');
      }
      await new Promise((resolve, reject) => {
        const onDrain = () => {
          cleanup();
          resolve();
        };
        const onClose = () => {
          cleanup();
          reject(new Error('The download stream closed.'));
        };
        const onError = (error) => {
          cleanup();
          reject(error);
        };
        const cleanup = () => {
          response.off('drain', onDrain);
          response.off('close', onClose);
          response.off('error', onError);
        };
        response.once('drain', onDrain);
        response.once('close', onClose);
        response.once('error', onError);
        if (response.destroyed || response.writableEnded) onClose();
      });
    }
  }
  if (!response.destroyed && !response.writableEnded) response.end();
}

function sendFileHeaders(response, { contentType, fileName }) {
  response.writeHead(200, {
    'cache-control': 'no-store',
    'content-disposition': `attachment; filename="${fileName}"`,
    'content-type': contentType,
    'x-content-type-options': 'nosniff',
  });
}

async function handleDownload(body, response, dependencies, maxBytes, maxFileBytes) {
  const urls = normalizeDownloadUrls(body.urls, MAX_DOWNLOAD_FILES);
  const totalLimit = maxBytes;
  const fileLimit = Math.min(maxFileBytes, totalLimit);
  const controller = new AbortController();
  let clientClosed = response.destroyed || response.writableEnded;
  let activeBody;
  const onClose = () => {
    clientClosed = true;
    controller.abort();
    activeBody?.destroy?.();
  };
  const isClientClosed = () => clientClosed || response.destroyed || response.writableEnded;
  response.once('close', onClose);

  try {
    const open = async (url) => {
      if (isClientClosed()) throw new Error('The download stream closed.');
      const opened = await openDownloadUrl(url, { ...dependencies, signal: controller.signal });
      if (isClientClosed()) {
        opened.body.destroy?.();
        throw new Error('The download stream closed.');
      }
      activeBody = opened.body;
      return opened;
    };

    const first = await open(urls[0]);
    const firstName = safeFileName(first.finalUrl);
    const declaredLength = Number(first.headers['content-length']);
    if (Number.isFinite(declaredLength) && declaredLength > fileLimit) {
      first.body.destroy?.();
      throw new ServiceError('DOWNLOAD_LIMIT', 'The download is larger than the allowed size.', 413);
    }

    if (urls.length === 1) {
      sendFileHeaders(response, { contentType: 'application/octet-stream', fileName: firstName });
      await writeSingleDownload(first.body, response, fileLimit);
      return;
    }

    const usedNames = new Set();
    const firstEntry = { name: uniqueFileName(firstName, usedNames), body: first.body };
    async function* entries() {
      yield firstEntry;
      for (const url of urls.slice(1)) {
        if (isClientClosed()) throw new Error('The download stream closed.');
        const opened = await open(url);
        const filename = uniqueFileName(safeFileName(opened.finalUrl), usedNames);
        const length = Number(opened.headers['content-length']);
        if (Number.isFinite(length) && length > fileLimit) {
          opened.body.destroy?.();
          throw new ServiceError('DOWNLOAD_LIMIT', 'The download is larger than the allowed size.', 413);
        }
        yield { name: filename, body: opened.body };
      }
    }

    sendFileHeaders(response, { contentType: 'application/zip', fileName: 'downloaded_files.zip' });
    await writeZip(entries(), response, { maxBytes: totalLimit, maxFileBytes: fileLimit });
  } finally {
    response.off('close', onClose);
    if (isClientClosed()) activeBody?.destroy?.();
  }
}

export function createApiServer({
  now = Date.now,
  lookup,
  request,
  rateLimitMax = boundedInteger(process.env.RATE_LIMIT_MAX, 120, 1, 10_000),
  rateLimitWindowMs = boundedInteger(process.env.RATE_LIMIT_WINDOW_MS, 60_000, 1_000, 3_600_000),
  requestTimeoutMs = boundedInteger(process.env.REQUEST_TIMEOUT_MS, 8_000, 1_000, 15_000),
  maxDownloadBytes = boundedInteger(process.env.MAX_DOWNLOAD_BYTES, DEFAULT_DOWNLOAD_BYTES, 1_024, 50 * 1024 * 1024),
  maxDownloadFileBytes = 5 * 1024 * 1024,
  maxConcurrentRequests = DEFAULT_MAX_CONCURRENT_REQUESTS,
  trustedProxy = parseTrustedProxy(process.env.TRUSTED_PROXY),
  statsStore,
  logger = () => {},
} = {}) {
  const allowRequest = createRateLimiter(rateLimitMax, rateLimitWindowMs, now);
  const acquireConcurrency = createConcurrencyLimiter(maxConcurrentRequests);
  const dependencies = {
    lookup: createTimedLookup(lookup ?? dnsLookup, Math.min(2_000, requestTimeoutMs)),
    ...(request ? { request } : {}),
    timeoutMs: requestTimeoutMs,
  };

  return createServer(async (requestMessage, response) => {
    const startedAt = now();
    const client = clientAddress(requestMessage, trustedProxy);
    const path = String(requestMessage.url ?? '/').split('?')[0].slice(0, 200);
    const isHealth = requestMessage.method === 'GET' && path === '/api/health';
    const isStatsPath = path.startsWith('/api/v1/stats/');
    if (!isHealth && !isStatsPath) {
      response.once('close', () => {
        logger({ level: 'info', event: 'access', method: requestMessage.method, path, status: response.statusCode, duration_ms: now() - startedAt, client });
      });
    }
    try {
      const url = new URL(requestMessage.url ?? '/', 'http://virki-api.local');
      const isToolOpen = requestMessage.method === 'POST' && url.pathname === '/api/v1/stats/tool-open';
      const isTopTools = requestMessage.method === 'GET' && url.pathname === '/api/v1/stats/top';
      if (isToolOpen && (requestMessage.headers.dnt === '1' || requestMessage.headers['sec-gpc'] === '1')) {
        if (!allowRequest(client)) {
          throw new ServiceError('RATE_LIMITED', 'You have reached the request limit. Wait and try again.', 429);
        }
        noContentResponse(response);
        return;
      }
      if (url.search && !isTopTools) {
        throw invalidInput('Send tool options in the JSON request body.');
      }
      if (requestMessage.method === 'GET' && url.pathname === '/api/health') {
        jsonResponse(response, 200, { status: 'ok' });
        return;
      }
      if (isTopTools) {
        const parameters = [...url.searchParams];
        const limits = url.searchParams.getAll('limit');
        const rawLimit = limits[0];
        if (
          parameters.some(([key]) => key !== 'limit')
          || limits.length > 1
          || (rawLimit !== undefined && !/^(?:[1-9]|1\d|20)$/.test(rawLimit))
        ) {
          throw invalidInput('Enter one limit between 1 and 20.');
        }
        if (!statsStore || typeof statsStore.getTopTools !== 'function') {
          throw new ServiceError('STATS_UNAVAILABLE', 'Tool statistics are temporarily unavailable.', 503);
        }
        let tools;
        try {
          tools = await statsStore.getTopTools(rawLimit === undefined ? 8 : Number(rawLimit));
        } catch {
          throw new ServiceError('STATS_UNAVAILABLE', 'Tool statistics are temporarily unavailable.', 503);
        }
        jsonResponse(response, 200, { tools });
        return;
      }
      if (requestMessage.method !== 'POST' || !url.pathname.startsWith('/api/v1/')) {
        throw new ServiceError('NOT_FOUND', 'This API endpoint was not found.', 404);
      }
      if (!allowRequest(client)) {
        if (!isStatsPath) {
          logger({ level: 'warn', event: 'rate_limited', path, client });
        }
        throw new ServiceError('RATE_LIMITED', 'You have reached the request limit. Wait and try again.', 429);
      }

      const body = await readJson(requestMessage);
      const releaseConcurrency = acquireConcurrency();
      if (!releaseConcurrency) {
        throw new ServiceError('CONCURRENCY_LIMITED', 'The service is handling too many requests. Try again shortly.', 503);
      }
      try {
        let result;
        switch (url.pathname) {
          case '/api/v1/stats/tool-open': {
            const toolId = requiredString(body, 'toolId', 256);
            if (!TOOL_IDS.has(toolId)) {
              throw invalidInput('Enter a registered tool ID.');
            }
            try {
              await statsStore?.recordToolOpen(toolId, new Date(now()).toISOString().slice(0, 10));
            } catch {
              noContentResponse(response);
              return;
            }
            noContentResponse(response);
            return;
          }
          case '/api/v1/ping':
            result = await pingTarget(requiredString(body, 'target', 253), body.count ?? 1, body.timeout ?? 2, dependencies);
            break;
          case '/api/v1/ports/check':
            result = await checkTcpPort(requiredString(body, 'host', 253), body.port, {
              lookup: dependencies.lookup,
              connectTimeoutMs: Math.min(3_000, requestTimeoutMs),
            });
            break;
          case '/api/v1/https/certificate':
            result = await checkCertificate(requiredString(body, 'host', 253), body.port ?? 443, {
              lookup: dependencies.lookup,
              timeoutMs: requestTimeoutMs,
            });
            break;
          case '/api/v1/https/hsts':
            result = await checkHsts(requiredString(body, 'url'), dependencies);
            break;
          case '/api/v1/https/redirect':
            result = await checkHttpRedirect(requiredString(body, 'domain', 253), dependencies);
            break;
          case '/api/v1/redirects':
            result = await followRedirectChain(requiredString(body, 'url'), {
              method: body.method ?? 'GET',
              userAgent: body.user_agent ?? 'Virki Redirect Checker',
              previewBytes: body.preview_bytes ?? 0,
              includeBody: body.include_body === true,
              maxHops: body.max_hops ?? 8,
              deadlineMs: requestTimeoutMs * 2,
            }, dependencies);
            break;
          case '/api/v1/short-urls/expand':
            result = { results: await expandShortUrls(body.urls, dependencies) };
            break;
          case '/api/v1/downloads':
            await handleDownload(body, response, dependencies, maxDownloadBytes, maxDownloadFileBytes);
            return;
          default:
            throw new ServiceError('NOT_FOUND', 'This API endpoint was not found.', 404);
        }
        jsonResponse(response, 200, result);
      } finally {
        releaseConcurrency();
      }
    } catch (error) {
      const code = error instanceof ServiceError ? error.code : 'INTERNAL_ERROR';
      const status = error instanceof ServiceError ? error.statusCode : 500;
      if (isStatsPath) {
        // Stats routes deliberately leave no request or client-identifying log.
      } else if (code === 'SSRF_BLOCKED') {
        logger({ level: 'warn', event: 'blocked', path, code, client });
      } else if (code === 'CONCURRENCY_LIMITED') {
        logger({ level: 'warn', event: 'concurrency_limited', path, code, client });
      } else if (status >= 500) {
        logger({ level: 'error', event: 'error', path, code, status, client, ...(error instanceof ServiceError ? {} : { name: error?.name }) });
      }
      errorResponse(response, error);
    }
  });
}

export function startServer() {
  const port = boundedInteger(process.env.PORT, 3000, 1, 65_535);
  let pool;
  let statsStore;
  try {
    const file = process.env.STATS_DATABASE_URL_FILE;
    const connectionString = file ? readFileSync(file, 'utf8').trim() : '';
    if (connectionString) {
      const url = new URL(connectionString);
      if (
        url.protocol !== 'postgresql:'
        || url.hostname !== 'virki-db'
        || url.port !== '5432'
        || url.pathname !== '/virki_stats'
        || url.username !== 'virki_stats'
        || !/^[a-f0-9]{48}$/u.test(url.password)
        || url.search
        || url.hash
      ) {
        throw new Error('Invalid stats database URL.');
      }
      pool = new pg.Pool({ connectionString, max: 5, connectionTimeoutMillis: 1_500, idleTimeoutMillis: 10_000 });
      pool.on('error', () => {});
      statsStore = createPostgresStatsStore(pool);
    }
  } catch {
    pool = undefined;
    statsStore = undefined;
  }

  const server = createApiServer({ logger: createJsonLogger(), statsStore });
  server.listen(port, '0.0.0.0');
  const close = () => server.close(() => { if (pool) void pool.end(); });
  process.once('SIGINT', close);
  process.once('SIGTERM', close);
  return server;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  startServer();
}
