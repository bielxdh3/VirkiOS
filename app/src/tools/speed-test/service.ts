import { NetError, fetchTimeout, type FetchLike } from '../_net-utils/net';
import { parseTrace } from '../rule-test/service';

export { mbps, median, jitter, runSpeedTest, SIZES };
export type { SpeedResult };

const BASE = 'https://speed.cloudflare.com';
/** Bytes per download / upload round for each size choice. */
const SIZES: Record<string, { down: number; up: number }> = { small: { down: 5e6, up: 2e6 }, medium: { down: 25e6, up: 8e6 }, large: { down: 100e6, up: 25e6 } };

/** Megabits per second for `bytes` moved in `ms`. */
const mbps = (bytes: number, ms: number): number => (ms > 0 ? (bytes * 8) / (ms / 1000) / 1e6 : 0);

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length === 0 ? 0 : sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/** Average distance between neighbouring latency samples. */
const jitter = (samples: number[]): number => (samples.length < 2 ? 0 : samples.slice(1).reduce((sum, v, i) => sum + Math.abs(v - samples[i]), 0) / (samples.length - 1));

interface SpeedResult {
  latencyMs: number;
  jitterMs: number;
  downMbps: number;
  upMbps: number;
  ip?: string;
  country?: string;
  colo?: string;
}

interface Opts { size?: string; fetchFn?: FetchLike; signal?: AbortSignal; progress?: (fraction: number) => void; now?: () => number }

/**
 * Measures against Cloudflare's speed test servers: 10 empty requests for latency, 3 downloads and 3 uploads. The
 * median round is the result, so one slow start does not spoil it.
 */
async function runSpeedTest(opts: Opts = {}): Promise<SpeedResult> {
  const size = SIZES[opts.size ?? 'medium'] ?? SIZES.medium;
  const now = opts.now ?? (() => performance.now());
  const { fetchFn, signal } = opts;
  const step = (n: number) => opts.progress?.(n / 16);
  let n = 0;
  try {
    const latencies: number[] = [];
    for (let i = 0; i < 10; i++) {
      const t0 = now();
      const r = await fetchTimeout(`${BASE}/__down?bytes=0`, { cache: 'no-store', timeoutMs: 8000, fetchFn, signal });
      await r.arrayBuffer();
      latencies.push(now() - t0);
      step(++n);
    }
    const downs: number[] = [];
    for (let i = 0; i < 3; i++) {
      const t0 = now();
      const r = await fetchTimeout(`${BASE}/__down?bytes=${size.down}`, { cache: 'no-store', timeoutMs: 60000, fetchFn, signal });
      if (!r.ok) {
        throw new NetError('upstream-error', `Download answered HTTP ${r.status}`);
      }
      const bytes = (await r.arrayBuffer()).byteLength;
      downs.push(mbps(bytes, now() - t0));
      step(++n);
    }
    const ups: number[] = [];
    const payload = new Uint8Array(size.up);
    for (let i = 0; i < 3; i++) {
      const t0 = now();
      const r = await fetchTimeout(`${BASE}/__up`, { method: 'POST', body: payload, cache: 'no-store', timeoutMs: 60000, fetchFn, signal });
      if (!r.ok) {
        throw new NetError('upstream-error', `Upload answered HTTP ${r.status}`);
      }
      ups.push(mbps(size.up, now() - t0));
      step(++n);
    }
    let trace: Record<string, string> = {};
    try {
      trace = parseTrace(await (await fetchTimeout(`${BASE}/cdn-cgi/trace`, { timeoutMs: 5000, fetchFn, signal })).text());
    }
    catch { /* the place is a bonus */ }
    return { latencyMs: median(latencies), jitterMs: jitter(latencies), downMbps: median(downs), upMbps: median(ups), ip: trace.ip, country: trace.loc, colo: trace.colo };
  }
  catch (error) {
    if (error instanceof TypeError || error instanceof RangeError) {
      throw new NetError('network', error.message);
    }
    throw error;
  }
}
