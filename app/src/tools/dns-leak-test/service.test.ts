import { describe, expect, it } from 'vitest';
import { fakeFetch } from '../_net-utils/fake-fetch';
import { parseRemoteAddress, pickBrowserleaksIp, pickDnsIp, pickIpleakIp, randomLabel, runDnsLeakTest, summarizeLeaks, type LeakProvider } from './service';

describe('pickers', () => {
  it('bash.ws: first dns entry', () => expect(pickDnsIp([{ type: 'ip', ip: '1.1.1.1' }, { type: 'dns', ip: '9.9.9.9' }])).toBe('9.9.9.9'));
  it('bash.ws: nothing', () => expect(pickDnsIp([{ type: 'ip', ip: '1.1.1.1' }])).toBeNull());
  it('browserleaks: keys with data, sorted', () => expect(pickBrowserleaksIp({ '8.8.8.8': ['x'], '1.1.1.1': ['y'], '2.2.2.2': [] })).toBe('1.1.1.1'));
  it('ipleak: the most seen', () => expect(pickIpleakIp({ '1.1.1.1': 2, '2.2.2.2': 5 })).toBe('2.2.2.2'));
  it('myipstack: name:ip:port', () => expect(parseRemoteAddress('abc:203.0.113.9:53')).toBe('203.0.113.9'));
  it('myipstack: junk', () => expect(parseRemoteAddress('nothing')).toBeNull());
});

describe('randomLabel', () => {
  it('has the length and only lower-case letters and digits', () => expect(randomLabel(40)).toMatch(/^[a-z0-9]{40}$/));
  it('differs each time', () => expect(randomLabel(12)).not.toBe(randomLabel(12)));
});

const ok = (id: string, ip: string): LeakProvider => ({ id, name: id, run: async () => ip });

describe('runDnsLeakTest', () => {
  it('retries once, marks the dead provider and adds the owner of each address', async () => {
    let tries = 0;
    const flaky: LeakProvider = { id: 'f', name: 'flaky', run: async () => { if (tries++ === 0) { throw new Error('x'); } return '9.9.9.9'; } };
    const dead: LeakProvider = { id: 'd', name: 'dead', run: async () => { throw new Error('x'); } };
    const bad: LeakProvider = { id: 'b', name: 'bad', run: async () => 'not-an-ip' };
    const fetchFn = fakeFetch({ 'api.ipapi.is': { asn: { org: 'Quad9' }, location: { country_code: 'CH' } } });
    const rows = await runDnsLeakTest({ providers: [ok('a', '9.9.9.9'), flaky, dead, bad], fetchFn });
    expect(tries).toBe(2);
    expect(rows.map((r) => [r.provider, r.ip ?? null, r.failed ?? false])).toEqual([['a', '9.9.9.9', false], ['flaky', '9.9.9.9', false], ['dead', null, true], ['bad', null, true]]);
    expect(rows[0]).toMatchObject({ org: 'Quad9', country: 'CH' });
    expect(summarizeLeaks(rows)).toEqual({ resolvers: ['9.9.9.9'], orgs: ['Quad9'] });
  });

  it('reads the owner from the short free-tier answer of ipapi.is (regression: owners showed as a dash)', async () => {
    const fetchFn = fakeFetch({ 'api.ipapi.is': { ip: '9.9.9.9', asn: 'AS19281 Quad9', company: 'Quad9', country: 'Switzerland' } });
    const rows = await runDnsLeakTest({ providers: [ok('a', '9.9.9.9')], fetchFn });
    expect(rows[0]).toMatchObject({ org: 'Quad9', country: 'Switzerland' });
  });

  it('fails with network when no provider answers', async () => {
    const dead: LeakProvider = { id: 'd', name: 'dead', run: async () => { throw new Error('x'); } };
    await expect(runDnsLeakTest({ providers: [dead], fetchFn: fakeFetch({}) })).rejects.toMatchObject({ code: 'network' });
  });
});
