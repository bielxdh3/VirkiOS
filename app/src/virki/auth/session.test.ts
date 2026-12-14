import { describe, expect, it, vi } from 'vitest';
import { fetchSessionState } from './session';

const answer = (status: number, body: unknown) => vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));

describe('fetchSessionState', () => {
  it('asks the same-origin sign-in service, without caching or cross-site credentials', async () => {
    const fetchFn = answer(200, { signedIn: true });
    await fetchSessionState(fetchFn as never, '/');
    expect(fetchFn).toHaveBeenCalledWith('/auth/session', { credentials: 'same-origin', cache: 'no-store' });
  });

  it('is signed in only for an explicit signedIn: true', async () => {
    expect(await fetchSessionState(answer(200, { signedIn: true }) as never, '/')).toBe('signedIn');
    for (const body of [{ signedIn: false }, {}, { signedIn: 'true' }, { signedIn: 1 }, null, []]) {
      expect(await fetchSessionState(answer(200, body) as never, '/')).toBe('anonymous');
    }
  });

  it('is unavailable, never signed in, when the service is down, off, rate limited or unreachable', async () => {
    for (const status of [400, 429, 500, 502, 503]) {
      expect(await fetchSessionState(answer(status, { error: { code: 'AUTH_UNAVAILABLE' } }) as never, '/')).toBe('unavailable');
    }
    expect(await fetchSessionState((async () => { throw new TypeError('network'); }) as never, '/')).toBe('unavailable');
    expect(await fetchSessionState((async () => new Response('<html>', { status: 200 })) as never, '/')).toBe('unavailable');
  });

  it('honours the deployment base path', async () => {
    const fetchFn = answer(200, { signedIn: false });
    await fetchSessionState(fetchFn as never, '/util/');
    expect(fetchFn.mock.calls[0]?.[0]).toBe('/util/auth/session');
  });
});
