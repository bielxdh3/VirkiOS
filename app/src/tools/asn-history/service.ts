import { NetError, fetchJson, isIPv4, isIPv6, normalizeHost, type FetchLike } from '../_net-utils/net';

export { toPrefix, summarizeOrigin, lookupAsnHistory, formatAsnHistory };
export type { OriginSummary };

const MIN_PREFIX = { v4: 8, v6: 19 };
const MIN_PEERS = 30;

/** An IP becomes its /24 (IPv4) or /48 (IPv6) so everything nearby gives the same history; a prefix stays as it is. */
function toPrefix(input: string): string | null {
  const text = input.trim();
  const [addr, len] = text.split('/');
  const host = normalizeHost(addr);
  if (!host) {
    return null;
  }
  if (isIPv4(host)) {
    if (len !== undefined) {
      const n = Number(len);
      return Number.isInteger(n) && n >= MIN_PREFIX.v4 && n <= 32 ? `${host}/${n}` : null;
    }
    return `${host.split('.').slice(0, 3).join('.')}.0/24`;
  }
  if (isIPv6(host)) {
    if (len !== undefined) {
      const n = Number(len);
      return Number.isInteger(n) && n >= MIN_PREFIX.v6 && n <= 128 ? `${host}/${n}` : null;
    }
    const full = host.includes('::') ? host.split('::') : null;
    const left = (full ? full[0] : host).split(':').filter(Boolean);
    const right = full && full[1] ? full[1].split(':') : [];
    const groups = full ? [...left, ...Array(8 - left.length - right.length).fill('0'), ...right] : left;
    return `${groups.slice(0, 3).map((g) => g.replace(/^0+(?=.)/, '')).join(':')}::/48`;
  }
  return null;
}

interface OriginSummary {
  asn: string;
  org: string | null;
  firstSeen: string;
  lastSeen: string;
  peers: number;
  prefixes: string[];
}

interface RawOrigin {
  origin: number | string;
  prefixes?: { prefix: string; timelines?: { starttime: string; endtime: string; full_peers_seeing?: number }[] }[];
}

/** One origin AS: when it was first and last seen announcing the prefix. Weak routes (few peers, too-short prefixes) give null. */
function summarizeOrigin(entry: RawOrigin, minLen: number): OriginSummary | null {
  const accepted = (entry.prefixes ?? []).filter((p) => Number.parseInt(p.prefix.split('/')[1], 10) >= minLen);
  const times = accepted.flatMap((p) => p.timelines ?? []);
  if (times.length === 0) {
    return null;
  }
  const maxPeers = Math.max(...times.map((t) => t.full_peers_seeing ?? 0));
  if (maxPeers < MIN_PEERS) {
    return null;
  }
  return {
    asn: String(entry.origin),
    org: null,
    firstSeen: times.reduce((m, t) => (t.starttime < m ? t.starttime : m), times[0].starttime),
    lastSeen: times.reduce((m, t) => (t.endtime > m ? t.endtime : m), times[0].endtime),
    peers: Math.round(maxPeers),
    prefixes: accepted.map((p) => p.prefix),
  };
}

const BASE = 'https://stat.ripe.net/data';

async function lookupAsnHistory(input: string, opts: { fetchFn?: FetchLike; signal?: AbortSignal } = {}): Promise<{ prefix: string; history: OriginSummary[] }> {
  const prefix = toPrefix(input);
  if (!prefix) {
    throw new NetError('invalid-input', `Not an IP address or prefix: ${input}`);
  }
  const minLen = prefix.includes(':') ? MIN_PREFIX.v6 : MIN_PREFIX.v4;
  const data = await fetchJson<{ data?: { by_origin?: RawOrigin[] } }>(
    `${BASE}/routing-history/data.json?resource=${encodeURIComponent(prefix)}&min_peers_seeing=${MIN_PEERS}&sourceapp=virki`,
    { timeoutMs: 30000, ...opts },
  );
  const history = (data.data?.by_origin ?? [])
    .map((e) => summarizeOrigin(e, minLen))
    .filter((e): e is OriginSummary => e !== null)
    .sort((a, b) => b.lastSeen.localeCompare(a.lastSeen));
  if (history.length === 0) {
    throw new NetError('no-result', `No announcements found for ${prefix}`);
  }
  // Names are a bonus: a failure leaves the AS number alone.
  await Promise.all(history.map(async (row) => {
    try {
      const overview = await fetchJson<{ data?: { holder?: string } }>(`${BASE}/as-overview/data.json?resource=AS${row.asn}&sourceapp=virki`, { timeoutMs: 6000, ...opts });
      const holder = overview.data?.holder;
      row.org = holder ? (holder.includes(' - ') ? holder.slice(holder.indexOf(' - ') + 3).trim() : holder.trim()) : null;
    }
    catch { /* keep null */ }
  }));
  return { prefix, history };
}

function formatAsnHistory(result: { prefix: string; history: OriginSummary[] }): string {
  const day = (s: string) => s.slice(0, 10);
  return [
    result.prefix,
    '',
    ...result.history.map((h) => `AS${h.asn}${h.org ? ` ${h.org}` : ''}\n  ${day(h.firstSeen)} -> ${day(h.lastSeen)}, ${h.peers} peers\n  ${h.prefixes.join(', ')}`),
  ].join('\n');
}
