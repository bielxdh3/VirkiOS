import { describe, expect, it } from 'vitest';
import { fakeFetch } from '../_net-utils/fake-fetch';
import { jitter, mbps, median, runSpeedTest } from './service';

describe('math', () => {
  it('converts bytes and time to megabits per second', () => expect(mbps(12_500_000, 1000)).toBe(100));
  it('does not divide by zero', () => expect(mbps(100, 0)).toBe(0));
  it('takes the median of odd and even lists', () => {
    expect(median([5, 1, 3])).toBe(3);
    expect(median([1, 2, 3, 10])).toBe(2.5);
    expect(median([])).toBe(0);
  });
  it('measures jitter as the mean step', () => expect(jitter([10, 20, 10, 30])).toBeCloseTo((10 + 10 + 20) / 3));
});

describe('runSpeedTest', () => {
  it('measures latency, download and upload against Cloudflare', async () => {
    const calls: string[] = [];
    let t = 0;
    // every request "takes" 100 ms on the injected clock
    const now = () => (t += 50);
    const fetchFn = fakeFetch({
      'bytes=0': () => new Response(new Uint8Array(0)),
      '__down?bytes=5': () => new Response(new Uint8Array(2000)),
      '__up': () => new Response('ok'),
      'cdn-cgi/trace': 'ip=1.2.3.4\nloc=BR\ncolo=GRU\n',
    }, calls);
    const result = await runSpeedTest({ size: 'small', fetchFn, now });
    expect(calls.filter((c) => c.includes('bytes=0'))).toHaveLength(10);
    expect(calls.filter((c) => c.includes('__up'))).toHaveLength(3);
    expect(result.latencyMs).toBe(50);
    expect(result.upMbps).toBeCloseTo((2e6 * 8) / 0.05 / 1e6);
    expect(result).toMatchObject({ ip: '1.2.3.4', country: 'BR', colo: 'GRU' });
  });

  it('reports progress up to 1', async () => {
    const seen: number[] = [];
    const fetchFn = fakeFetch({ 'bytes=0': () => new Response(''), '__down?bytes=5': () => new Response(new Uint8Array(10)), '__up': () => new Response('ok'), trace: 'ip=1.1.1.1' });
    await runSpeedTest({ size: 'small', fetchFn, progress: (f) => seen.push(f) });
    expect(seen.at(-1)).toBe(1);
  });

  it('fails when the server cannot be reached', async () => {
    await expect(runSpeedTest({ fetchFn: fakeFetch({}) })).rejects.toMatchObject({ code: 'network' });
  });

  it('fails with upstream-error on a bad download', async () => {
    const fetchFn = fakeFetch({ 'bytes=0': () => new Response(''), '__down': () => new Response('', { status: 503 }) });
    await expect(runSpeedTest({ fetchFn })).rejects.toMatchObject({ code: 'upstream-error' });
  });
});
