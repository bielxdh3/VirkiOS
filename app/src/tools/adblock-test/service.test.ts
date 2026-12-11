import { describe, expect, it } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { ADBLOCK_PROBE_GROUPS } from './probes';
import { blockingLayer, buildPlan, isBaitHidden, probeRequest, runWithConcurrency, tally } from './service';

describe('buildPlan', () => {
  it('turns domains and script addresses into URLs and gives cosmetic baits none', () => {
    const plan = buildPlan(ADBLOCK_PROBE_GROUPS, 'all');
    expect(plan.find((p) => p.kind === 'domain')!.url).toMatch(/^https:\/\/[^/]+\/$/);
    expect(plan.find((p) => p.kind === 'script')!.url).toMatch(/^https:\/\//);
    expect(plan.find((p) => p.kind === 'cosmetic')!.url).toBeNull();
  });
  it('keeps only the chosen group', () => {
    const plan = buildPlan(ADBLOCK_PROBE_GROUPS, 'ads');
    expect(plan.length).toBeGreaterThan(10);
    expect(new Set(plan.map((p) => p.groupId))).toEqual(new Set(['ads']));
  });
  it('has unique ids', () => {
    const plan = buildPlan(ADBLOCK_PROBE_GROUPS, 'all');
    expect(new Set(plan.map((p) => p.id)).size).toBe(plan.length);
  });
});

describe('probeRequest', () => {
  it('is open when the request gets any answer', async () => {
    expect(await probeRequest('https://a.test/', { fetchFn: async () => new Response('') })).toBe('open');
  });
  it('is blocked when the request is refused', async () => {
    expect(await probeRequest('https://a.test/', { fetchFn: async () => { throw new TypeError('Failed to fetch'); } })).toBe('blocked');
  });
  it('is unknown when it hangs', async () => {
    const hang = (_: string, init?: RequestInit) => new Promise<Response>((_res, rej) => init?.signal?.addEventListener('abort', () => rej(new DOMException('x', 'AbortError'))));
    expect(await probeRequest('https://a.test/', { timeoutMs: 10, fetchFn: hang })).toBe('unknown');
  });
});

describe('tally and layer', () => {
  it('scores the blocked share of the answered ones', () => {
    expect(tally(['blocked', 'open', 'open', 'blocked', 'unknown'])).toMatchObject({ blocked: 2, open: 2, unknown: 1, score: 50 });
    expect(tally(['unknown']).score).toBeNull();
  });
  it('names where the blocking happens', () => {
    expect(blockingLayer({ blocked: 5, open: 5 }, { blocked: 1, open: 1 })).toBe('browser');
    expect(blockingLayer({ blocked: 5, open: 5 }, { blocked: 0, open: 2 })).toBe('network');
    expect(blockingLayer({ blocked: 0, open: 5 }, { blocked: 0, open: 2 })).toBe('none');
    expect(blockingLayer({ blocked: 5, open: 5 }, { blocked: 0, open: 0 })).toBeNull();
  });
  it('sees a collapsed bait as hidden', () => {
    expect(isBaitHidden({ connected: true, offsetHeight: 0, display: 'block', visibility: 'visible' })).toBe(true);
    expect(isBaitHidden({ connected: true, offsetHeight: 50, display: 'block', visibility: 'visible' })).toBe(false);
  });
});

describe('runWithConcurrency', () => {
  it('never runs more than the limit at once', async () => {
    let active = 0;
    let max = 0;
    const task = async () => { active++; max = Math.max(max, active); await new Promise((r) => setTimeout(r, 2)); active--; };
    await runWithConcurrency(Array.from({ length: 20 }, () => task), 4);
    expect(max).toBe(4);
  });
});

describe('adblock-test tool', () => {
  it('has no input and offers every group as a scope', async () => {
    await import('./index');
    const config = vkToolConfigs().find((c) => c.id === 'adblock-test')!;
    expect(config.noInput).toBe(true);
    expect(config.options[0]).toMatchObject({ key: 'scope', values: ['all', 'ads', 'analytics', 'social', 'errors', 'oem', 'scripts', 'cosmetic'] });
  });
});

describe('adblock-test in an isolated page (regression: every site looked blocked)', () => {
  it('refuses to run instead of reporting false blocks', async () => {
    await import('./index');
    const config = vkToolConfigs().find((c) => c.id === 'adblock-test')!;
    (globalThis as { crossOriginIsolated?: boolean }).crossOriginIsolated = true;
    try {
      const result = await config.run({ id: 'texto' }, { scope: 'all' }, { signal: new AbortController().signal, progress: () => {} });
      expect(result).toMatchObject({ status: 'error', error: { code: 'isolated' } });
    }
    finally {
      delete (globalThis as { crossOriginIsolated?: boolean }).crossOriginIsolated;
    }
  });
});
