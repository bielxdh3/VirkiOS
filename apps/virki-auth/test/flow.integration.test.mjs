// Full sign-in flow against a LOCAL MOCK ISSUER (discovery, JWKS, token, revocation answered in-process, ES256 signed
// ID tokens) and a REAL PostgreSQL. Runs only when RP_TEST_DB_HOST is set (CI starts a postgres service for it).
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { test } from 'node:test';
import pg from 'pg';
import { createVirkiOidcClient, randomRpSessionId } from '../sdk/dist/index.js';
import { EncryptedPostgresTransactionStore } from '../sdk/dist/postgres-store.js';
import { runCleanup } from '../src/cleanup.mjs';
import { applySchema } from '../src/schema.mjs';
import { PREAUTH_COOKIE, SESSION_COOKIE, hashId, sessionCryptoKey } from '../src/security.mjs';
import { createRpHandler } from '../src/server.mjs';

const host = process.env.RP_TEST_DB_HOST;
const ISSUER = 'https://portal.example.test';
const ORIGIN = 'https://util.example.test';
const CLIENT_ID = 'virkios_flow_client';
const CLIENT_SECRET = 'flow-client-secret-0123456789';
const ACCESS_TOKEN = 'flow-access-token-SENTINEL';
const POST = { origin: ORIGIN, 'content-type': 'application/x-www-form-urlencoded', 'sec-fetch-site': 'same-origin' };

