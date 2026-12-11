import { describe, expect, it } from 'vitest';
import { dohBody, fakeFetch } from '../_net-utils/fake-fetch';
import { formatDnsTest, reverseName, testDns } from './service';

describe('reverseName', () => {
  it('reverses IPv4', () => expect(reverseName('8.8.4.4')).toBe('4.4.8.8.in-addr.arpa'));
  it('reverses IPv6', () => expect(reverseName('2001:db8::1')).toBe('1.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.8.b.d.0.1.0.0.2.ip6.arpa'));
  it('gives null for a name', () => expect(reverseName('example.com')).toBeNull());
});

describe('testDns', () => {
  it('uses the chosen resolver and reports the DNSSEC flag', async () => {
    const calls: string[] = [];
    const fetchFn = fakeFetch({ 'dns.google': { ...dohBody(0, ['93.184.216.34']), AD: true } }, calls);
    const result = await testDns('example.com', 'A', 'google', { fetchFn });
    expect(calls[0]).toContain('https://dns.google/resolve?name=example.com&type=A');
    expect(result.authenticated).toBe(true);
    const text = formatDnsTest(result, (k) => k);
    expect(text).toContain('Google: NOERROR');
    expect(text).toContain('DNSSEC: signed');
    expect(text).toContain('A 93.184.216.34 (TTL 300)');
  });

  it('turns an IP into a reverse question for PTR', async () => {
    const calls: string[] = [];
    await testDns('8.8.4.4', 'PTR', 'cloudflare', { fetchFn: fakeFetch({ cloudflare: dohBody(0, ['dns.google.'], 12) }, calls) });
    expect(calls[0]).toContain('name=4.4.8.8.in-addr.arpa&type=PTR');
  });

  it('shows NXDOMAIN as an answer, not an error', async () => {
    const result = await testDns('nope.example.com', 'A', 'cloudflare', { fetchFn: fakeFetch({ cloudflare: { Status: 3 } }) });
    expect(formatDnsTest(result, (k) => k)).toContain('NXDOMAIN');
  });

  it('reports an upstream HTTP failure', async () => {
    const fetchFn = fakeFetch({ cloudflare: () => new Response('x', { status: 503 }) });
    await expect(testDns('example.com', 'A', 'cloudflare', { fetchFn })).rejects.toMatchObject({ code: 'upstream-error' });
  });

  it('rejects an IP for an A question', async () => {
    await expect(testDns('8.8.8.8', 'A', 'cloudflare', { fetchFn: fakeFetch({}) })).rejects.toMatchObject({ code: 'invalid-input' });
  });
});
