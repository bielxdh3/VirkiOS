/** Globalping (api.globalping.io): runs ping, MTR and HTTP checks from probes in many countries. Open API, no key. */
import { NetError, fetchJson, fetchTimeout, type FetchLike } from './net';

export { runGlobalping, parseCountries, DEFAULT_COUNTRIES, MAX_COUNTRIES };
export type { GlobalpingProbe, GlobalpingType };

type GlobalpingType = 'ping' | 'mtr' | 'http';

interface GlobalpingProbe {
  country: string;
  city: string;
  network: string;
  asn: number | null;
  status: string;
  rawOutput: string;
  /** HTTP checks only. */
  httpStatus?: number;
}

const API = 'https://api.globalping.io/v1/measurements';
const DEFAULT_COUNTRIES = ['BR', 'US', 'DE', 'GB', 'JP', 'AU', 'ZA', 'IN'];
const MAX_COUNTRIES = 30;

/** "br, us;DE" becomes ["BR", "US", "DE"]: two letters each, no repeats. Anything else is dropped. */
function parseCountries(text: string): string[] {
  const codes = text.split(/[\s,;]+/).map((c) => c.trim().toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c));
  return [...new Set(codes)].slice(0, MAX_COUNTRIES);
}

interface RawResult {
  probe?: { country?: string; city?: string; network?: string; asn?: number };
  result?: { status?: string; rawOutput?: string | null; statusCode?: number };
}

const PUBLIC_TARGET = /^(?:[a-z0-9_-]+\.)+[a-z0-9-]{2,}$|^[0-9a-f:.]+$/i;

/** Creates a measurement and waits (up to `maxWaitMs`) until every probe has finished. */
async function runGlobalping(
  type: GlobalpingType,
  target: string,
  countries: string[],
  opts: { measurementOptions?: Record<string, unknown>; signal?: AbortSignal; fetchFn?: FetchLike; maxWaitMs?: number; pollMs?: number } = {},
): Promise<GlobalpingProbe[]> {
  if (!PUBLIC_TARGET.test(target) || countries.length === 0) {
    throw new NetError('invalid-input', `Bad target or countries: ${target}`);
  }
  const { signal, fetchFn, maxWaitMs = 30000, pollMs = 1000 } = opts;
  const created = await fetchTimeout(API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type, target, locations: countries.map((country) => ({ country })), measurementOptions: opts.measurementOptions }),
    timeoutMs: 10000,
    signal,
    fetchFn,
  });
  if (created.status === 429) {
    throw new NetError('upstream-error', 'Globalping rate limit reached (HTTP 429)');
  }
  if (!created.ok) {
    throw new NetError('upstream-error', `Globalping answered HTTP ${created.status}`);
  }
  const { id } = (await created.json()) as { id?: string };
  if (!id) {
    throw new NetError('upstream-error', 'Globalping gave no measurement id');
  }
  const deadline = Date.now() + maxWaitMs;
  for (;;) {
    await new Promise((resolve) => setTimeout(resolve, pollMs));
    if (signal?.aborted) {
      throw new NetError('network', 'Aborted');
    }
    const data = await fetchJson<{ status?: string; results?: RawResult[] }>(`${API}/${id}`, { timeoutMs: 10000, signal, fetchFn });
    if (data.status !== 'in-progress' || Date.now() > deadline) {
      const probes = (data.results ?? []).map((r): GlobalpingProbe => ({
        country: r.probe?.country ?? '',
        city: r.probe?.city ?? '',
        network: r.probe?.network ?? '',
        asn: r.probe?.asn ?? null,
        status: r.result?.status === 'in-progress' ? 'failed' : (r.result?.status ?? 'failed'),
        rawOutput: r.result?.rawOutput ?? '',
        httpStatus: r.result?.statusCode,
      }));
      if (probes.length === 0) {
        throw new NetError('no-result', 'Globalping returned no probes');
      }
      return probes;
    }
  }
}
