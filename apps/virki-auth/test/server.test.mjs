import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { createRpHandler } from '../src/server.mjs';
import { PREAUTH_COOKIE, SESSION_COOKIE, encryptToken, hashId, randomId } from '../src/security.mjs';

const ORIGIN = 'https://rp.example.test';
const ISSUER = 'https://portal.example.test';
const OIDC_SENTINEL = 'never-emitted-fixture-value';
const POST = { origin: ORIGIN, 'content-type': 'application/x-www-form-urlencoded', 'sec-fetch-site': 'same-origin' };

function fixture({ failInsert = false, failRevoke = false } = {}) {
  const sessions = new Map();
  const preauth = new Map();
  const events = { login: [], callbacks: [], revoked: [], sql: [] };
  const redeemed = new Set();
  const db = {
    async query(sql, params = []) {
      events.sql.push(sql);
      if (sql.startsWith('INSERT INTO "VirkiRpPreauth"')) {
        preauth.set(params[0], params[1]);
        return { rows: [] };
      }
      if (sql.includes('DELETE FROM "VirkiRpPreauth"')) {
        const entry = preauth.get(params[0]);
        preauth.delete(params[0]);
        return { rows: entry ? [{ expiresAt: entry, bindingHash: params[0] }] : [] };
      }
      if (sql.startsWith('SELECT "subject"')) {
        const entry = sessions.get(params[0]);
        return { rows: entry?.issuer === params[1] ? [{ subject: entry.subject }] : [] };
      }
      if (sql.startsWith('SELECT "idHash"')) {
        const entry = sessions.get(params[0]);
        return { rows: entry?.issuer === params[1] ? [{ idHash: params[0] }] : [] };
      }
      if (sql.startsWith('DELETE FROM "VirkiRpSession"') || sql.startsWith('WITH consumed AS (DELETE FROM "VirkiRpSession"')) {
        const removed = sessions.get(params[0]);
        if (removed?.issuer === params[1]) sessions.delete(params[0]);
        return { rows: removed?.issuer === params[1] ? [{ ciphertext: removed.ciphertext, idHash: params[0] }] : [] };
      }
      if (sql.startsWith('INSERT INTO "VirkiRpSession"')) {
        if (failInsert) throw new Error('simulated DB write failure with sensitive material');
        // Physical PostgreSQL has issuer TEXT NOT NULL; this assertion must
        // reject undefined instead of allowing a fake DB to mask a broken login.
        assert.equal(params[1], ISSUER);
        sessions.set(params[0], { issuer: params[1], subject: params[2], ciphertext: params[3] });
        return { rows: [] };
      }
      if (['BEGIN', 'COMMIT', 'ROLLBACK', 'SELECT 1'].includes(sql)) return { rows: [] };
      throw new Error('Unexpected test SQL');
    },
    async connect() { return { query: db.query, release() {} }; }
  };
  const oidc = {
    clientSecret: OIDC_SENTINEL,
    async beginLogin(binding) {
      events.login.push(binding);
      return { url: new URL('https://portal.example.test/auth?state=valid-state&code_challenge=stub') };
    },
    async completeCallback(url, binding) {
      events.callbacks.push({ url, binding });
      if (url.searchParams.has('error')) throw new Error('issuer refused the sign-in'); // like the real SDK
      if (binding !== events.login.at(-1) || url.searchParams.get('state') !== 'valid-state' || redeemed.has('valid-state')) throw new Error('state replay');
      redeemed.add('valid-state');
      // The real SDK validates issuer internally and exposes only mapped claims.
      return {
        identity: {
          sub: '<script>bad()</script>',
          amr: ['webauthn'],
          acr: 'urn:virki:loa:1',
          email: 'private@example.test'
        },
        serverOnly: { accessToken: 'sensitive-access-token' }
      };
    },
    async revokeAccessToken(token) {
      events.revoked.push(token);
      if (failRevoke) throw new Error('simulated token endpoint failure with sensitive material');
    }
  };
  const sessionKey = randomBytes(32);
  const handler = createRpHandler({ oidc, db, origin: ORIGIN, issuer: ISSUER, sessionKey });
  const request = async (method, path, headers = {}, encrypted = true, bodyStream = undefined) => {
    const result = { status: 0, headers: {}, body: '' };
    const res = {
      setHeader(k, v) { result.headers[k.toLowerCase()] = v; },
      writeHead(status, hs = {}) { result.status = status; for (const [k, v] of Object.entries(hs)) this.setHeader(k, v); },
      end(body = '') { result.body = body; }
    };
    await handler({ method, url: path, headers: { host: 'rp.example.test', 'x-virki-proto': encrypted ? 'https' : 'http', ...headers }, socket: { remoteAddress: '127.0.0.1' }, ...(bodyStream ? { [Symbol.asyncIterator]: () => bodyStream[Symbol.asyncIterator]() } : {}) }, res);
    return result;
  };
  return { request, sessions, preauth, events, db, sessionKey };
}

