// Adapted from MyIP (https://github.com/jason5ng32/MyIP/blob/bca3c668bd3b7fbd11a6d062bee1a10eb1ee28cf/frontend/utils/features/adblock-test.js), AGPL-3.0.
import type { FetchLike } from '../_net-utils/net';
import type { ProbeGroup } from './probes';

export { buildPlan, probeRequest, runWithConcurrency, tally, blockingLayer, COSMETIC_BAITS, isBaitHidden };
export type { PlanItem, ProbeStatus };

type ProbeStatus = 'blocked' | 'open' | 'unknown';

interface PlanItem {
  id: string;
  groupId: string;
  vendorId: string;
  vendorName: string;
  kind: ProbeGroup['kind'];
  target: string;
  url: string | null;
}

const urlOf = (kind: ProbeGroup['kind'], target: string) => (kind === 'domain' ? `https://${target}/` : kind === 'script' ? target : null);

/** Every target of the chosen groups ("all" for every group), in list order. */
function buildPlan(groups: ProbeGroup[], scope: string): PlanItem[] {
  return groups
    .filter((g) => scope === 'all' || g.id === scope)
    .flatMap((g) => g.vendors.flatMap((v) => v.targets.map((target) => ({
      id: `${g.id}/${v.id}/${target}`, groupId: g.id, vendorId: v.id, vendorName: v.name ?? v.id, kind: g.kind, target, url: urlOf(g.kind, target),
    }))));
}

/**
 * One request with no cookies and no referrer. Any answer means the address is reachable ("open"); a refused request
 * means a blocker or a DNS filter stopped it ("blocked"); a request that hangs proves nothing ("unknown").
 */
async function probeRequest(url: string, opts: { timeoutMs?: number; fetchFn?: FetchLike } = {}): Promise<ProbeStatus> {
  const timer = new AbortController();
  const handle = setTimeout(() => timer.abort(), opts.timeoutMs ?? 8000);
  try {
    await (opts.fetchFn ?? globalThis.fetch.bind(globalThis))(url, { method: 'HEAD', mode: 'no-cors', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: timer.signal } as RequestInit);
    return 'open';
  }
  catch {
    return timer.signal.aborted ? 'unknown' : 'blocked';
  }
  finally {
    clearTimeout(handle);
  }
}

/** Runs the tasks with at most `limit` in flight. */
async function runWithConcurrency(tasks: (() => Promise<void>)[], limit: number): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < tasks.length) {
      await tasks[next++]();
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
}

/** Counts by status; `score` is the blocked share (0 to 100) of the requests that were answered, or null. */
function tally(statuses: ProbeStatus[]) {
  const counts = { total: statuses.length, blocked: 0, open: 0, unknown: 0, score: null as number | null };
  for (const s of statuses) {
    counts[s] += 1;
  }
  const answered = counts.blocked + counts.open;
  counts.score = answered ? Math.round((counts.blocked / answered) * 100) : null;
  return counts;
}

/**
 * Where the blocking most likely happens: a hidden bait means a browser extension ("browser"); blocked requests with
 * baits untouched mean DNS, VPN or router ("network"); nothing blocked means "none". Null when it cannot be said.
 */
function blockingLayer(requests: { blocked: number; open: number }, cosmetic: { blocked: number; open: number }): 'browser' | 'network' | 'none' | null {
  const hasRequests = requests.blocked + requests.open > 0;
  const hasCosmetic = cosmetic.blocked + cosmetic.open > 0;
  if (hasCosmetic && cosmetic.blocked > 0) {
    return 'browser';
  }
  if (!hasRequests) {
    return null;
  }
  if (requests.blocked === 0) {
    return hasCosmetic ? 'none' : null;
  }
  return hasCosmetic ? 'network' : null;
}

/** Bait elements, keyed by the targets of the "cosmetic" group: the names that cosmetic filters hide. */
const COSMETIC_BAITS: Record<string, { tag: string; className: string; attrs: Record<string, string> }> = {
  'ad-container': { tag: 'div', className: 'ad-banner adsbox ad-placement banner-ads textads', attrs: {} },
  'adsense-slot': { tag: 'ins', className: 'adsbygoogle', attrs: { 'data-ad-client': 'ca-pub-0000000000000000', 'data-ad-slot': '0000000000' } },
};

/** A bait counts as hidden when it was removed, collapsed or set to display none. */
const isBaitHidden = (b: { connected: boolean; offsetHeight: number; display: string; visibility: string }) =>
  !b.connected || b.offsetHeight === 0 || b.display === 'none' || b.visibility === 'hidden';
