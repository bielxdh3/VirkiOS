/*
 * IP address inspector: logica pura adaptada da calculadora de IP do MyIP (https://github.com/jason5ng32/MyIP,
 * common/ip-math.js e frontend/utils/features/ip-calc.js, commit bca3c668bd3b7fbd11a6d062bee1a10eb1ee28cf).
 * Copyright (c) jason5ng32, licenca AGPL-3.0 (https://www.gnu.org/licenses/agpl-3.0.html).
 * Adaptacao: reescrito em TypeScript; so a parte que as ferramentas de sub-rede do it-tools nao cobrem
 * (classificacao pelos registros de enderecos especiais da IANA, nome PTR, formas embutidas IPv4/IPv6,
 * Teredo, solicited-node, EUI-64) mais o parse estrito e as contas de bloco necessarias para isso.
 * Agregar, dividir e converter faixas ja existem no it-tools e nao foram copiados. Sem rede.
 */

export type Family = 4 | 6;
export interface ParsedIp {
  family: Family;
  value: bigint;
}
export interface ParsedCidr {
  family: Family;
  prefix: number;
  address: bigint;
  network: bigint;
  aligned: boolean;
}
export interface BlockInfo {
  id: string;
  label: string;
  rfc: number[];
  scope: string;
  global: boolean;
  cidr: string | null;
}

const BITS: Record<Family, number> = { 4: 32, 6: 128 };
const MAX: Record<Family, bigint> = { 4: (1n << 32n) - 1n, 6: (1n << 128n) - 1n };

const V4_OCTET = /^(0|[1-9]\d{0,2})$/;
const HEX_GROUP = /^[0-9a-f]{1,4}$/i;
const V6_CHARS = /^[0-9a-f:.]+$/i;

const isPrefix = (prefix: number, family: Family) => Number.isInteger(prefix) && prefix >= 0 && prefix <= BITS[family];

/* ---------------------------------- parsing ---------------------------------- */

export function parseIPv4(text: string): ParsedIp | null {
  const parts = text.split('.');
  if (parts.length !== 4) {
    return null;
  }
  let value = 0n;
  for (const part of parts) {
    if (!V4_OCTET.test(part) || Number(part) > 255) {
      return null;
    }
    value = (value << 8n) | BigInt(Number(part));
  }
  return { family: 4, value };
}

export function parseIPv6(text: string): ParsedIp | null {
  if (text === '' || !V6_CHARS.test(text)) {
    return null;
  }
  let normalized = text;
  if (text.includes('.')) {
    const lastColon = text.lastIndexOf(':');
    const tail = text.slice(lastColon + 1);
    const quad = lastColon < 0 || !tail.includes('.') ? null : parseIPv4(tail);
    if (!quad) {
      return null;
    }
    normalized = `${text.slice(0, lastColon + 1)}${(quad.value >> 16n).toString(16)}:${(quad.value & 0xffffn).toString(16)}`;
  }
  const halves = normalized.split('::');
  if (halves.length > 2) {
    return null;
  }
  const shorthand = halves.length === 2;
  const left = halves[0] === '' ? [] : halves[0].split(':');
  const right = shorthand && halves[1] !== '' ? halves[1].split(':') : [];
  const explicit = left.length + right.length;
  if (shorthand ? explicit > 7 : explicit !== 8) {
    return null;
  }
  const groups = [...left, ...Array<string>(shorthand ? 8 - explicit : 0).fill('0'), ...right];
  let value = 0n;
  for (const group of groups) {
    if (!HEX_GROUP.test(group)) {
      return null;
    }
    value = (value << 16n) | BigInt(Number.parseInt(group, 16));
  }
  return { family: 6, value };
}

export const parseIp = (text: string): ParsedIp | null => parseIPv4(text) ?? parseIPv6(text);

export function prefixToMask(prefix: number, family: Family): bigint {
  return ((1n << BigInt(prefix)) - 1n) << BigInt(BITS[family] - prefix);
}

function maskToPrefix(mask: bigint): number | null {
  for (let prefix = 0; prefix <= 32; prefix += 1) {
    if (prefixToMask(prefix, 4) === mask) {
      return prefix;
    }
  }
  return null;
}

