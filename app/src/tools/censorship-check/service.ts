import { runGlobalping } from '../_net-utils/globalping';
import { NetError, isDomain, normalizeHost, type FetchLike } from '../_net-utils/net';
import { probeLabel } from '../globalping-ping/service';

export { checkAccess, formatAccess, classify, CENSORSHIP_COUNTRIES };

/** Countries where blocking of websites is often reported, plus a few others to compare with. */
const CENSORSHIP_COUNTRIES = ['CN', 'RU', 'IR', 'TR', 'SA', 'AE', 'VN', 'IN', 'BR', 'DE', 'US'];

type Verdict = 'reachable' | 'error-status' | 'unreachable';

/** What one probe saw: a normal answer, an HTTP error code, or no answer at all (blocked, or the site is down). */
function classify(status: string, httpStatus?: number): Verdict {
  if (status !== 'finished' || !httpStatus) {
    return 'unreachable';
  }
  return httpStatus >= 400 ? 'error-status' : 'reachable';
}

async function checkAccess(input: string, countries: string[], opts: { fetchFn?: FetchLike; signal?: AbortSignal; pollMs?: number } = {}) {
  const host = normalizeHost(input);
  if (!host || !isDomain(host)) {
    throw new NetError('invalid-input', `Not a domain: ${input}`);
  }
  const probes = await runGlobalping('http', host, countries, { ...opts, measurementOptions: { request: { method: 'HEAD', path: '/', host }, protocol: 'HTTPS' } });
  return { host, rows: probes.map((p) => ({ label: probeLabel(p), verdict: classify(p.status, p.httpStatus), httpStatus: p.httpStatus })) };
}

function formatAccess(result: Awaited<ReturnType<typeof checkAccess>>, label: (key: Verdict) => string): string {
  return [result.host, '', ...result.rows.map((r) => `${r.label}: ${label(r.verdict)}${r.httpStatus ? ` (HTTP ${r.httpStatus})` : ''}`)].join('\n');
}
