// Adapted from MyIP (https://github.com/jason5ng32/MyIP/blob/bca3c668bd3b7fbd11a6d062bee1a10eb1ee28cf/frontend/components/ConnectivityTest.vue), AGPL-3.0.
import type { FetchLike } from '../_net-utils/net';

export { DEFAULT_SITES, parseSites, probeSite, runConnectivity, formatConnectivity, MAX_SITES };
export type { SiteResult };

const MAX_SITES = 60;
const DEFAULT_SITES = [
  'https://www.google.com/favicon.ico',
  'https://www.youtube.com/favicon.ico',
  'https://github.com/favicon.ico',
  'https://speed.cloudflare.com/favicon.ico',
  'https://claude.com/favicon.ico',
  'https://chatgpt.com/favicon.ico',
  'https://res.wx.qq.com/a/wx_fed/assets/res/NTI4MWU5.ico',
];

/** One address per line; a bare host becomes `https://host/favicon.ico`. Only http(s), no repeats, at most 60. */
function parseSites(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) {
      continue;
    }
    try {
      const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(line) ? line : `https://${line}${line.includes('/') ? '' : '/favicon.ico'}`);
      if (/^https?:$/.test(url.protocol) && url.hostname.includes('.') && !out.includes(url.href)) {
        out.push(url.href);
      }
    }
    catch { /* not an address */ }
  }
  return out.slice(0, MAX_SITES);
}

interface SiteResult {
  url: string;
  ok: boolean;
  /** Best time over the rounds, in ms. */
  ms?: number;
}

/** A GET with no-cors: any answer means the site can be reached, whatever its content. */
async function probeSite(url: string, opts: { fetchFn?: FetchLike; signal?: AbortSignal; timeoutMs?: number; now?: () => number } = {}): Promise<number | null> {
  const timer = new AbortController();
  const handle = setTimeout(() => timer.abort(), opts.timeoutMs ?? 3600);
  const onAbort = () => timer.abort();
  opts.signal?.addEventListener('abort', onAbort);
  const now = opts.now ?? (() => performance.now());
  const t0 = now();
  try {
    await (opts.fetchFn ?? globalThis.fetch.bind(globalThis))(url, { mode: 'no-cors', method: 'GET', cache: 'no-store', signal: timer.signal });
    return Math.round(now() - t0);
  }
  catch {
    return null;
  }
  finally {
    clearTimeout(handle);
    opts.signal?.removeEventListener('abort', onAbort);
  }
}

/** Every site `rounds` times (one round after another); a site counts as reachable if any round got through. */
async function runConnectivity(urls: string[], rounds: number, opts: { fetchFn?: FetchLike; signal?: AbortSignal; now?: () => number } = {}): Promise<SiteResult[]> {
  const best = new Map<string, number>();
  for (let round = 0; round < rounds; round++) {
    await Promise.all(urls.map(async (url) => {
      const ms = await probeSite(url, opts);
      if (ms !== null) {
        best.set(url, Math.min(best.get(url) ?? Infinity, ms));
      }
    }));
  }
  return urls.map((url) => (best.has(url) ? { url, ok: true, ms: best.get(url) } : { url, ok: false }));
}

function formatConnectivity(results: SiteResult[], labels: { ok: string; failed: string; summary: (ok: number, total: number) => string }): string {
  const ok = results.filter((r) => r.ok).length;
  return [...results.map((r) => `${new URL(r.url).hostname}: ${r.ok ? `${labels.ok} ${r.ms} ms` : labels.failed}`), '', labels.summary(ok, results.length)].join('\n');
}