function cookieValue(response, name) {
  const header = response.headers['set-cookie'];
  const line = header?.find(value => value.startsWith(`${name}=`));
  return line?.split(';')[0];
}

function assertIssuedCookie(response, name, maxAge) {
  const header = response.headers['set-cookie']?.find(value => value.startsWith(`${name}=`));
  assert.ok(header, `${name} must be issued`);
  const attributes = header.split(';').slice(1).map(value => value.trim());
  for (const attribute of ['Path=/', 'Secure', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAge}`]) {
    assert.ok(attributes.includes(attribute), `${name} must include ${attribute}`);
  }
  assert.equal(attributes.some(attribute => attribute.toLowerCase().startsWith('domain=')), false,
    `${name} must remain host-only`);
  return header;
}

function assertNoSecrets(response) {
  const serialized = JSON.stringify(response);
  for (const secret of [OIDC_SENTINEL, 'sensitive-access-token']) {
    assert.ok(!serialized.includes(secret), `Response must not expose ${secret}`);
  }
}

test('CSRF, method, TLS and Host are checked before issuing any binding', async () => {
  const { request, events } = fixture();
  assert.equal((await request('GET', '/auth/login')).status, 405);
  assert.equal((await request('POST', '/auth/login', { ...POST, origin: 'https://evil.example.test' })).status, 403);
  assert.equal((await request('POST', '/auth/login', { ...POST, 'sec-fetch-site': 'cross-site' })).status, 403);
  assert.equal((await request('POST', '/auth/login', POST, false)).status, 400);
  assert.equal((await request('POST', '/auth/login', { ...POST, host: 'evil.example.test' })).status, 400);
  assert.equal(events.login.length, 0);
});

test('RP accepts only an exact configured HTTPS issuer and never browser-provided issuer values', () => {
  const oidc = { beginLogin: async () => {}, completeCallback: async () => {} };
  const db = { connect: async () => {}, query: async () => {} };
  for (const issuer of [undefined, 'http://portal.example.test', 'https://portal.example.test/other', 'https://portal.example.test?client=evil', 'https://attacker@portal.example.test']) {
    assert.throws(() => createRpHandler({ oidc, db, origin: ORIGIN, issuer, sessionKey: randomBytes(32) }));
  }
});

test('the RP login form permits only its configured issuer as a cross-origin form target', async () => {
  const { request } = fixture();
  const page = await request('GET', '/auth/session');
  assert.equal(page.status, 200);
  assert.equal(page.headers['referrer-policy'], 'no-referrer');
  assert.equal(
    page.headers['content-security-policy'],
    "default-src 'none'; form-action 'self' https://portal.example.test; base-uri 'none'; frame-ancestors 'none'"
  );
  const started = await request('POST', '/auth/login', POST);
  assert.equal(started.status, 303);
  assert.equal(started.headers['content-security-policy'], page.headers['content-security-policy']);
  assert.equal(new URL(started.headers.location).origin, ISSUER);
});

// This documented-route flow carries forward app.test.mjs coverage: it uses
// POST /auth/login, GET /auth/callback and the signed-in flag at /auth/session.
test('documented RP routes preserve the legacy cookie and identity boundary through logout', async () => {
  const { request, events, sessions } = fixture();
  const previous = randomId();
  sessions.set(hashId(previous), { issuer: ISSUER, subject: 'stale old account', ciphertext: '' });
  const login = await request('POST', '/auth/login', POST);
  assert.equal(login.status, 303);
  assert.ok(login.headers.location.startsWith('https://portal.example.test/auth?'));
  const bindingHeader = assertIssuedCookie(login, PREAUTH_COOKIE, 600);
  const binding = cookieValue(login, PREAUTH_COOKIE);
  assert.ok(binding);
  assert.equal(login.headers['cache-control'], 'no-store');
  assert.equal(login.headers['referrer-policy'], 'no-referrer');
  assertNoSecrets(login);

  const callback = await request('GET', '/auth/callback?state=valid-state&code=single-use-code', { cookie: `${binding}; ${SESSION_COOKIE}=${previous}` });
  assert.equal(callback.status, 303);
  assert.equal(callback.headers.location, '/');
  assert.ok(!JSON.stringify(callback.headers).includes(bindingHeader.split(';')[0]));
  assertIssuedCookie(callback, SESSION_COOKIE, 28800);
  const newCookie = cookieValue(callback, SESSION_COOKIE);
  assert.ok(newCookie);
  assert.notEqual(newCookie, `${SESSION_COOKIE}=${previous}`);
  assert.ok(callback.headers['set-cookie'].some(v => v.startsWith(`${PREAUTH_COOKIE}=`) && v.includes('Max-Age=0')));
  assert.equal(sessions.has(hashId(previous)), false);
  assert.equal(sessions.size, 1);
  assert.equal(events.callbacks.length, 1);
  assertNoSecrets(callback);

  const page = await request('GET', '/auth/session', { cookie: newCookie });
  assert.equal(page.status, 200);
  assert.deepEqual(JSON.parse(page.body), { signedIn: true });
  for (const claim of ['bad()', 'webauthn', 'urn:virki:loa:1', 'private@example.test']) {
    assert.ok(!page.body.includes(claim), `session answer must not expose ${claim}`);
  }
  assertNoSecrets(page);
  assert.equal((await request('POST', '/auth/logout', { ...POST, origin: 'https://evil.example.test', cookie: newCookie })).status, 403);
  const staleLogout = await request('POST', '/auth/logout', { ...POST, cookie: `${SESSION_COOKIE}=${previous}` });
  assert.equal(staleLogout.status, 409, 'Rotated predecessor cannot report successful signout');
  assert.equal(staleLogout.headers['set-cookie'], undefined);
  assert.equal(sessions.size, 1);
  const logout = await request('POST', '/auth/logout', { ...POST, cookie: newCookie });
  assert.equal(logout.status, 303);
  assert.ok(logout.headers['set-cookie'].some(value => value.startsWith(`${SESSION_COOKIE}=`) && value.includes('Max-Age=0')));
  assert.equal(sessions.size, 0);
  assert.deepEqual(events.revoked, ['sensitive-access-token']);
  assertNoSecrets(logout);
  assert.deepEqual(JSON.parse((await request('GET', '/auth/session', { cookie: newCookie })).body), { signedIn: false });
});

test('wrong/missing/duplicate cookie and duplicate state deny callback; replay blocked', async () => {
  const { request, events, sessions } = fixture();
  const login = await request('POST', '/auth/login', POST);
  const binding = cookieValue(login, PREAUTH_COOKIE);
  const path = '/auth/callback?state=valid-state&code=code';
  for (const headers of [
    {},
    { cookie: `${PREAUTH_COOKIE}=${randomId()}` },
    { cookie: `${binding}; ${binding}` }
  ]) assert.equal((await request('GET', path, headers)).status, 400);
  assert.equal((await request('GET', `${path}&state=valid-state`, { cookie: binding })).status, 400);
  assert.equal((await request('GET', `${path}&code=second`, { cookie: binding })).status, 400);
  // The wrong-browser attempt reaches the SDK and is denied there. Malformed
  // duplicate query/cookie cases are rejected before any SDK call.
  assert.equal(events.callbacks.length, 1);
  assert.equal((await request('GET', path, { cookie: binding })).status, 303);
  assert.equal((await request('GET', path, { cookie: binding })).status, 400);
  assert.equal(sessions.size, 1);
});

test('session insert failure rolls back and never issues a session cookie', async () => {
  const { request, events, sessions } = fixture({ failInsert: true });
  const login = await request('POST', '/auth/login', POST);
  const binding = cookieValue(login, PREAUTH_COOKIE);
  const response = await request('GET', '/auth/callback?state=valid-state&code=code', { cookie: binding });
  assert.equal(response.status, 503);
  assert.equal(response.headers['set-cookie'], undefined);
  assert.equal(response.body, 'RP unavailable.');
  assert.equal(sessions.size, 0);
  assert.ok(events.sql.includes('ROLLBACK'));
  assert.ok(!JSON.stringify(response).includes('sensitive material'));
});

test('old session cookie with no live DB predecessor cannot create a successor', async () => {
  const { request, sessions, events } = fixture();
  const login = await request('POST', '/auth/login', POST);
  const binding = cookieValue(login, PREAUTH_COOKIE);
  const unknownSession = `${SESSION_COOKIE}=${randomId()}`;
  const callback = await request('GET', '/auth/callback?state=valid-state&code=code',
    { cookie: `${binding}; ${unknownSession}` });
  assert.equal(callback.status, 503);
  assert.equal(callback.headers['set-cookie'], undefined);
  assert.equal(sessions.size, 0);
  assert.ok(events.sql.includes('ROLLBACK'));
});

test('upstream token revocation failure cannot restore a locally deleted RP session', async () => {
  const { request, sessions, events } = fixture({ failRevoke: true });
  const login = await request('POST', '/auth/login', POST);
  const signedIn = await request('GET', '/auth/callback?state=valid-state&code=code', { cookie: cookieValue(login, PREAUTH_COOKIE) });
  const session = cookieValue(signedIn, SESSION_COOKIE);
  assert.equal(sessions.size, 1);
  const logout = await request('POST', '/auth/logout', { ...POST, cookie: session });
  assert.equal(logout.status, 303);
  assert.equal(sessions.size, 0);
  assert.equal(events.revoked.length, 1);
  assert.ok(!JSON.stringify(logout).includes('sensitive material'));
});

test('logout during pending anonymous callback fences session creation', async () => {
  const { request, sessions, db } = fixture();
  const login = await request('POST', '/auth/login', POST);
  const binding = cookieValue(login, PREAUTH_COOKIE);
  assert.ok(binding);
  let entering;
  const entered = new Promise(resolve => { entering = resolve; });
  let resume;
  const held = new Promise(resolve => { resume = resolve; });
  const actualConnect = db.connect;
  let delayed = false;
  db.connect = async () => {
    if (!delayed) { delayed = true; entering(); await held; }
    return actualConnect();
  };
  const callback = request('GET', '/auth/callback?state=valid-state&code=code', { cookie: binding });
  await entered;
  const logout = await request('POST', '/auth/logout', { ...POST, cookie: binding });
  assert.equal(logout.status, 409, 'Anonymous logout cannot claim all in-flight logins were cancelled');
  assert.equal(logout.headers['set-cookie'], undefined);
  resume();
  const returned = await callback;
  assert.equal(returned.status, 503, 'Cancelled pending login cannot mint a new session');
  assert.equal(returned.headers['set-cookie'], undefined);
  assert.equal(sessions.size, 0);
});

test('cookie-less logout cannot falsely confirm sign-out while another callback may be in flight', async () => {
  const { request } = fixture();
  const response = await request('POST', '/auth/logout', POST);
  assert.equal(response.status, 409);
  assert.equal(response.headers['set-cookie'], undefined);
});

test('explicit login recovers a revoked RP cookie without claiming successful logout', async () => {
  const { request, sessions } = fixture();
  const previous = randomId();
  const former = `${SESSION_COOKIE}=${previous}`;
  const page = await request('GET', '/auth/session', { cookie: former });
  assert.deepEqual(JSON.parse(page.body), { signedIn: false });
  const deniedLogout = await request('POST', '/auth/logout', { ...POST, cookie: former });
  assert.equal(deniedLogout.status, 409);
  assert.equal(deniedLogout.headers['set-cookie'], undefined);
  const login = await request('POST', '/auth/login', { ...POST, cookie: former });
  assert.equal(login.status, 303);
  assert.ok(login.headers['set-cookie'].some(value => value.startsWith(`${SESSION_COOKIE}=`) && value.includes('Max-Age=0')),
    'Explicit login must tell browser to discard an already-revoked RP cookie');
  const binding = cookieValue(login, PREAUTH_COOKIE);
  assert.ok(binding);
  const signedIn = await request('GET', '/auth/callback?state=valid-state&code=code', { cookie: binding });
  assert.equal(signedIn.status, 303, 'Fresh browser binding must complete without a revoked predecessor');
  assert.equal(sessions.size, 1);
});

test('login with a still-live RP cookie preserves it for atomic rotation', async () => {
  const { request, sessions } = fixture();
  const previous = randomId();
  sessions.set(hashId(previous), { issuer: ISSUER, subject: 'previous', ciphertext: '' });
  const login = await request('POST', '/auth/login', { ...POST, cookie: `${SESSION_COOKIE}=${previous}` });
  assert.equal(login.status, 303);
  assert.equal(login.headers['set-cookie'].some(value => value.startsWith(`${SESSION_COOKIE}=`)), false,
    'Live predecessor may only be replaced atomically during callback');
  const callback = await request('GET', '/auth/callback?state=valid-state&code=code',
    { cookie: `${cookieValue(login, PREAUTH_COOKIE)}; ${SESSION_COOKIE}=${previous}` });
  assert.equal(callback.status, 303);
  assert.equal(sessions.has(hashId(previous)), false);
  assert.equal(sessions.size, 1);
});

test('stale-cookie recovery fails closed without database authority', async () => {
  const { request, db, events } = fixture();
  const original = db.query;
  db.query = async (sql, ...args) => {
    if (sql.startsWith('SELECT "idHash"')) throw new Error('synthetic private database unavailable');
    return original(sql, ...args);
  };
  const result = await request('POST', '/auth/login',
    { ...POST, cookie: `${SESSION_COOKIE}=${randomId()}` });
  assert.equal(result.status, 503);
  assert.equal(result.headers['set-cookie'], undefined);
  assert.equal(events.login.length, 0, 'Do not create an auth flow when session authority is inaccessible');
  assert.ok(!JSON.stringify(result).includes('synthetic private database unavailable'));
});

test('switching configured issuer never authenticates a previous issuer session or rotates its cookie', async () => {
  const { request, sessions } = fixture();
  const previous = randomId();
  const formerCookie = `${SESSION_COOKIE}=${previous}`;
  sessions.set(hashId(previous), {
    issuer: 'https://old-issuer.example.test', subject: 'old-issuer-sub', ciphertext: ''
  });
  const page = await request('GET', '/auth/session', { cookie: formerCookie });
  assert.deepEqual(JSON.parse(page.body), { signedIn: false },
    'An identity verified by a prior configured issuer must not be accepted as the new issuer');
  const restarted = await request('POST', '/auth/login', { ...POST, cookie: formerCookie });
  assert.equal(restarted.status, 303);
  assert.ok(restarted.headers['set-cookie'].some(v =>
    v.startsWith(`${SESSION_COOKIE}=`) && v.includes('Max-Age=0')),
  'Explicit sign-in after issuer change must retire browser cookie from the old issuer');
  const preauth = cookieValue(restarted, PREAUTH_COOKIE);
  assert.ok(preauth);
  const verified = await request('GET', '/auth/callback?state=valid-state&code=code', { cookie: preauth });
  assert.equal(verified.status, 303);
  assert.equal(sessions.has(hashId(previous)), true, 'Do not silently delete legacy issuer sessions');
  assert.equal(sessions.size, 2, 'New issuer must issue an independent new session');
});

test('logout cannot forward a previous issuer access token to the new issuer revocation endpoint', async () => {
  const { request, sessions, events, sessionKey } = fixture();
  const previous = randomId();
  sessions.set(hashId(previous), {
    issuer: 'https://old-issuer.example.test', subject: 'old-account',
    ciphertext: encryptToken('synthetic-OLD-issuer-access-token', sessionKey, hashId(previous))
  });
  const result = await request('POST', '/auth/logout', { ...POST, cookie: `${SESSION_COOKIE}=${previous}` });
  assert.equal(result.status, 409, 'A foreign-issuer RP session cannot be revoked under the new issuer identity');
  assert.equal(result.headers['set-cookie'], undefined);
  assert.deepEqual(events.revoked, [], 'A token from issuer A must never reach configured issuer B');
  assert.equal(sessions.has(hashId(previous)), true, 'Do not silently alter a session belonging to another issuer');
});

test('callback cannot consume a predecessor session minted by a different issuer', async () => {
  const { request, sessions } = fixture();
  const previous = randomId();
  sessions.set(hashId(previous), {
    issuer: 'https://old-issuer.example.test', subject: 'old-account', ciphertext: ''
  });
  const started = await request('POST', '/auth/login', POST);
  assert.equal(started.status, 303);
  const reply = await request('GET', '/auth/callback?state=valid-state&code=code',
    { cookie: `${cookieValue(started, PREAUTH_COOKIE)}; ${SESSION_COOKIE}=${previous}` });
  assert.equal(reply.status, 503, 'A different issuer must not rotate an old issuer session');
  assert.equal(reply.headers['set-cookie'], undefined);
  assert.equal(sessions.has(hashId(previous)), true);
  assert.equal(sessions.size, 1);
});

// ---- Virki OS additions: JSON session, nginx auth_request, health, return path, caller address ----
async function signedIn(extra = {}) {
  const f = fixture();
  const login = await f.request('POST', '/auth/login', { ...POST, ...extra });
  const binding = cookieValue(login, PREAUTH_COOKIE);
  const callback = await f.request('GET', '/auth/callback?state=valid-state&code=single-use-code', { cookie: [binding, cookieValue(login, '__Host-virki-rp-return')].filter(Boolean).join('; ') });
  return { ...f, login, callback, cookie: cookieValue(callback, SESSION_COOKIE) };
}

test('/auth/verify answers nginx auth_request: 204 for a live session, 401 otherwise, never any body', async () => {
  const { request, cookie } = await signedIn();
  const ok = await request('GET', '/auth/verify', { cookie });
  assert.equal(ok.status, 204);
  assert.equal(ok.body, '');
  assert.equal(ok.headers['x-virki-subject'], '<script>bad()</script>');
  assert.equal((await request('GET', '/auth/verify')).status, 401);
  assert.equal((await request('GET', '/auth/verify', { cookie: `${SESSION_COOKIE}=${randomId()}` })).status, 401);
  assert.equal((await request('GET', '/auth/verify?x=1', { cookie })).status, 404);
  assert.equal((await request('POST', '/auth/verify', { ...POST, cookie })).status, 404);
});

test('/auth/session tells the SPA only whether someone is signed in', async () => {
  const { request, cookie } = await signedIn();
  const out = await request('GET', '/auth/session');
  assert.deepEqual(JSON.parse(out.body), { signedIn: false });
  assert.equal(out.headers['content-type'], 'application/json; charset=utf-8');
  assert.equal(out.headers['cache-control'], 'no-store');
  assert.deepEqual(Object.keys(JSON.parse((await request('GET', '/auth/session', { cookie })).body)), ['signedIn']);
});

test('/auth/health pings the database and is served only over the internal HTTPS-marked path', async () => {
  const { request, events } = fixture();
  const ok = await request('GET', '/auth/health');
  assert.equal(ok.status, 200);
  assert.deepEqual(JSON.parse(ok.body), { status: 'ok' });
  assert.ok(events.sql.includes('SELECT 1'));
});

test('sign-in returns to the page that asked for it, and only to a same-origin path', async () => {
  const body = (path) => ({ ...POST });
  const f = await signedIn();
  assert.equal(f.callback.headers.location, '/');
  for (const [wanted, expected] of [['/ebook-converter', '/ebook-converter'], ['https://evil.example.test/', '/'], ['//evil.example.test', '/'], ['/auth/login', '/'], ['/a/../b', '/'], ['/x\\y', '/']]) {
    const { request } = fixture();
    const stream = (async function* () { yield Buffer.from(`return_to=${encodeURIComponent(wanted)}`); })();
    const login = await request('POST', '/auth/login', POST, true, stream);
    const binding = cookieValue(login, PREAUTH_COOKIE);
    const returnCookie = cookieValue(login, '__Host-virki-rp-return');
    const callback = await request('GET', '/auth/callback?state=valid-state&code=c', { cookie: [binding, returnCookie].filter(Boolean).join('; ') });
    assert.equal(callback.headers.location, expected, wanted);
    assert.ok(callback.headers['set-cookie'].some((v) => v.startsWith('__Host-virki-rp-return=') && v.includes('Max-Age=0')));
  }
  void body;
});

test('the rate limit counts the caller address nginx forwards, not the proxy', async () => {
  const { request } = fixture();
  for (let i = 0; i < 15; i += 1) assert.notEqual((await request('POST', '/auth/login', { ...POST, 'x-real-ip': '203.0.113.7' })).status, 429);
  assert.equal((await request('POST', '/auth/login', { ...POST, 'x-real-ip': '203.0.113.7' })).status, 429);
  assert.notEqual((await request('POST', '/auth/login', { ...POST, 'x-real-ip': '203.0.113.8' })).status, 429);
});

test('a request that nginx did not mark as HTTPS is rejected on every route', async () => {
  const { request } = fixture();
  for (const [method, path] of [['GET', '/auth/session'], ['GET', '/auth/verify'], ['POST', '/auth/login'], ['GET', '/auth/callback?state=x']]) {
    assert.equal((await request(method, path, POST, false)).status, 400, `${method} ${path}`);
  }
});

test('a refused sign-in (not granted in the Virki Hub) goes back to the page with a plain reason, and no session exists', async () => {
  for (const [params, reason] of [['error=access_denied', 'denied'], ['error=server_error', 'failed'], ['error=login_required', 'failed']]) {
    const { request, sessions } = fixture();
    const stream = (async function* () { yield Buffer.from('return_to=%2Febook-converter'); })();
    const login = await request('POST', '/auth/login', POST, true, stream);
    const cookie = [cookieValue(login, PREAUTH_COOKIE), cookieValue(login, '__Host-virki-rp-return')].join('; ');
    const back = await request('GET', `/auth/callback?state=valid-state&${params}`, { cookie });
    assert.equal(back.status, 303, params);
    assert.equal(back.headers.location, `/ebook-converter?login=${reason}`);
    assert.ok(back.headers['set-cookie'].some((v) => v.startsWith(`${PREAUTH_COOKIE}=`) && v.includes('Max-Age=0')));
    assert.equal(sessions.size, 0);
    assertNoSecrets(back);
  }
});

test('an error callback without the browser binding is still a plain failure', async () => {
  const { request } = fixture();
  const back = await request('GET', '/auth/callback?state=valid-state&error=access_denied');
  assert.equal(back.status, 400);
});