function mockIssuer() {
  const keys = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const jwk = { ...keys.publicKey.export({ format: 'jwk' }), kid: 'mock-k1', use: 'sig', alg: 'ES256' };
  const state = { nonce: '', grant: true, revoked: [] };
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
  const handle = async (request) => {
    const path = new URL(request.url).pathname;
    if (path === '/.well-known/openid-configuration') {
      return json({ issuer: ISSUER, authorization_endpoint: `${ISSUER}/auth`, token_endpoint: `${ISSUER}/token`, jwks_uri: `${ISSUER}/jwks`, revocation_endpoint: `${ISSUER}/token/revocation`, response_types_supported: ['code'], id_token_signing_alg_values_supported: ['ES256'], token_endpoint_auth_methods_supported: ['client_secret_basic'], code_challenge_methods_supported: ['S256'] });
    }
    if (path === '/jwks') return json({ keys: [jwk] });
    if (path === '/token/revocation') { state.revoked.push(new URLSearchParams(await request.text()).get('token')); return new Response(null, { status: 200 }); }
    if (path === '/token') {
      const now = Math.floor(Date.now() / 1000);
      const header = { alg: 'ES256', typ: 'JWT', kid: 'mock-k1' };
      const payload = { iss: ISSUER, sub: 'virki-user-1', aud: CLIENT_ID, nonce: state.nonce, iat: now, exp: now + 300, auth_time: now, amr: ['pwd', 'otp', 'mfa'], acr: 'urn:virki:loa:2' };
      const data = `${Buffer.from(JSON.stringify(header)).toString('base64url')}.${Buffer.from(JSON.stringify(payload)).toString('base64url')}`;
      const signature = sign('sha256', Buffer.from(data), { key: keys.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
      return json({ access_token: ACCESS_TOKEN, id_token: `${data}.${signature}`, token_type: 'Bearer', expires_in: 300 });
    }
    return new Response('not found', { status: 404 });
  };
  return { state, handle };
}

function requester(handler) {
  return async (method, path, headers = {}, body) => {
    const result = { status: 0, headers: {}, body: '' };
    const res = {
      setHeader(k, v) { result.headers[k.toLowerCase()] = v; },
      writeHead(status, hs = {}) { result.status = status; for (const [k, v] of Object.entries(hs)) this.setHeader(k, v); },
      end(text = '') { result.body = text; },
    };
    const req = { method, url: path, headers: { host: 'util.example.test', 'x-virki-proto': 'https', ...headers }, socket: { remoteAddress: '10.0.0.1' } };
    if (body !== undefined) req[Symbol.asyncIterator] = async function* () { yield Buffer.from(body); };
    await handler(req, res);
    return result;
  };
}

const cookieOf = (response, name) => response.headers['set-cookie']?.find((value) => value.startsWith(`${name}=`))?.split(';')[0];

test('sign-in through Virki, session, verify, denied grant, replay, logout and cleanup', { skip: host ? false : 'set RP_TEST_DB_HOST (and RP_TEST_DB_PASSWORD) to run' }, async () => {
  const pool = new pg.Pool({ host, port: 5432, database: process.env.RP_TEST_DB_NAME ?? 'postgres', user: process.env.RP_TEST_DB_USER ?? 'postgres', password: process.env.RP_TEST_DB_PASSWORD, max: 4 });
  const issuer = mockIssuer();
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);
    return new URL(request.url).origin === ISSUER ? issuer.handle(request) : realFetch(input, init);
  };
  try {
    await applySchema(pool);
    await applySchema(pool); // idempotent
    await pool.query('TRUNCATE "VirkiOidcLoginFlow", "VirkiRpPreauth", "VirkiRpSession"');
    const key = Buffer.alloc(32, 7);
    const oidc = await createVirkiOidcClient({ issuer: ISSUER, clientId: CLIENT_ID, clientSecret: CLIENT_SECRET, redirectUri: `${ORIGIN}/auth/callback`, store: new EncryptedPostgresTransactionStore(pool, key) });
    const request = requester(createRpHandler({ oidc, db: pool, origin: ORIGIN, issuer: ISSUER, sessionKey: sessionCryptoKey(key), generateId: randomRpSessionId }));

    // 1. anonymous
    assert.deepEqual(JSON.parse((await request('GET', '/auth/session')).body), { signedIn: false });
    assert.equal((await request('GET', '/auth/verify')).status, 401);

    // 2. start sign-in from a locked tool page
    const login = await request('POST', '/auth/login', POST, 'return_to=%2Febook-converter');
    assert.equal(login.status, 303);
    const authorization = new URL(login.headers.location);
    assert.equal(authorization.origin + authorization.pathname, `${ISSUER}/auth`);
    assert.equal(authorization.searchParams.get('code_challenge_method'), 'S256');
    assert.equal(authorization.searchParams.get('client_id'), CLIENT_ID);
    assert.equal(authorization.searchParams.get('redirect_uri'), `${ORIGIN}/auth/callback`);
    issuer.state.nonce = authorization.searchParams.get('nonce');
    const cookies = [cookieOf(login, PREAUTH_COOKIE), cookieOf(login, '__Host-virki-rp-return')].join('; ');

    // 3. the ADMIN has NOT granted this user in the Virki Hub: the issuer sends back an error, nobody is signed in
    const denied = await request('GET', `/auth/callback?error=access_denied&state=${authorization.searchParams.get('state')}`, { cookie: cookies });
    assert.equal(denied.status, 303);
    assert.equal(denied.headers.location, '/ebook-converter?login=denied');
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM "VirkiRpSession"')).rows[0].n, 0);

    // 4. a granted user: fresh flow, callback with a code
    const login2 = await request('POST', '/auth/login', POST, 'return_to=%2Febook-converter');
    const auth2 = new URL(login2.headers.location);
    issuer.state.nonce = auth2.searchParams.get('nonce');
    const cookies2 = [cookieOf(login2, PREAUTH_COOKIE), cookieOf(login2, '__Host-virki-rp-return')].join('; ');
    const callbackUrl = `/auth/callback?code=mock-code&state=${auth2.searchParams.get('state')}`;
    const callback = await request('GET', callbackUrl, { cookie: cookies2 });
    assert.equal(callback.status, 303);
    assert.equal(callback.headers.location, '/ebook-converter');
    const session = cookieOf(callback, SESSION_COOKIE);
    assert.ok(session);

    // 5. replaying the same callback does nothing
    assert.equal((await request('GET', callbackUrl, { cookie: cookies2 })).status, 400);

    // 6. the session is live, and nothing sensitive is stored or sent in clear
    assert.deepEqual(JSON.parse((await request('GET', '/auth/session', { cookie: session })).body), { signedIn: true });
    const verify = await request('GET', '/auth/verify', { cookie: session });
    assert.equal(verify.status, 204);
    assert.equal(verify.headers['x-virki-subject'], 'virki-user-1');
    const rows = (await pool.query('SELECT "subject", "tokenCiphertext", "expiresAt", "expiresAt" - clock_timestamp() AS left FROM "VirkiRpSession"')).rows;
    assert.equal(rows.length, 1);
    assert.equal(rows[0].subject, 'virki-user-1');
    assert.ok(!rows[0].tokenCiphertext.includes(ACCESS_TOKEN));
    assert.ok(rows[0].left.hours >= 7, 'the session lasts about 8 hours');
    assert.doesNotMatch(JSON.stringify(callback) + JSON.stringify(verify), new RegExp(`${ACCESS_TOKEN}|${CLIENT_SECRET}`));

    // 7. logout revokes upstream and kills the session
    const logout = await request('POST', '/auth/logout', { ...POST, cookie: session });
    assert.equal(logout.status, 303);
    assert.deepEqual(issuer.state.revoked, [ACCESS_TOKEN]);
    assert.equal((await request('GET', '/auth/verify', { cookie: session })).status, 401);

    // 8. housekeeping removes only expired rows
    await pool.query(`INSERT INTO "VirkiRpSession" ("idHash","issuer","subject","tokenCiphertext","expiresAt") VALUES ($1,$2,'old','x', clock_timestamp() - interval '1 minute'), ($3,$2,'live','x', clock_timestamp() + interval '1 hour')`, [hashId('a'), ISSUER, hashId('b')]);
    await pool.query(`INSERT INTO "VirkiRpPreauth" ("bindingHash","expiresAt") VALUES ($1, clock_timestamp() - interval '1 minute')`, [hashId('c')]);
    const removed = await runCleanup(pool);
    assert.equal(removed.sessions, 1);
    assert.equal(removed.preauth, 1);
    assert.deepEqual((await pool.query('SELECT "subject" FROM "VirkiRpSession"')).rows, [{ subject: 'live' }]);
  } finally {
    globalThis.fetch = realFetch;
    await pool.end();
  }
});
