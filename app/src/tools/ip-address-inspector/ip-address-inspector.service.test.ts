import { describe, expect, it } from 'vitest';
import {
  classify,
  IPV4_SPECIAL_BLOCKS,
  IPV6_SPECIAL_BLOCKS,
  decodeTeredo,
  extractEmbeddedIPv4,
  formatIPv6,
  iidToMac,
  inspect,
  parseCidr,
  parseIPv4,
  parseIPv6,
  parseIp,
  ptrName,
  solicitedNode,
  toRows,
} from './ip-address-inspector.service';

const { readFileSync } = globalThis.process.getBuiltinModule('node:fs');
const enRaw = readFileSync(`${__dirname}/locales/en.yml`, 'utf8');
const ptRaw = readFileSync(`${__dirname}/locales/pt.yml`, 'utf8');

const v6 = (text: string) => parseIPv6(text)!.value;

describe('ip-address-inspector (adapted from MyIP ip-math / ip-calc)', () => {
  describe('parsing', () => {
    it('parses strict dotted-quad IPv4', () => {
      expect(parseIPv4('192.168.1.1')).toEqual({ family: 4, value: 3232235777n });
      expect(parseIPv4('0.0.0.0')?.value).toBe(0n);
      expect(parseIPv4('255.255.255.255')?.value).toBe(0xffffffffn);
    });

    it.each(['01.2.3.4', '256.1.1.1', '1.2.3', '1.2.3.4.5', '1.2.3.-4', '', 'a.b.c.d'])('rejects IPv4 %j', (text) => {
      expect(parseIPv4(text)).toBeNull();
    });

    it('parses IPv6 with shorthand and an embedded dotted quad', () => {
      expect(v6('::1')).toBe(1n);
      expect(v6('::')).toBe(0n);
      expect(v6('::ffff:192.0.2.1')).toBe((0xffffn << 32n) | 0xc0000201n);
      expect(v6('2001:DB8::1')).toBe(v6('2001:0db8:0:0:0:0:0:1'));
    });

    it.each([':::', '1::2::3', 'g::1', '1:2:3:4:5:6:7', '1:2:3:4:5:6:7:8:9', '::1.2.3', '12345::', ''])(
      'rejects IPv6 %j',
      (text) => {
        expect(parseIPv6(text)).toBeNull();
      },
    );

    it('parseIp picks the family', () => {
      expect(parseIp('10.0.0.1')?.family).toBe(4);
      expect(parseIp('fe80::1')?.family).toBe(6);
      expect(parseIp('nope')).toBeNull();
    });

    it('parses CIDR with a prefix length or a contiguous mask', () => {
      expect(parseCidr('10.1.2.3/8')).toMatchObject({ family: 4, prefix: 8, network: 0x0a000000n, aligned: false });
      expect(parseCidr('10.0.0.0/255.0.0.0')?.prefix).toBe(8);
      expect(parseCidr('2001:db8::/32')).toMatchObject({ family: 6, prefix: 32, aligned: true });
    });

    it.each(['10.0.0.0/33', '10.0.0.0/', '10.0.0.0/255.0.255.0', '::/129', '10.0.0.0/8/8', '/8'])('rejects CIDR %j', (text) => {
      expect(parseCidr(text)).toBeNull();
    });
  });

  describe('formatting (RFC 5952)', () => {
    it('compresses the longest zero run and keeps a lone zero group', () => {
      expect(formatIPv6(v6('2001:0db8:0000:0000:0000:0000:0000:0001'))).toBe('2001:db8::1');
      expect(formatIPv6(v6('2001:db8:0:1:1:1:1:1'))).toBe('2001:db8:0:1:1:1:1:1');
      expect(formatIPv6(v6('1:0:0:2:0:0:0:3'))).toBe('1:0:0:2::3');
      expect(formatIPv6(0n)).toBe('::');
      expect(formatIPv6(1n, { expanded: true })).toBe('0000:0000:0000:0000:0000:0000:0000:0001');
    });
  });

  describe('special-purpose block classification', () => {
    it.each([
      ['10.1.2.3', 'private-10', [1918], false],
      ['172.16.0.1', 'private-172', [1918], false],
      ['192.168.0.1', 'private-192', [1918], false],
      ['100.64.1.1', 'shared-cgnat', [6598], false],
      ['127.0.0.1', 'loopback', [1122], false],
      ['169.254.1.1', 'link-local', [3927], false],
      ['192.0.2.10', 'test-net-1', [5737], false],
      ['224.0.0.251', 'mcast-local-control', [5771], false],
      ['255.255.255.255', 'broadcast', [919, 8190], false],
      ['192.0.0.9', 'pcp-anycast', [7723], true],
    ])('IPv4 %s is %s', (ip, id, rfc, isGlobal) => {
      const result = classify(4, parseIPv4(ip)!.value);
      expect(result.block?.id).toBe(id);
      expect(result.block?.rfc).toEqual(rfc);
      expect(result.isGlobal).toBe(isGlobal);
    });

    it('treats IPv4 outside every registry as plain global unicast', () => {
      expect(classify(4, parseIPv4('8.8.8.8')!.value)).toMatchObject({ block: null, scope: 'global', isGlobal: true });
    });

    it('lists every containing block, most specific first', () => {
      const ids = classify(4, parseIPv4('192.0.0.9')!.value).blocks.map((b) => b.id);
      expect(ids).toEqual(['pcp-anycast', 'ietf-protocol']);
    });

    it.each([
      ['::1', 'loopback'],
      ['::', 'unspecified'],
      ['::ffff:1.2.3.4', 'ipv4-mapped'],
      ['2001:db8::1', 'documentation-v6'],
      ['2001::1', 'teredo'],
      ['2002:c000:204::', '6to4'],
      ['fe80::1', 'link-local-v6'],
      ['fd12:3456::1', 'ula'],
      ['ff02::1', 'multicast-v6'],
      ['2a00:1450::1', 'global-unicast'],
    ])('IPv6 %s is %s', (ip, id) => {
      expect(classify(6, v6(ip)).block?.id).toBe(id);
    });

    it('labels IPv6 outside every registry as reserved by the IETF', () => {
      expect(classify(6, v6('4000::1'))).toMatchObject({ scope: 'reserved', isGlobal: false });
      expect(classify(6, v6('4000::1')).block?.id).toBe('reserved-ietf');
    });
  });

  describe('derivations', () => {
    it('builds PTR names', () => {
      expect(ptrName(parseIPv4('192.0.2.1')!)).toBe('1.2.0.192.in-addr.arpa');
      expect(ptrName(parseIPv6('2001:db8::1')!)).toBe(
        '1.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.8.b.d.0.1.0.0.2.ip6.arpa',
      );
    });

    it('extracts the IPv4 embedded by mapped, NAT64 and 6to4 addresses', () => {
      expect(extractEmbeddedIPv4(v6('::ffff:192.0.2.1'))).toBe('192.0.2.1');
      expect(extractEmbeddedIPv4(v6('64:ff9b::198.51.100.7'))).toBe('198.51.100.7');
      expect(extractEmbeddedIPv4(v6('2002:c000:204::'))).toBe('192.0.2.4');
      expect(extractEmbeddedIPv4(v6('2001:db8::1'))).toBeNull();
    });

    it('decodes the RFC 4380 Teredo example', () => {
      expect(decodeTeredo(v6('2001:0:4136:e378:8000:63bf:3fff:fdd2'))).toEqual({
        server: '65.54.227.120',
        client: '192.0.2.45',
        port: 40000,
        cone: true,
      });
      expect(decodeTeredo(v6('2002::1'))).toBeNull();
    });

    it('computes the solicited-node multicast address of the RFC 4291 example', () => {
      expect(solicitedNode(v6('fe80::2aa:ff:fe28:9c5a'))).toBe('ff02::1:ff28:9c5a');
    });

    it('recovers the MAC from an EUI-64 interface id', () => {
      expect(iidToMac(v6('fe80::2aa:ff:fe28:9c5a') & 0xffffffffffffffffn)).toEqual({
        mac: '00:aa:00:28:9c:5a',
        universal: true,
      });
      expect(iidToMac(1n)).toBeNull();
    });
  });

  describe('inspect', () => {
    it('reports an IPv4 address in several bases with its class and embedded forms', () => {
      const result = inspect(' 192.168.1.1 ');
      expect(result).toMatchObject({
        kind: 'ipv4',
        canonical: '192.168.1.1',
        ipClass: 'C',
        integer: '3232235777',
        hex: '0xc0a80101',
        binary: '11000000.10101000.00000001.00000001',
        ptr: '1.1.168.192.in-addr.arpa',
      });
      expect(result.kind === 'ipv4' && result.embedded).toMatchObject({
        mapped: '::ffff:192.168.1.1',
        sixToFour: '2002:c0a8:101::/48',
      });
    });

    it('reports an IPv6 address with its forms', () => {
      const result = inspect('fe80::2aa:ff:fe28:9c5a');
      expect(result).toMatchObject({
        kind: 'ipv6',
        canonical: 'fe80::2aa:ff:fe28:9c5a',
        expanded: 'fe80:0000:0000:0000:02aa:00ff:fe28:9c5a',
        solicitedNode: 'ff02::1:ff28:9c5a',
        eui64Mac: { mac: '00:aa:00:28:9c:5a' },
      });
      expect(result.kind === 'ipv6' && result.block?.id).toBe('link-local-v6');
    });

    it('does not guess a MAC from a public-looking address without ff:fe', () => {
      const result = inspect('2a00:1450::1');
      expect(result.kind === 'ipv6' && result.eui64Mac).toBeNull();
    });

    it('summarises an IPv4 block', () => {
      expect(inspect('192.168.1.0/24')).toMatchObject({
        kind: 'cidr',
        cidr: '192.168.1.0/24',
        aligned: true,
        network: '192.168.1.0',
        broadcast: '192.168.1.255',
        mask: '255.255.255.0',
        wildcard: '0.0.0.255',
        first: '192.168.1.1',
        last: '192.168.1.254',
        addresses: '256',
        usable: '254',
        ptrZone: '1.168.192.in-addr.arpa',
      });
    });

    it('normalises host bits and dotted masks, and handles /31 and /32', () => {
      expect(inspect('192.168.1.5/24')).toMatchObject({ cidr: '192.168.1.0/24', aligned: false });
      expect(inspect('10.0.0.0/255.0.0.0')).toMatchObject({ cidr: '10.0.0.0/8' });
      expect(inspect('10.0.0.0/31')).toMatchObject({ first: '10.0.0.0', last: '10.0.0.1', usable: '2' });
      expect(inspect('10.0.0.7/32')).toMatchObject({ first: '10.0.0.7', last: '10.0.0.7', usable: '1', ptrZone: '7.0.0.10.in-addr.arpa' });
      expect(inspect('10.0.0.0/30')).toMatchObject({ ptrZone: null });
    });

    it('summarises an IPv6 block without a broadcast address', () => {
      expect(inspect('2001:db8::/32')).toMatchObject({
        kind: 'cidr',
        family: 6,
        cidr: '2001:db8::/32',
        broadcast: null,
        mask: null,
        addresses: '79228162514264337593543950336',
        ptrZone: '8.b.d.0.1.0.0.2.ip6.arpa',
        first: '2001:db8::',
        last: '2001:db8:ffff:ffff:ffff:ffff:ffff:ffff',
      });
    });

    it.each(['', 'abc', '1.2.3.4/33', '1.2.3.4/', '999.1.1.1', '::g'])('never throws on invalid input %j', (text) => {
      expect(inspect(text)).toEqual({ kind: 'invalid' });
    });
  });
});