/** `a.b.c.d/n`, `x::/n` or (IPv4 only) `a.b.c.d/m.m.m.m` with a contiguous mask. */
export function parseCidr(text: string): ParsedCidr | null {
  const slash = text.indexOf('/');
  if (slash <= 0 || slash !== text.lastIndexOf('/')) {
    return null;
  }
  const parsed = parseIp(text.slice(0, slash));
  if (!parsed) {
    return null;
  }
  const rhs = text.slice(slash + 1);
  let prefix: number | null = null;
  if (/^\d{1,3}$/.test(rhs)) {
    prefix = Number(rhs);
  } else if (parsed.family === 4) {
    const mask = parseIPv4(rhs);
    prefix = mask ? maskToPrefix(mask.value) : null;
  }
  if (prefix === null || !isPrefix(prefix, parsed.family)) {
    return null;
  }
  const network = parsed.value & prefixToMask(prefix, parsed.family);
  return { family: parsed.family, prefix, address: parsed.value, network, aligned: network === parsed.value };
}

/* ---------------------------------- formatting ---------------------------------- */

export function toOctets(value: bigint): number[] {
  return [24n, 16n, 8n, 0n].map((shift) => Number((value >> shift) & 0xffn));
}

function toHextets(value: bigint): number[] {
  return Array.from({ length: 8 }, (_, i) => Number((value >> BigInt((7 - i) * 16)) & 0xffffn));
}

export const formatIPv4 = (value: bigint): string => toOctets(value).join('.');

/** RFC 5952: lowercase, longest run of two or more zero groups becomes `::` (first wins a tie). */
export function formatIPv6(value: bigint, { expanded = false } = {}): string {
  const hextets = toHextets(value);
  if (expanded) {
    return hextets.map((h) => h.toString(16).padStart(4, '0')).join(':');
  }
  let bestStart = -1;
  let bestLen = 0;
  for (let i = 0; i < 8; i += 1) {
    if (hextets[i] !== 0) {
      continue;
    }
    let j = i;
    while (j < 8 && hextets[j] === 0) {
      j += 1;
    }
    if (j - i > bestLen) {
      bestStart = i;
      bestLen = j - i;
    }
    i = j;
  }
  const hex = hextets.map((h) => h.toString(16));
  if (bestLen < 2) {
    return hex.join(':');
  }
  return `${hex.slice(0, bestStart).join(':')}::${hex.slice(bestStart + bestLen).join(':')}`;
}

export const formatIp = ({ family, value }: ParsedIp): string => (family === 4 ? formatIPv4(value) : formatIPv6(value));

/* ---------------------------------- blocks ---------------------------------- */

const prefixContains = (network: bigint, prefix: number, family: Family, value: bigint) => {
  const shift = BigInt(BITS[family] - prefix);
  return value >> shift === network >> shift;
};

interface BlockRow {
  cidr: string;
  id: string;
  label: string;
  rfc: number[];
  scope: string;
  global: boolean;
}
interface CompiledBlock extends BlockRow {
  family: Family;
  network: bigint;
  prefix: number;
}

const compile = (rows: BlockRow[]): CompiledBlock[] =>
  rows.map((row) => {
    const cidr = parseCidr(row.cidr)!;
    return { ...row, family: cidr.family, network: cidr.network, prefix: cidr.prefix };
  });

const row = (cidr: string, id: string, label: string, rfc: number[], scope: string, global = false): BlockRow => ({
  cidr,
  id,
  label,
  rfc,
  scope,
  global,
});

