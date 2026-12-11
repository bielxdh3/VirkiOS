import { describe, expect, it } from 'vitest';
import { fakeFetch } from '../_net-utils/fake-fetch';
import { formatAsnHistory, lookupAsnHistory, summarizeOrigin, toPrefix } from './service';

describe('toPrefix', () => {
  it('turns an IPv4 into its /24', () => expect(toPrefix('8.8.4.4')).toBe('8.8.4.0/24'));
  it('turns an IPv6 into its /48', () => expect(toPrefix('2001:4860:4860::8888')).toBe('2001:4860:4860::/48'));
  it('keeps a good prefix', () => expect(toPrefix('8.8.0.0/16')).toBe('8.8.0.0/16'));
  it('drops a prefix that is too short to mean anything', () => expect(toPrefix('8.0.0.0/4')).toBeNull());
  it('refuses a name', () => expect(toPrefix('example.com')).toBeNull());
});

const timeline = (peers: number) => [{ starttime: '2020-01-01T00:00:00', endtime: '2026-12-01T00:00:00', full_peers_seeing: peers }];

describe('summarizeOrigin', () => {
  it('ignores routes seen by few peers', () => {
    expect(summarizeOrigin({ origin: 1, prefixes: [{ prefix: '8.8.8.0/24', timelines: timeline(5) }] }, 8)).toBeNull();
  });
  it('ignores prefixes shorter than the floor', () => {
    expect(summarizeOrigin({ origin: 1, prefixes: [{ prefix: '0.0.0.0/0', timelines: timeline(99) }] }, 8)).toBeNull();
  });
});

describe('lookupAsnHistory', () => {
  it('lists origins newest first with the organisation name', async () => {
    const fetchFn = fakeFetch({
      'routing-history': { data: { by_origin: [
        { origin: 111, prefixes: [{ prefix: '8.8.8.0/24', timelines: [{ starttime: '2010-01-01T00:00:00', endtime: '2015-01-01T00:00:00', full_peers_seeing: 80 }] }] },
        { origin: 15169, prefixes: [{ prefix: '8.8.8.0/24', timelines: timeline(300) }] },
      ] } },
      'AS15169': { data: { holder: 'GOOGLE - Google LLC' } },
      'AS111': { data: {} },
    });
    const result = await lookupAsnHistory('8.8.8.8', { fetchFn });
    expect(result.history.map((h) => h.asn)).toEqual(['15169', '111']);
    expect(formatAsnHistory(result)).toContain('AS15169 Google LLC\n  2020-01-01 -> 2026-12-01, 300 peers');
  });

  it('says nothing was found for an unannounced prefix', async () => {
    await expect(lookupAsnHistory('8.8.8.8', { fetchFn: fakeFetch({ 'routing-history': { data: { by_origin: [] } } }) })).rejects.toMatchObject({ code: 'no-result' });
  });
});
