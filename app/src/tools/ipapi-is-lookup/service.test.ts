import { describe, expect, it } from 'vitest';
import { fakeFetch } from '../_net-utils/fake-fetch';
import { formatIpapiIs, lookupIpapiIs } from './service';

const sample = { ip: '8.8.8.8', rir: 'ARIN', is_datacenter: true, is_vpn: false, asn: { asn: 15169, org: 'Google LLC', route: '8.8.8.0/24' }, location: { country: 'United States', country_code: 'US', city: 'Mountain View' } };

describe('lookupIpapiIs', () => {
  it('queries the IP and lists flags and place', async () => {
    const calls: string[] = [];
    const text = formatIpapiIs(await lookupIpapiIs('8.8.8.8', { fetchFn: fakeFetch({ 'api.ipapi.is': sample }, calls) }), 'yes', 'no');
    expect(calls[0]).toBe('https://api.ipapi.is/?q=8.8.8.8');
    expect(text).toContain('ASN: AS15169');
    expect(text).toContain('Datacenter: yes');
    expect(text).toContain('VPN: no');
    expect(text).toContain('Country: United States (US)');
  });

  it('asks about the visitor when the box is empty', async () => {
    const calls: string[] = [];
    await lookupIpapiIs('  ', { fetchFn: fakeFetch({ 'api.ipapi.is': sample }, calls) });
    expect(calls[0]).toBe('https://api.ipapi.is/');
  });

  it('refuses a name that is not an IP', async () => {
    await expect(lookupIpapiIs('example.com', { fetchFn: fakeFetch({}) })).rejects.toMatchObject({ code: 'invalid-input' });
  });

  it('reports an error body as no-result', async () => {
    await expect(lookupIpapiIs('10.0.0.1', { fetchFn: fakeFetch({ ipapi: { error: 'bogon' } }) })).rejects.toMatchObject({ code: 'no-result' });
  });
});
