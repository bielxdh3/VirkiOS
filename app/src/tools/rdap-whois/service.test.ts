import { describe, expect, it } from 'vitest';
import { fakeFetch } from '../_net-utils/fake-fetch';
import { formatRdap, lookupRdap, queryKind } from './service';

describe('queryKind', () => {
  it.each([
    ['example.com', 'domain', 'example.com'],
    ['https://www.Example.com/x', 'domain', 'www.example.com'],
    ['8.8.8.8', 'ip', '8.8.8.8'],
    ['2001:db8::1', 'ip', '2001:db8::1'],
    ['AS15169', 'asn', '15169'],
    ['as15169', 'asn', '15169'],
    ['15169', 'asn', '15169'],
  ])('%s', (input, kind, value) => expect(queryKind(input)).toEqual({ kind, value }));
  it('refuses text that is none of them', () => expect(queryKind('hello world')).toBeNull());
});

const domain = {
  ldhName: 'EXAMPLE.COM', status: ['client delete prohibited'],
  events: [{ eventAction: 'registration', eventDate: '1995-08-14T04:00:00Z' }, { eventAction: 'expiration', eventDate: '2027-08-13T04:00:00Z' }],
  nameservers: [{ ldhName: 'A.IANA-SERVERS.NET' }], secureDNS: { delegationSigned: true },
  entities: [{ roles: ['registrar'], vcardArray: ['vcard', [['version', {}, 'text', '4.0'], ['fn', {}, 'text', 'RESERVED-Internet Assigned Numbers Authority']]] }],
};

describe('lookupRdap', () => {
  it('asks rdap.org for a domain and shows the main facts', async () => {
    const calls: string[] = [];
    const text = formatRdap(await lookupRdap('example.com', { fetchFn: fakeFetch({ 'rdap.org/domain/example.com': domain }, calls) }));
    expect(calls[0]).toBe('https://rdap.org/domain/example.com');
    expect(text).toContain('Domain: EXAMPLE.COM');
    expect(text).toContain('Event expiration: 2027-08-13T04:00:00Z');
    expect(text).toContain('Nameservers: a.iana-servers.net');
    expect(text).toContain('DNSSEC: signed');
    expect(text).toContain('registrar: RESERVED-Internet Assigned Numbers Authority');
  });

  it('uses the autnum path for an AS number', async () => {
    const calls: string[] = [];
    const text = formatRdap(await lookupRdap('AS15169', { fetchFn: fakeFetch({ autnum: { name: 'GOOGLE', handle: 'AS15169', startAutnum: 15169, endAutnum: 15169, country: 'US' } }, calls) }));
    expect(calls[0]).toBe('https://rdap.org/autnum/15169');
    expect(text).toContain('AS range: AS15169');
  });

  it('says nothing was found on 404', async () => {
    await expect(lookupRdap('nope.example', { fetchFn: fakeFetch({ rdap: () => new Response('', { status: 404 }) }) })).rejects.toMatchObject({ code: 'no-result' });
  });
});
