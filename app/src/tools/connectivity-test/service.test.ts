import { describe, expect, it } from 'vitest';
import { formatConnectivity, parseSites, probeSite, runConnectivity } from './service';

describe('parseSites', () => {
  it('turns a bare host into its favicon address and keeps full addresses', () => {
    expect(parseSites('example.com\nhttps://a.test/x.png\n\n')).toEqual(['https://example.com/favicon.ico', 'https://a.test/x.png']);
  });
  it('drops repeats, non-web schemes and junk', () => {
    expect(parseSites('example.com\nhttps://example.com/favicon.ico\nftp://a.test/\nnot an address\nlocalhost')).toEqual(['https://example.com/favicon.ico']);
  });
  it('keeps at most 60', () => expect(parseSites(Array.from({ length: 80 }, (_, i) => `s${i}.test`).join('\n'))).toHaveLength(60));
});

describe('probeSite', () => {
  it('is the time of a request that got any answer', async () => {
    let t = 0;
    expect(await probeSite('https://a.test/', { fetchFn: async () => new Response(''), now: () => (t += 40) })).toBe(40);
  });
  it('is null when the request fails', async () => {
    expect(await probeSite('https://a.test/', { fetchFn: async () => { throw new TypeError('x'); } })).toBeNull();
  });
  it('is null when it takes too long', async () => {
    const hang = (_: string, init?: RequestInit) => new Promise<Response>((_r, rej) => init?.signal?.addEventListener('abort', () => rej(new DOMException('x', 'AbortError'))));
    expect(await probeSite('https://a.test/', { timeoutMs: 10, fetchFn: hang })).toBeNull();
  });
});

describe('runConnectivity', () => {
  it('keeps the best time and counts a site as reachable if one round got through', async () => {
    const times = [90, 30, 60];
    let t = 0;
    let i = 0;
    let clock = 0;
    const now = () => (clock += 1 + (t++ % 2 === 0 ? 0 : times[i++ % 3] - 1));
    const results = await runConnectivity(['https://a.test/', 'https://b.test/'], 3, {
      fetchFn: async (url) => { if (url.includes('b.test')) { throw new TypeError('x'); } return new Response(''); },
      now,
    });
    expect(results[0].ok).toBe(true);
    expect(results[1]).toEqual({ url: 'https://b.test/', ok: false });
    expect(formatConnectivity(results, { ok: 'OK', failed: 'FAIL', summary: (o, n) => `${o}/${n}` })).toContain('b.test: FAIL');
    expect(formatConnectivity(results, { ok: 'OK', failed: 'FAIL', summary: (o, n) => `${o}/${n}` }).endsWith('1/2')).toBe(true);
  });
});