// IANA special-purpose registries. Labels are the registry names and stay in English; `scope` is localised by the UI.
export const IPV4_SPECIAL_BLOCKS = compile([
  row('0.0.0.0/8', 'this-network', 'This network', [791, 1122], 'unspecified'),
  row('0.0.0.0/32', 'this-host', 'This host on this network', [1122], 'unspecified'),
  row('10.0.0.0/8', 'private-10', 'Private-Use', [1918], 'private'),
  row('100.64.0.0/10', 'shared-cgnat', 'Shared Address Space (CGNAT)', [6598], 'shared'),
  row('127.0.0.0/8', 'loopback', 'Loopback', [1122], 'loopback'),
  row('169.254.0.0/16', 'link-local', 'Link-Local', [3927], 'link-local'),
  row('172.16.0.0/12', 'private-172', 'Private-Use', [1918], 'private'),
  row('192.0.0.0/24', 'ietf-protocol', 'IETF Protocol Assignments', [6890], 'reserved'),
  row('192.0.0.0/29', 'ds-lite', 'IPv4 Service Continuity Prefix (DS-Lite)', [7335], 'reserved'),
  row('192.0.0.8/32', 'dummy', 'IPv4 dummy address', [7600], 'reserved'),
  row('192.0.0.9/32', 'pcp-anycast', 'Port Control Protocol anycast', [7723], 'global', true),
  row('192.0.0.10/32', 'turn-anycast', 'TURN anycast', [8155], 'global', true),
  row('192.0.0.170/31', 'nat64-discovery', 'NAT64/DNS64 discovery', [8880, 7050], 'reserved'),
  row('192.0.2.0/24', 'test-net-1', 'Documentation (TEST-NET-1)', [5737], 'documentation'),
  row('192.31.196.0/24', 'as112-v4', 'AS112-v4', [7535], 'global', true),
  row('192.52.193.0/24', 'amt', 'AMT', [7450], 'global', true),
  row('192.88.99.0/24', '6to4-relay', '6to4 Relay Anycast (deprecated)', [3068, 7526], 'reserved'),
  row('192.168.0.0/16', 'private-192', 'Private-Use', [1918], 'private'),
  row('192.175.48.0/24', 'as112-direct', 'Direct Delegation AS112 Service', [7534], 'global', true),
  row('198.18.0.0/15', 'benchmarking', 'Benchmarking', [2544], 'reserved'),
  row('198.51.100.0/24', 'test-net-2', 'Documentation (TEST-NET-2)', [5737], 'documentation'),
  row('203.0.113.0/24', 'test-net-3', 'Documentation (TEST-NET-3)', [5737], 'documentation'),
  row('224.0.0.0/4', 'multicast', 'Multicast', [1112, 5771], 'multicast'),
  row('224.0.0.0/24', 'mcast-local-control', 'Local Network Control Block', [5771], 'multicast'),
  row('224.0.1.0/24', 'mcast-internetwork', 'Internetwork Control Block', [5771], 'multicast'),
  row('232.0.0.0/8', 'mcast-ssm', 'Source-Specific Multicast', [4607], 'multicast'),
  row('233.0.0.0/8', 'mcast-glop', 'GLOP Block', [3180], 'multicast'),
  row('239.0.0.0/8', 'mcast-admin', 'Administratively Scoped', [2365], 'multicast'),
  row('240.0.0.0/4', 'reserved-240', 'Reserved (former Class E)', [1112], 'reserved'),
  row('255.255.255.255/32', 'broadcast', 'Limited Broadcast', [919, 8190], 'broadcast'),
]);

