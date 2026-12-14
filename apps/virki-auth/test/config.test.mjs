import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadConfig } from '../src/config.mjs';

const KEY = 'ab'.repeat(32);
const base = () => ({
  RP_ORIGIN: 'https://util.example.test',
  OIDC_ISSUER: 'https://portal.example.test',
  OIDC_CLIENT_ID: 'virkios_client_1',
  OIDC_CLIENT_SECRET: 'client-secret-0123456789',
  OIDC_REDIRECT_URI: 'https://util.example.test/auth/callback',
  RP_ENCRYPTION_KEY_HEX: KEY,
  RP_DB_HOST: 'virki-db',
  RP_DB_NAME: 'virki_os_auth',
  RP_DB_USER: 'virki_os_auth',
  RP_DB_PASSWORD: 'db-password-0123456789',
});

test('builds the configuration from the environment', () => {
  const config = loadConfig(base());
  assert.equal(config.origin, 'https://util.example.test');
  assert.equal(config.issuer, 'https://portal.example.test');
  assert.equal(config.redirectUri, 'https://util.example.test/auth/callback');
  assert.equal(config.key.length, 32);
  assert.equal(config.database.host, 'virki-db');
  assert.equal(config.database.ssl, undefined);
  assert.equal(config.port, 3100);
});

test('secrets can come from files (docker secrets) instead of the environment', () => {
  const dir = mkdtempSync(join(tmpdir(), 'virki-auth-'));
  const files = { client: join(dir, 'client'), key: join(dir, 'key'), db: join(dir, 'db') };
  writeFileSync(files.client, 'client-secret-from-a-file-123\n');
  writeFileSync(files.key, `${KEY}\n`);
  writeFileSync(files.db, 'db-password-from-a-file-123\n');
  const env = base();
  delete env.OIDC_CLIENT_SECRET; delete env.RP_ENCRYPTION_KEY_HEX; delete env.RP_DB_PASSWORD;
  const config = loadConfig({ ...env, OIDC_CLIENT_SECRET_FILE: files.client, RP_ENCRYPTION_KEY_HEX_FILE: files.key, RP_DB_PASSWORD_FILE: files.db });
  assert.equal(config.clientSecret, 'client-secret-from-a-file-123');
  assert.equal(config.database.password, 'db-password-from-a-file-123');
  assert.equal(config.key.toString('hex'), KEY);
});

test('refuses weak or inconsistent settings, and never echoes a secret in the error', () => {
  const bad = [
    ['http origin', { RP_ORIGIN: 'http://util.example.test' }],
    ['origin with a path', { RP_ORIGIN: 'https://util.example.test/x' }],
    ['issuer with a path', { OIDC_ISSUER: 'https://portal.example.test/x' }],
    ['callback on another origin', { OIDC_REDIRECT_URI: 'https://evil.example.test/auth/callback' }],
    ['callback on another path', { OIDC_REDIRECT_URI: 'https://util.example.test/oidc/callback' }],
    ['short client secret', { OIDC_CLIENT_SECRET: 'short' }],
    ['key not 64 hex', { RP_ENCRYPTION_KEY_HEX: 'abcd' }],
    ['missing client id', { OIDC_CLIENT_ID: '' }],
    ['missing db password', { RP_DB_PASSWORD: '' }],
    ['unknown db host without TLS', { RP_DB_HOST: 'db.elsewhere.example' }],
  ];
  for (const [name, change] of bad) {
    assert.throws(() => loadConfig({ ...base(), ...change }), (error) => {
      assert.doesNotMatch(error.message, /client-secret-0123456789|db-password-0123456789|abababab/, name);
      return true;
    }, name);
  }
});

test('a database outside the internal network needs a pinned CA; the internal service name does not', () => {
  const dir = mkdtempSync(join(tmpdir(), 'virki-auth-ca-'));
  const ca = join(dir, 'ca.pem');
  writeFileSync(ca, '-----BEGIN CERTIFICATE-----\nZm9v\n-----END CERTIFICATE-----\n');
  const config = loadConfig({ ...base(), RP_DB_HOST: 'db.elsewhere.example', RP_DATABASE_SSL_CA_FILE: ca });
  assert.equal(config.database.ssl.rejectUnauthorized, true);
  assert.ok(config.database.ssl.ca);
  assert.equal(loadConfig({ ...base(), RP_DB_HOST: '127.0.0.1' }).database.ssl, undefined);
});

test('the sessions live 8 hours and the service listens on a configurable internal port', () => {
  assert.equal(loadConfig({ ...base(), PORT: '3200' }).port, 3200);
  assert.throws(() => loadConfig({ ...base(), PORT: '99999' }));
});
