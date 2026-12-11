import { NetError, fetchTimeout, type FetchLike } from '../_net-utils/net';

export { parseTrace, RULE_HOSTS, runRuleTest, formatRuleTest };
export type { RuleRow };

/** Twelve test sites behind Cloudflare. Each answers with the address and country it saw you coming from. */
const RULE_HOSTS = Array.from({ length: 12 }, (_, i) => `ptest-${i + 1}.ipcheck.ing`);

/** `/cdn-cgi/trace` is `key=value` per line. */
function parseTrace(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split('\n')) {
    const i = line.indexOf('=');
    if (i > 0) {
      out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
    }
  }
  return out;
}

interface RuleRow {
  host: string;
  ip?: string;
  country?: string;
  colo?: string;
  failed?: boolean;
}

/** Asks each test site who you look like; your proxy or VPN rules decide which route each request takes. */
async function runRuleTest(opts: { fetchFn?: FetchLike; signal?: AbortSignal; hosts?: string[] } = {}): Promise<RuleRow[]> {
  const rows = await Promise.all((opts.hosts ?? RULE_HOSTS).map(async (host): Promise<RuleRow> => {
    try {
      const response = await fetchTimeout(`https://${host}/cdn-cgi/trace`, { timeoutMs: 8000, cache: 'no-store', fetchFn: opts.fetchFn, signal: opts.signal });
      if (!response.ok) {
        return { host, failed: true };
      }
      const trace = parseTrace(await response.text());
      return trace.ip ? { host, ip: trace.ip, country: trace.loc, colo: trace.colo } : { host, failed: true };
    }
    catch (error) {
      if (opts.signal?.aborted) {
        throw error;
      }
      return { host, failed: true };
    }
  }));
  if (rows.every((r) => r.failed)) {
    throw new NetError('network', 'No test site answered');
  }
  return rows;
}

function formatRuleTest(rows: RuleRow[], failed: string, unique: (n: number) => string): string {
  const ips = new Set(rows.filter((r) => r.ip).map((r) => r.ip));
  return [
    ...rows.map((r) => (r.failed ? `${r.host}: ${failed}` : `${r.host}: ${r.ip} (${r.country ?? '?'}${r.colo ? `, ${r.colo}` : ''})`)),
    '',
    unique(ips.size),
  ].join('\n');
}
