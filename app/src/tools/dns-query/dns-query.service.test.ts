import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatDnsRecords, getTypeName, queryAllDns, queryDns, queryWhois } from './dns-query.service';

const jsonResponse = (body: unknown, init: { ok?: boolean; status?: number; statusText?: string } = {}) =>
  ({ ok: init.ok ?? true, status: init.status ?? 200, statusText: init.statusText ?? 'OK', json: async () => body }) as Response;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('dns-query service', () => {
  describe('getTypeName', () => {
    it('maps the numeric record types to their names', () => {
      expect([1, 2, 5, 6, 12, 15, 16, 28, 33, 257].map(getTypeName)).toEqual([
        'A',
        'NS',
        'CNAME',
        'SOA',
        'PTR',
        'MX',
        'TXT',
        'AAAA',
        'SRV',
        'CAA',
      ]);
    });

    it('falls back to TYPE<n> for unknown types', () => {
      expect(getTypeName(99)).toBe('TYPE99');
    });
  });

  describe('formatDnsRecords', () => {
    it('reports an empty answer', () => {
      expect(formatDnsRecords([])).toBe('No records found');
    });

    it('prints one tab-separated line per record', () => {
      const out = formatDnsRecords([
        { name: 'example.com', type: 1, TTL: 300, data: '93.184.216.34' },
        { name: 'example.com', type: 15, TTL: 60, data: '10 mail.example.com' },
      ]);
      expect(out).toBe('A\texample.com\t300s\t93.184.216.34\nMX\texample.com\t60s\t10 mail.example.com');
    });
  });

  describe('queryDns', () => {
    it('asks the DoH endpoint with an encoded name and type', async () => {
      const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ Status: 0 }));
      vi.stubGlobal('fetch', fetchMock);
      await queryDns({ domain: 'exa mple.com', type: 'TXT' });
      expect(fetchMock).toHaveBeenCalledWith('https://cloudflare-dns.com/dns-query?name=exa%20mple.com&type=TXT', {
        headers: { Accept: 'application/dns-json' },
      });
    });

    it('throws on a failed HTTP status', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({}, { ok: false, status: 503, statusText: 'Down' })));
      await expect(queryDns({ domain: 'a.com', type: 'A' })).rejects.toThrow('DNS query failed: 503 Down');
    });
  });

  describe('queryAllDns', () => {
    it('merges answers, drops duplicates and ignores failed queries', async () => {
      const a = { name: 'a.com', type: 1, TTL: 10, data: '1.1.1.1' };
      const fetchMock = vi.fn<(url: string) => Promise<Response>>(async (url) => {
        if (url.includes('type=A&') || url.endsWith('type=A')) {
          return jsonResponse({ Answer: [a] });
        }
        if (url.endsWith('type=AAAA')) {
          return jsonResponse({ Answer: [a, { name: 'a.com', type: 28, TTL: 10, data: '::1' }] });
        }
        throw new Error('network down');
      });
      vi.stubGlobal('fetch', fetchMock);
      const answers = await queryAllDns('a.com', ['A', 'AAAA', 'MX']);
      expect(answers.map((x) => x.data)).toEqual(['1.1.1.1', '::1']);
    });
  });

  describe('queryWhois (RDAP parsing)', () => {
    it('extracts registrar, dates, name servers, status and DNSSEC', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(
          jsonResponse({
            ldhName: 'EXAMPLE.COM',
            events: [
              { eventAction: 'registration', eventDate: '1995-08-14T04:00:00Z' },
              { eventAction: 'expiration', eventDate: '2030-08-13T04:00:00Z' },
              { eventAction: 'last changed', eventDate: '2024-08-14T07:01:34Z' },
            ],
            entities: [{ roles: ['registrar'], vcardArray: ['vcard', [['fn', {}, 'text', 'Example Registrar']]] }],
            nameservers: [{ ldhName: 'a.iana-servers.net.' }, { ldhName: 'b.iana-servers.net.' }],
            status: ['client delete prohibited', 'active'],
            secureDNS: { delegationSigned: true },
          }),
        ),
      );
      const info = await queryWhois('example.com');
      expect(info).toMatchObject({
        domainName: 'EXAMPLE.COM',
        registrar: 'Example Registrar',
        registrationDate: '1995-08-14',
        expirationDate: '2030-08-13',
        updatedDate: '2024-08-14',
        nameServers: ['a.iana-servers.net', 'b.iana-servers.net'],
        status: ['clientdeleteprohibited', 'active'],
        dnssec: 'signed',
      });
    });

    it('returns null on HTTP errors and on network failures', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({}, { ok: false, status: 404 })));
      expect(await queryWhois('nope.invalid')).toBeNull();
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
      expect(await queryWhois('nope.invalid')).toBeNull();
    });
  });
});