describe('toRows', () => {
  const keys = (text: string) => toRows(inspect(text)).map((r) => r.key);

  it('has no rows for invalid input', () => {
    expect(toRows(inspect('nope'))).toEqual([]);
  });

  it('describes a private IPv4 address', () => {
    const rows = toRows(inspect('10.1.2.3'));
    expect(rows.find((r) => r.key === 'block')?.value).toBe('Private-Use (RFC 1918)');
    expect(rows.find((r) => r.key === 'scope')).toEqual({ key: 'scope', value: 'private', localize: 'scope' });
    expect(rows.find((r) => r.key === 'global')).toEqual({ key: 'global', value: 'no', localize: 'yesno' });
  });

  it('leaves out rows that do not apply', () => {
    expect(keys('8.8.8.8')).not.toContain('block');
    expect(keys('2001:db8::1')).not.toContain('teredoClient');
    expect(keys('2001:db8::1')).not.toContain('eui64Mac');
    expect(keys('2001:0:4136:e378:8000:63bf:3fff:fdd2')).toEqual(expect.arrayContaining(['teredoClient', 'teredoServer', 'teredoPort']));
    expect(keys('10.0.0.0/30')).not.toContain('ptrZone');
    expect(keys('2001:db8::/32')).not.toContain('broadcast');
  });
});

describe('locales', () => {
  const samples = ['10.1.2.3', '8.8.8.8', '192.168.1.0/24', '2001:db8::/32', 'fe80::2aa:ff:fe28:9c5a', '2001:0:4136:e378:8000:63bf:3fff:fdd2', '::ffff:1.2.3.4'];
  const rows = samples.flatMap((s) => toRows(inspect(s)));
  const scopes = [...IPV4_SPECIAL_BLOCKS, ...IPV6_SPECIAL_BLOCKS].map((b) => b.scope).concat('global');

  it.each([
    ['en', enRaw],
    ['pt', ptRaw],
  ])('%s has a label for every row and a name for every scope', (_name, raw) => {
    for (const key of new Set(rows.map((r) => r.key))) {
      expect(raw, `row ${key}`).toMatch(new RegExp(`^      ${key}: "`, 'm'));
    }
    for (const scope of new Set(scopes)) {
      expect(raw, `scope ${scope}`).toMatch(new RegExp(`^      ${scope}: "`, 'm'));
    }
  });
});
