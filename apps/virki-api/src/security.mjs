import { promises as dns } from 'node:dns';
import net from 'node:net';
import { blockedAddress, invalidInput, invalidUrl, ServiceError } from './errors.mjs';

const IPV4_BLOCKED_RANGES = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
].map(([address, prefix]) => [ipv4ToBigInt(address), prefix]);

const IPV6_GLOBAL_UNICAST = [0x20000000000000000000000000000000n, 3];
const IPV6_BLOCKED_RANGES = [
  [0x20010000000000000000000000000000n, 23], // IETF special-purpose assignments
  [0x20010db8000000000000000000000000n, 32], // documentation
  [0x20020000000000000000000000000000n, 16], // 6to4
];

function ipv4ToBigInt(address) {
  return address.split('.').reduce((value, part) => (value << 8n) | BigInt(Number(part)), 0n);
}

function inPrefix(value, network, prefix, bits) {
  const shift = BigInt(bits - prefix);
  return value >> shift === network >> shift;
}

function parseIpv6(address) {
  let input = address.toLowerCase().split('%')[0];
  if (input.includes('.')) {
    const index = input.lastIndexOf(':');
    const ipv4 = input.slice(index + 1);
    if (net.isIP(ipv4) !== 4) {
      return null;
    }
    const value = ipv4ToBigInt(ipv4);
    input = `${input.slice(0, index + 1)}${(value >> 16n).toString(16)}:${(value & 0xffffn).toString(16)}`;
  }

  const doubleColon = input.indexOf('::');
  let groups;
  if (doubleColon >= 0) {
    if (input.indexOf('::', doubleColon + 2) >= 0) {
      return null;
    }
    const left = input.slice(0, doubleColon) ? input.slice(0, doubleColon).split(':') : [];
    const right = input.slice(doubleColon + 2) ? input.slice(doubleColon + 2).split(':') : [];
    const zeros = 8 - left.length - right.length;
    if (zeros < 1) {
      return null;
    }
    groups = [...left, ...Array(zeros).fill('0'), ...right];
  } else {
    groups = input.split(':');
  }

  if (groups.length !== 8 || groups.some((group) => !/^[0-9a-f]{1,4}$/.test(group))) {
    return null;
  }
  return groups.reduce((value, group) => (value << 16n) | BigInt(`0x${group}`), 0n);
}

function isPublicIpv4(address) {
  if (net.isIP(address) !== 4) {
    return false;
  }
  const value = ipv4ToBigInt(address);
  return IPV4_BLOCKED_RANGES.every(([network, prefix]) => !inPrefix(value, network, prefix, 32));
}

function isPublicIpv6(address) {
  const value = parseIpv6(address);
  if (value === null) {
    return false;
  }

  if (value >> 32n === 0xffffn) {
    const ipv4 = value & 0xffffffffn;
    return isPublicIpv4([24n, 16n, 8n, 0n].map((shift) => Number((ipv4 >> shift) & 255n)).join('.'));
  }

  return (
    inPrefix(value, ...IPV6_GLOBAL_UNICAST, 128) &&
    IPV6_BLOCKED_RANGES.every(([network, prefix]) => !inPrefix(value, network, prefix, 128))
  );
}

export function isPublicAddress(address) {
  if (typeof address !== 'string') {
    return false;
  }
  const value = address.trim();
  const family = net.isIP(value.split('%')[0]);
  if (family === 4) {
    return isPublicIpv4(value);
  }
  if (family === 6) {
    return isPublicIpv6(value);
  }
  return false;
}

export function normalizeHostname(input) {
  if (typeof input !== 'string' || !input.trim() || input.length > 253) {
    throw invalidInput('Enter a valid host name or IP address.');
  }
  let host = input.trim();
  if (/[\s/?#@\\\u0000-\u001f\u007f]/.test(host)) {
    throw invalidInput('Enter a host name without a path or credentials.');
  }
  if (host.startsWith('[') && host.endsWith(']')) {
    host = host.slice(1, -1);
  }
  host = host.split('%')[0];
  if (net.isIP(host)) {
    return host.toLowerCase();
  }
  if (host.includes(':')) {
    throw invalidInput('Enter a host name without a port.');
  }
  try {
    const parsed = new URL(`http://${host}`);
    const normalized = parsed.hostname.toLowerCase();
    if (!normalized || parsed.port || parsed.pathname !== '/' || parsed.search || parsed.hash) {
      throw invalidInput('Enter a valid host name or IP address.');
    }
    return normalized;
  } catch (error) {
    if (error instanceof ServiceError) {
      throw error;
    }
    throw invalidInput('Enter a valid host name or IP address.');
  }
}

export function parseExternalUrl(input) {
  if (typeof input !== 'string' || !input.trim() || input.length > 2048 || /[\u0000-\u001f\u007f]/.test(input)) {
    throw invalidUrl();
  }
  let url;
  try {
    url = new URL(input.trim());
  } catch {
    throw invalidUrl();
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || !url.hostname) {
    throw invalidUrl('Only HTTP and HTTPS URLs without credentials are allowed.');
  }
  url.hash = '';
  return url;
}

export async function resolvePublicAddresses(input, lookup = dns.lookup) {
  const hostname = normalizeHostname(input);
  const family = net.isIP(hostname);
  let addresses;
  try {
    addresses = family
      ? [{ address: hostname, family }]
      : await lookup(hostname, { all: true, verbatim: true });
  } catch (error) {
    if (error instanceof ServiceError) {
      throw error;
    }
    throw new ServiceError('DNS_LOOKUP_FAILED', 'The host name could not be resolved.', 400);
  }

  if (!Array.isArray(addresses) || addresses.length === 0) {
    throw new ServiceError('DNS_LOOKUP_FAILED', 'The host name could not be resolved.', 400);
  }
  if (addresses.some((entry) => !entry || !isPublicAddress(entry.address))) {
    throw blockedAddress();
  }
  return addresses;
}