export const IPV6_SPECIAL_BLOCKS = compile([
  row('::/128', 'unspecified', 'Unspecified', [4291], 'unspecified'),
  row('::1/128', 'loopback', 'Loopback', [4291], 'loopback'),
  row('::ffff:0:0/96', 'ipv4-mapped', 'IPv4-mapped', [4291], 'reserved'),
  row('::/96', 'ipv4-compatible', 'IPv4-compatible (deprecated)', [4291], 'reserved'),
  row('64:ff9b::/96', 'nat64-wkp', 'NAT64 well-known prefix', [6052], 'reserved'),
  row('64:ff9b:1::/48', 'nat64-local', 'Local-use NAT64', [8215], 'private'),
  row('100::/64', 'discard', 'Discard-only', [6666], 'reserved'),
  row('2001::/23', 'ietf-protocol-v6', 'IETF Protocol Assignments', [2928], 'reserved'),
  row('2001::/32', 'teredo', 'Teredo', [4380], 'global', true),
  row('2001:1::1/128', 'pcp-anycast-v6', 'Port Control Protocol anycast', [7723], 'global', true),
  row('2001:1::2/128', 'turn-anycast-v6', 'TURN anycast', [8155], 'global', true),
  row('2001:1::3/128', 'dnssd-srp-anycast', 'DNS-SD Service Registration Protocol anycast', [9665], 'global', true),
  row('2001:2::/48', 'benchmarking-v6', 'Benchmarking', [5180], 'reserved'),
  row('2001:3::/32', 'amt-v6', 'AMT', [7450], 'global', true),
  row('2001:4:112::/48', 'as112-v6', 'AS112-v6', [7535], 'global', true),
  row('2001:10::/28', 'orchid', 'ORCHID (deprecated)', [4843], 'reserved'),
  row('2001:20::/28', 'orchid-v2', 'ORCHIDv2', [7343], 'reserved'),
  row('2001:30::/28', 'drone-rid', 'Drone Remote ID Protocol Entity Tags', [9374], 'reserved'),
  row('2001:db8::/32', 'documentation-v6', 'Documentation', [3849], 'documentation'),
  row('2002::/16', '6to4', '6to4', [3056], 'global', true),
  row('2620:4f:8000::/48', 'as112-direct-v6', 'Direct Delegation AS112 Service', [7534], 'global', true),
  row('3fff::/20', 'documentation-3fff', 'Documentation', [9637], 'documentation'),
  row('5f00::/16', 'srv6', 'Segment Routing (SRv6) SIDs', [9602], 'reserved'),
  row('2000::/3', 'global-unicast', 'Global Unicast', [4291], 'global', true),
  row('fc00::/7', 'ula', 'Unique Local', [4193], 'private'),
  row('fe80::/10', 'link-local-v6', 'Link-Local', [4291], 'link-local'),
  row('fec0::/10', 'site-local', 'Site-Local (deprecated)', [3879], 'reserved'),
  row('ff00::/8', 'multicast-v6', 'Multicast', [4291], 'multicast'),
  row('ff02::1:ff00:0/104', 'solicited-node', 'Solicited-Node Multicast', [4291], 'multicast'),
]);

const RESERVED_IETF_V6: BlockInfo = {
  id: 'reserved-ietf',
  label: 'Reserved by IETF',
  rfc: [4291],
  scope: 'reserved',
  global: false,
  cidr: null,
};

/** Every registered block containing `value`, most specific first. */
export function lookupBlocks(family: Family, value: bigint): BlockInfo[] {
  const table = family === 4 ? IPV4_SPECIAL_BLOCKS : IPV6_SPECIAL_BLOCKS;
  return table
    .filter((block) => prefixContains(block.network, block.prefix, family, value))
    .sort((a, b) => b.prefix - a.prefix)
    .map(({ id, label, rfc, scope, global, cidr }) => ({ id, label, rfc, scope, global, cidr }));
}

export function classify(family: Family, value: bigint) {
  let blocks = lookupBlocks(family, value);
  // IPv4 outside every block is plain global unicast; IPv6 outside every block is unassigned by the IETF.
  if (family === 6 && blocks.length === 0) {
    blocks = [RESERVED_IETF_V6];
  }
  const block = blocks[0] ?? null;
  return { block, blocks, scope: block ? block.scope : 'global', isGlobal: block ? block.global : true };
}

/* ---------------------------------- derivations ---------------------------------- */

const hex = (value: bigint | number, width: number) => value.toString(16).padStart(width, '0');

export function ptrName({ family, value }: ParsedIp): string {
  if (family === 4) {
    return `${toOctets(value).reverse().join('.')}.in-addr.arpa`;
  }
  return `${hex(value, 32).split('').reverse().join('.')}.ip6.arpa`;
}

const EMBEDDED_LOW32 = new Set(['ipv4-mapped', 'ipv4-compatible', 'nat64-wkp', 'nat64-local']);

/** The IPv4 an IPv6 address embeds (mapped, compatible, NAT64, 6to4), or null. */
export function extractEmbeddedIPv4(value: bigint): string | null {
  const block = lookupBlocks(6, value)[0];
  if (!block) {
    return null;
  }
  if (EMBEDDED_LOW32.has(block.id)) {
    return formatIPv4(value & 0xffffffffn);
  }
  if (block.id === '6to4') {
    return formatIPv4((value >> 80n) & 0xffffffffn);
  }
  return null;
}

