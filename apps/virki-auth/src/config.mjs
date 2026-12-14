import { readFileSync } from 'node:fs';
import { parseServerOrigin } from './security.mjs';

// Secrets come from NAME or, preferably, from the file named by NAME_FILE (docker secrets). Never logged.
function secret(env, name) {
  const file = env[`${name}_FILE`];
  if (file) return readFileSync(file, 'utf8').replace(/\r?\n$/u, '');
  return env[name] ?? '';
}

function fail(reason) {
  // Reasons name the setting, never its value.
  throw new Error(`Invalid auth service configuration: ${reason}`);
}

// Databases the service may reach without TLS: loopback and the compose service on its private internal network.
const PLAINTEXT_HOSTS = new Set(['localhost', '127.0.0.1', '::1', 'virki-db']);

export function loadConfig(env) {
  let origin;
  let issuer;
  try { origin = parseServerOrigin(env.RP_ORIGIN).origin; } catch { fail('RP_ORIGIN must be an exact https origin'); }
  try { issuer = parseServerOrigin(env.OIDC_ISSUER).origin; } catch { fail('OIDC_ISSUER must be an exact https origin'); }

  const redirectUri = env.OIDC_REDIRECT_URI;
  let redirect;
  try { redirect = new URL(redirectUri); } catch { fail('OIDC_REDIRECT_URI is not a URL'); }
  if (redirect.origin !== origin || redirect.pathname !== '/auth/callback' || redirect.search || redirect.hash) fail('OIDC_REDIRECT_URI must be RP_ORIGIN + /auth/callback');

  const clientId = env.OIDC_CLIENT_ID;
  if (!/^[A-Za-z0-9_-]{5,160}$/u.test(clientId ?? '')) fail('OIDC_CLIENT_ID is missing or malformed');
  const clientSecret = secret(env, 'OIDC_CLIENT_SECRET');
  if (clientSecret.length < 16) fail('OIDC_CLIENT_SECRET is missing or too short');
  const keyHex = secret(env, 'RP_ENCRYPTION_KEY_HEX');
  if (!/^[a-fA-F0-9]{64}$/u.test(keyHex)) fail('RP_ENCRYPTION_KEY_HEX must be 64 hex characters');

  const host = env.RP_DB_HOST;
  const password = secret(env, 'RP_DB_PASSWORD');
  if (!host || !env.RP_DB_NAME || !env.RP_DB_USER || !password) fail('RP_DB_HOST, RP_DB_NAME, RP_DB_USER and RP_DB_PASSWORD are required');
  const caFile = env.RP_DATABASE_SSL_CA_FILE;
  if (!PLAINTEXT_HOSTS.has(host) && !caFile) fail('a database outside the internal network needs RP_DATABASE_SSL_CA_FILE');

  const port = env.PORT === undefined ? 3100 : Number(env.PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) fail('PORT is not a valid port');

  return {
    origin,
    issuer,
    redirectUri,
    clientId,
    clientSecret,
    key: Buffer.from(keyHex, 'hex'),
    port,
    revokeOnLogout: env.RP_REVOKE_ON_LOGOUT !== 'false',
    database: {
      host,
      port: env.RP_DB_PORT ? Number(env.RP_DB_PORT) : 5432,
      database: env.RP_DB_NAME,
      user: env.RP_DB_USER,
      password,
      max: 5,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 10_000,
      ...(caFile && !PLAINTEXT_HOSTS.has(host) ? { ssl: { ca: readFileSync(caFile), rejectUnauthorized: true } } : {}),
    },
    ...(env.RP_ACCESS_CLIENT_ID !== undefined || env.RP_ACCESS_CLIENT_SECRET !== undefined
      ? { cloudflareAccess: { clientId: env.RP_ACCESS_CLIENT_ID, clientSecret: env.RP_ACCESS_CLIENT_SECRET } }
      : {}),
  };
}
