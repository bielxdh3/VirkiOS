// Adapted from MyIP (https://github.com/jason5ng32/MyIP/tree/bca3c668bd3b7fbd11a6d062bee1a10eb1ee28cf/frontend/utils/dnsleaks), AGPL-3.0.
import { NetError, fetchTimeout, isIP, type FetchLike } from '../_net-utils/net';

export { PROVIDERS, runDnsLeakTest, randomLabel, pickDnsIp, pickBrowserleaksIp, pickIpleakIp, parseRemoteAddress, summarizeLeaks };
export type { LeakProvider, LeakRow };

interface Ctx { fetchFn?: FetchLike; signal?: AbortSignal }
interface LeakProvider {
  id: string;
  name: string;
  run: (ctx: Ctx) => Promise<string>;
}
interface LeakRow {
  provider: string;
  ip?: string;
  org?: string;
  country?: string;
  failed?: boolean;
}

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
/** A fresh random name, so the DNS lookup behind it cannot come from a cache. */
function randomLabel(length: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}

const getJson = async <T>(url: string, ctx: Ctx, timeoutMs = 8000): Promise<T> => {
  const r = await fetchTimeout(url, { timeoutMs, ...ctx });
  if (!r.ok) {
    throw new NetError('upstream-error', `HTTP ${r.status} from ${new URL(url).hostname}`);
  }
  return (await r.json()) as T;
};

/** bash.ws: the first entry it marks as a resolver. */
const pickDnsIp = (entries: unknown): string | null => {
  if (!Array.isArray(entries)) {
    return null;
  }
  const hit = entries.find((e) => e?.type === 'dns' && typeof e.ip === 'string');
  return hit ? hit.ip : null;
};

/** browserleaks: the keys are the resolver addresses. */
const pickBrowserleaksIp = (data: unknown): string | null => {
  if (!data || typeof data !== 'object') {
    return null;
  }
  const ips = Object.keys(data).filter((ip) => Array.isArray((data as Record<string, unknown>)[ip]) && ((data as Record<string, unknown[]>)[ip]).length > 0).sort();
  return ips[0] ?? null;
};

/** ipleak: the address seen most often. */
const pickIpleakIp = (ipMap: unknown): string | null => {
  if (!ipMap || typeof ipMap !== 'object') {
    return null;
  }
  let top: string | null = null;
  let topCount = -1;
  for (const [ip, count] of Object.entries(ipMap)) {
    const n = Number(count);
    if (Number.isFinite(n) && n > topCount) {
      topCount = n;
      top = ip;
    }
  }
  return top;
};

/** myipstack answers `name:ip:port`. */
const parseRemoteAddress = (text: string): string | null => {
  const t = text.trim();
  const first = t.indexOf(':');
  const last = t.lastIndexOf(':');
  return first < 0 || last <= first ? null : t.slice(first + 1, last) || null;
};

const need = (ip: string | null | undefined, name: string): string => {
  if (!ip) {
    throw new NetError('no-result', `${name}: no resolver address in the answer`);
  }
  return ip;
};

const PROVIDERS: LeakProvider[] = [
  {
    id: 'bashws', name: 'bash.ws',
    run: async (ctx) => {
      const id = (await (await fetchTimeout('https://bash.ws/id', { timeoutMs: 8000, ...ctx })).text()).trim();
      if (!/^[a-z0-9]{1,63}$/i.test(id)) {
        throw new NetError('upstream-error', 'bash.ws: bad test id');
      }
      await fetchTimeout(`https://ex.1.${id}.bash.ws/css/z.css`, { mode: 'no-cors', timeoutMs: 2500, ...ctx }).catch(() => {});
      return need(pickDnsIp(await getJson(`https://bash.ws/dnsleak/test/${id}?json`, ctx)), 'bash.ws');
    },
  },
  { id: 'browserleaks', name: 'browserleaks.net', run: async (ctx) => need(pickBrowserleaksIp(await getJson(`https://${randomLabel(12)}.dns4.browserleaks.net/`, ctx)), 'browserleaks') },
  { id: 'ipleak', name: 'ipleak.net', run: async (ctx) => need(pickIpleakIp((await getJson<{ ip?: unknown }>(`https://${randomLabel(40)}-1.ipleak.net/dnsdetection/`, ctx)).ip), 'ipleak') },
  { id: 'fastly', name: 'fastly.com', run: async (ctx) => need((await getJson<{ dns_resolver_info?: { ip?: string } }>(`https://${Date.now()}${randomLabel(9)}.u.fastly-analytics.com/debug_resolver`, ctx)).dns_resolver_info?.ip, 'fastly') },
  { id: 'every1dns', name: 'every1dns.net', run: async (ctx) => need((await getJson<{ ip?: string }>(`https://${crypto.randomUUID()}.map.help.every1dns.net/`, ctx)).ip, 'every1dns') },
  { id: 'ipapi', name: 'ip-api.com', run: async (ctx) => need((await getJson<{ dns?: { ip?: string } }>(`https://${Date.now()}${randomLabel(9)}.edns.ip-api.com/json`, ctx)).dns?.ip, 'ip-api') },
  {
    id: 'myipstack', name: 'dns.myipstack.com',
    run: async (ctx) => {
      const label = `${Date.now()}${randomLabel(9)}`;
      const r = await fetchTimeout(`https://${label}.dns.myipstack.com/getRemoteAddress?name=${label}`, { timeoutMs: 8000, ...ctx });
      return need(parseRemoteAddress(await r.text()), 'myipstack');
    },
  },
];

/** Each provider twice at most; a bad address counts as a failed attempt. Then the owner of each resolver address (ipapi.is, best effort). */
async function runDnsLeakTest(ctx: Ctx & { providers?: LeakProvider[] } = {}): Promise<LeakRow[]> {
  const rows = await Promise.all((ctx.providers ?? PROVIDERS).map(async (p): Promise<LeakRow> => {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const ip = await p.run(ctx);
        if (isIP(ip)) {
          return { provider: p.name, ip };
        }
      }
      catch {
        if (ctx.signal?.aborted) {
          throw new NetError('network', 'Aborted');
        }
      }
    }
    return { provider: p.name, failed: true };
  }));
  if (rows.every((r) => r.failed)) {
    throw new NetError('network', 'No provider answered');
  }
  await Promise.all([...new Set(rows.map((r) => r.ip).filter(Boolean))].map(async (ip) => {
    try {
      // The free tier answers `asn: "AS19281 Quad9"` and `country: "Switzerland"`; the keyed API nests them.
      const d = await getJson<{ asn?: string | { org?: string }; country?: string; location?: { country_code?: string } }>(`https://api.ipapi.is/?q=${encodeURIComponent(ip as string)}`, ctx, 6000);
      const org = typeof d.asn === 'string' ? d.asn.replace(/^AS\d+\s*/, '') : d.asn?.org;
      rows.filter((r) => r.ip === ip).forEach((r) => { r.org = org || undefined; r.country = d.location?.country_code ?? d.country; });
    }
    catch { /* the owner is a bonus */ }
  }));
  return rows;
}

/** The distinct resolver addresses and how many belong to each organisation. */
function summarizeLeaks(rows: LeakRow[]): { resolvers: string[]; orgs: string[] } {
  const ok = rows.filter((r) => r.ip);
  return { resolvers: [...new Set(ok.map((r) => r.ip as string))], orgs: [...new Set(ok.map((r) => r.org).filter((o): o is string => Boolean(o)))] };
}