/** RFC 4380 layout: prefix(32) server(32) flags(16) ~port(16) ~client(32). */
export function decodeTeredo(value: bigint) {
  if (!prefixContains(0x2001n << 112n, 32, 6, value)) {
    return null;
  }
  const flags = Number((value >> 48n) & 0xffffn);
  return {
    server: formatIPv4((value >> 64n) & 0xffffffffn),
    client: formatIPv4((value & 0xffffffffn) ^ 0xffffffffn),
    port: Number((value >> 32n) & 0xffffn) ^ 0xffff,
    cone: (flags & 0x8000) !== 0,
  };
}

export function solicitedNode(value: bigint): string {
  return formatIPv6((0xff02n << 112n) | (0x1ffn << 24n) | (value & 0xffffffn));
}

/** Modified EUI-64 interface id to MAC: `ff:fe` marks the expansion and the U/L bit was flipped. */
export function iidToMac(iid: bigint): { mac: string; universal: boolean } | null {
  const b = Array.from({ length: 8 }, (_, i) => Number((iid >> BigInt((7 - i) * 8)) & 0xffn));
  if (b[3] !== 0xff || b[4] !== 0xfe) {
    return null;
  }
  return {
    mac: [b[0] ^ 0x02, b[1], b[2], b[5], b[6], b[7]].map((n) => hex(n, 2)).join(':'),
    universal: (b[0] & 0x02) !== 0,
  };
}

function ipv4Class(firstOctet: number) {
  if (firstOctet < 128) {
    return 'A';
  }
  if (firstOctet < 192) {
    return 'B';
  }
  if (firstOctet < 224) {
    return 'C';
  }
  if (firstOctet < 240) {
    return 'D';
  }
  return 'E';
}

export function embeddedForms(value: bigint) {
  const dotted = formatIPv4(value);
  return {
    mapped: `::ffff:${dotted}`,
    compat: `::${dotted}`,
    nat64: `64:ff9b::${dotted}`,
    sixToFour: `${formatIPv6((0x2002n << 112n) | (value << 80n))}/48`,
  };
}

/* ---------------------------------- entry point ---------------------------------- */

export type Inspection =
  | { kind: 'invalid' }
  | ({ kind: 'ipv4' } & ReturnType<typeof inspectIPv4>)
  | ({ kind: 'ipv6' } & ReturnType<typeof inspectIPv6>)
  | ({ kind: 'cidr' } & ReturnType<typeof inspectCidr>);

function inspectIPv4(value: bigint) {
  const octets = toOctets(value);
  return {
    canonical: formatIPv4(value),
    ipClass: ipv4Class(octets[0]),
    ...classify(4, value),
    integer: value.toString(),
    hex: `0x${hex(value, 8)}`,
    octal: `0${value.toString(8)}`,
    binary: octets.map((o) => o.toString(2).padStart(8, '0')).join('.'),
    ptr: ptrName({ family: 4, value }),
    embedded: embeddedForms(value),
  };
}

function inspectIPv6(value: bigint) {
  const embeddedV4 = extractEmbeddedIPv4(value);
  const iidIsScoped = ['global', 'private', 'link-local', 'documentation'].includes(classify(6, value).scope);
  return {
    canonical: formatIPv6(value),
    expanded: formatIPv6(value, { expanded: true }),
    ...classify(6, value),
    integer: value.toString(),
    ptr: ptrName({ family: 6, value }),
    embeddedIPv4: embeddedV4,
    teredo: decodeTeredo(value),
    solicitedNode: solicitedNode(value),
    eui64Mac: iidIsScoped ? iidToMac(value & 0xffffffffffffffffn) : null,
  };
}

function inspectCidr(cidr: ParsedCidr) {
  const { family, prefix, network } = cidr;
  const mask = prefixToMask(prefix, family);
  const wildcard = MAX[family] ^ mask;
  const lastAddress = network | wildcard;
  const count = 1n << BigInt(BITS[family] - prefix);
  const hostRange = family === 4 && prefix < 31;
  const format = (value: bigint) => formatIp({ family, value });
  return {
    family,
    cidr: `${format(network)}/${prefix}`,
    aligned: cidr.aligned,
    network: format(network),
    broadcast: family === 4 ? format(lastAddress) : null,
    mask: family === 4 ? format(mask) : null,
    wildcard: family === 4 ? format(wildcard) : null,
    first: format(hostRange ? network + 1n : network),
    last: format(hostRange ? lastAddress - 1n : lastAddress),
    addresses: count.toString(),
    usable: (family === 6 || prefix >= 31 ? count : count - 2n).toString(),
    ...classify(family, network),
    ptrZone: ptrZone(cidr),
  };
}

