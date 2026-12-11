/** DNS over HTTPS (JSON API) against public resolvers that allow calls from any web page. */
import { NetError, fetchTimeout, type FetchLike } from './net';

export { DOH_PROVIDERS, RECORD_TYPES, RCODES, queryDoh, formatAnswer, answersKey, typeName };
export type { DohProvider, DohReply, DohAnswer, RecordType };

interface DohProvider {
  id: string;
  name: string;
  /** Where the operator is based (ISO 3166-1 alpha-2; EU for EU-wide services). */
  country: string;
  /** Endpoint prefix: the query string is appended to it. */
  url: string;
}

// Only resolvers that answer the JSON API with `Access-Control-Allow-Origin: *` (checked 2026-12-10).
// AdGuard and Quad9 are left out: they do not allow calls from a web page.
const DOH_PROVIDERS: DohProvider[] = [
  { id: 'google', name: 'Google', country: 'US', url: 'https://dns.google/resolve?' },
  { id: 'cloudflare', name: 'Cloudflare', country: 'US', url: 'https://cloudflare-dns.com/dns-query?ct=application/dns-json&' },
  { id: 'dnssb', name: 'DNS.SB', country: 'EU', url: 'https://doh.dns.sb/dns-query?' },
  { id: 'alidns', name: 'AliDNS', country: 'CN', url: 'https://dns.alidns.com/resolve?' },
];

const RECORD_TYPES = ['A', 'AAAA', 'CNAME', 'MX', 'NS', 'TXT', 'SOA', 'CAA', 'SRV', 'DS', 'DNSKEY', 'PTR'] as const;
type RecordType = (typeof RECORD_TYPES)[number];

const RCODES: Record<number, string> = { 0: 'NOERROR', 1: 'FORMERR', 2: 'SERVFAIL', 3: 'NXDOMAIN', 4: 'NOTIMP', 5: 'REFUSED' };

const TYPE_NUMBERS: Record<number, string> = { 1: 'A', 2: 'NS', 5: 'CNAME', 6: 'SOA', 12: 'PTR', 15: 'MX', 16: 'TXT', 28: 'AAAA', 33: 'SRV', 43: 'DS', 48: 'DNSKEY', 257: 'CAA' };
const typeName = (type: number): string => TYPE_NUMBERS[type] ?? `TYPE${type}`;

interface DohAnswer {
  name: string;
  type: number;
  TTL: number;
  data: string;
}

interface DohReply {
  provider: DohProvider;
  /** DNS response code name (NOERROR, NXDOMAIN...). */
  rcode: string;
  /** DNSSEC: the resolver checked the signatures. */
  authenticated: boolean;
  answers: DohAnswer[];
  ms: number;
}

/** One question to one resolver. The reply is an answer even when it is NXDOMAIN; only a failed call throws. */
async function queryDoh(
  provider: DohProvider,
  name: string,
  type: string,
  opts: { signal?: AbortSignal; fetchFn?: FetchLike; timeoutMs?: number } = {},
): Promise<DohReply> {
  const started = performance.now();
  const response = await fetchTimeout(`${provider.url}name=${encodeURIComponent(name)}&type=${encodeURIComponent(type)}`, {
    headers: { Accept: 'application/dns-json' },
    timeoutMs: opts.timeoutMs ?? 6000,
    signal: opts.signal,
    fetchFn: opts.fetchFn,
  });
  if (!response.ok) {
    throw new NetError('upstream-error', `HTTP ${response.status} from ${provider.name}`);
  }
  let body: { Status?: number; AD?: boolean; Answer?: DohAnswer[] };
  try {
    body = await response.json();
  }
  catch {
    throw new NetError('upstream-error', `${provider.name} did not answer in JSON`);
  }
  if (typeof body.Status !== 'number') {
    throw new NetError('upstream-error', `${provider.name} gave an unknown answer`);
  }
  return {
    provider,
    rcode: RCODES[body.Status] ?? `RCODE${body.Status}`,
    authenticated: Boolean(body.AD),
    answers: onlyAsked(Array.isArray(body.Answer) ? body.Answer : [], type),
    ms: Math.round(performance.now() - started),
  };
}

/**
 * Keeps the records of the type asked (and the CNAMEs that lead to them). Some resolvers also send the DNSSEC signatures
 * (RRSIG...), which would make equal answers look different.
 */
function onlyAsked(answers: DohAnswer[], type: string): DohAnswer[] {
  const wanted = Object.entries(TYPE_NUMBERS).find(([, name]) => name === type)?.[0];
  return wanted === undefined ? answers : answers.filter((a) => a.type === Number(wanted) || a.type === 5);
}

/** One line per record: `data (TTL n)`. TXT strings lose the quotes around them. */
function formatAnswer(answer: DohAnswer): string {
  const data = answer.type === 16 ? answer.data.replace(/^"|"$/g, '') : answer.data;
  return `${typeName(answer.type)} ${data} (TTL ${answer.TTL})`;
}

/** The answers without TTLs, sorted: two resolvers that agree give the same key (TTL differs by cache age). */
function answersKey(answers: DohAnswer[]): string {
  return answers.map((a) => `${typeName(a.type)} ${a.data}`).sort().join('\n');
}
