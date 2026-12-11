import { describe, expect, it } from 'vitest';
import { dohBody, fakeFetch } from '../_net-utils/fake-fetch';
import { formatResolvers, resolveEverywhere } from './service';

describe('resolveEverywhere', () => {
  it('lists each resolver by country with its answer and time', async () => {
    const fetchFn = fakeFetch({ 'dns.google': dohBody(0, ['1.1.1.1']), 'cloudflare-dns': dohBody(0, ['1.1.1.1']), alidns: dohBody(0, ['2.2.2.2']) });
    const text = formatResolvers(await resolveEverywhere('example.com', 'A', { fetchFn }), 'unreachable');
    expect(text).toContain('[CN] AliDNS: NOERROR');
    expect(text).toContain('    A 2.2.2.2 (TTL 300)');
    expect(text).toContain('[EU] DNS.SB: unreachable');
    expect(text.indexOf('[CN]')).toBeLessThan(text.indexOf('[US]'));
  });
});