/** Reverse zone of a block; only octet-aligned (v4) or nibble-aligned (v6) prefixes have one. */
export function ptrZone(cidr: ParsedCidr): string | null {
  if (cidr.family === 4) {
    if (cidr.prefix % 8 !== 0) {
      return null;
    }
    return [...toOctets(cidr.network).slice(0, cidr.prefix / 8).reverse(), 'in-addr.arpa'].join('.');
  }
  if (cidr.prefix % 4 !== 0) {
    return null;
  }
  return [...hex(cidr.network, 32).slice(0, cidr.prefix / 4).split('').reverse(), 'ip6.arpa'].join('.');
}

/** Classifies and analyses one IPv4 address, IPv6 address or CIDR block. Never throws. */
export function inspect(raw: string): Inspection {
  const text = raw.trim();
  const cidr = parseCidr(text);
  if (cidr) {
    return { kind: 'cidr', ...inspectCidr(cidr) };
  }
  const ip = parseIp(text);
  if (!ip) {
    return { kind: 'invalid' };
  }
  return ip.family === 4 ? { kind: 'ipv4', ...inspectIPv4(ip.value) } : { kind: 'ipv6', ...inspectIPv6(ip.value) };
}

/* ---------------------------------- display rows ---------------------------------- */

export interface InspectionRow {
  /** Locale key under `tools.ip-address-inspector.rows.` */
  key: string;
  value: string;
  /** `scope` and `yesno` values are ids the UI translates. */
  localize?: 'scope' | 'yesno';
}

const yesNo = (flag: boolean) => (flag ? 'yes' : 'no');
const blockText = (block: BlockInfo | null) => (block ? `${block.label} (RFC ${block.rfc.join(', ')})` : '');

/** Flat label/value rows for the UI; empty and not-applicable values are left out. */
export function toRows(result: Inspection): InspectionRow[] {
  const rows: (InspectionRow | null)[] = [];
  const add = (key: string, value: string | number | null | undefined, localize?: InspectionRow['localize']) => {
    rows.push(value === null || value === undefined || value === '' ? null : { key, value: String(value), localize });
  };
  if (result.kind === 'invalid') {
    return [];
  }
  if (result.kind === 'cidr') {
    add('cidr', result.cidr);
    add('aligned', yesNo(result.aligned), 'yesno');
    add('network', result.network);
    add('mask', result.mask);
    add('wildcard', result.wildcard);
    add('broadcast', result.broadcast);
    add('first', result.first);
    add('last', result.last);
    add('addresses', result.addresses);
    add('usable', result.usable);
    add('block', blockText(result.block));
    add('scope', result.scope, 'scope');
    add('ptrZone', result.ptrZone);
  } else if (result.kind === 'ipv4') {
    add('canonical', result.canonical);
    add('class', result.ipClass);
    add('block', blockText(result.block));
    add('scope', result.scope, 'scope');
    add('global', yesNo(result.isGlobal), 'yesno');
    add('integer', result.integer);
    add('hex', result.hex);
    add('octal', result.octal);
    add('binary', result.binary);
    add('ptr', result.ptr);
    add('mapped', result.embedded.mapped);
    add('compat', result.embedded.compat);
    add('nat64', result.embedded.nat64);
    add('sixToFour', result.embedded.sixToFour);
  } else {
    add('canonical', result.canonical);
    add('expanded', result.expanded);
    add('block', blockText(result.block));
    add('scope', result.scope, 'scope');
    add('global', yesNo(result.isGlobal), 'yesno');
    add('integer', result.integer);
    add('ptr', result.ptr);
    add('embeddedIPv4', result.embeddedIPv4);
    add('teredoClient', result.teredo?.client);
    add('teredoServer', result.teredo?.server);
    add('teredoPort', result.teredo?.port);
    add('solicitedNode', result.solicitedNode);
    add('eui64Mac', result.eui64Mac?.mac);
  }
  return rows.filter((r): r is InspectionRow => r !== null);
}
