import { describe, expect, it } from 'vitest';
import {
  parseToolSmokeShard,
  parseToolSmokeWorkers,
  selectToolSmokeShard,
  smokeToolCheckTimeoutMs,
  smokeToolLocatorTimeoutMs,
  smokeToolFunctionalOutputTimeoutMs,
  smokeToolObservationWindowMs,
  smokeFailureScreenshotTimeoutMs,
  smokeToolTimeouts,
} from './tools-smoke-scheduling';
import { smokeToolLabelTimeoutMs, smokeToolNavigationTimeoutMs } from './tools-smoke-navigation';

describe('catalog smoke scheduling', () => {
  it('distributes every catalog route across shards exactly once', () => {
    const routes = Array.from({ length: 832 }, (_, index) => `/tool-${index}`);
    const shards = Array.from({ length: 8 }, (_, index) => selectToolSmokeShard(routes, index, 8));
    const assigned = shards.flatMap((shard) => shard.map(({ globalIndex }) => globalIndex)).sort((a, b) => a - b);

    expect(shards.map((shard) => shard.length)).toEqual(Array.from({ length: 8 }, () => 104));
    expect(assigned).toEqual(routes.map((_, index) => index));
    expect(shards[0].map(({ route }) => route)).toEqual(routes.filter((_, index) => index % 8 === 0));
  });

  it('covers navigation, label, functional output, and observation waits within the per-tool deadline', () => {
    expect(smokeToolCheckTimeoutMs).toBe(40_000);
    expect(smokeToolFunctionalOutputTimeoutMs).toBe(10_000);
    expect(smokeToolCheckTimeoutMs).toBeGreaterThanOrEqual(
      smokeToolNavigationTimeoutMs + smokeToolLabelTimeoutMs + smokeToolFunctionalOutputTimeoutMs + smokeToolObservationWindowMs,
    );
  });

  it('allows the background replacement model its documented run time without skipping output checks', () => {
    const timeouts = smokeToolTimeouts('/replace-background');

    expect(timeouts.functionalOutput).toBeGreaterThanOrEqual(60_000);
    expect(timeouts.check).toBeGreaterThanOrEqual(
      smokeToolNavigationTimeoutMs + smokeToolLabelTimeoutMs + timeouts.functionalOutput + smokeToolObservationWindowMs,
    );
    expect(timeouts.locator).toBeGreaterThanOrEqual(timeouts.functionalOutput);
    expect(smokeToolTimeouts('/slugify-string')).toEqual({
      check: smokeToolCheckTimeoutMs,
      locator: smokeToolLocatorTimeoutMs,
      functionalOutput: smokeToolFunctionalOutputTimeoutMs,
    });
  });

  it('keeps passive navigation observation within a five-second window', () => {
    expect(smokeToolObservationWindowMs).toBe(5_000);
    expect(smokeToolObservationWindowMs).toBeLessThan(smokeToolCheckTimeoutMs);
  });

  it('bounds failure screenshot capture so one failed tool does not stall its shard', () => {
    expect(smokeFailureScreenshotTimeoutMs).toBe(2_000);
  });

  it('provides fake media devices while scoping secure-origin simulation to Compose', async () => {
    const smokeScheduling = await import('./tools-smoke-scheduling').catch(() => undefined);
    const smokeBrowserLaunchArgs = Reflect.get(smokeScheduling ?? {}, 'smokeBrowserLaunchArgs') as
      | ((baseUrl: string, target: string) => string[])
      | undefined;
    expect(smokeBrowserLaunchArgs, 'smokeBrowserLaunchArgs should scope secure-origin simulation to Compose').toBeTypeOf('function');
    if (!smokeBrowserLaunchArgs) return;

    const fakeMediaArgs = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'];
    expect(smokeBrowserLaunchArgs('http://virki-os:8080/', 'compose'))
      .toEqual([...fakeMediaArgs, '--unsafely-treat-insecure-origin-as-secure=http://virki-os:8080']);
    expect(smokeBrowserLaunchArgs('http://127.0.0.1:8473/', 'compose')).toEqual(fakeMediaArgs);
    expect(smokeBrowserLaunchArgs('https://util.biel.dev.br/', 'production')).toEqual(fakeMediaArgs);
  });

  it('waits for every started worker after one rejects', async () => {
    const smokeScheduling = await import('./tools-smoke-scheduling').catch(() => undefined);
    const settleSmokeWorkers = Reflect.get(smokeScheduling ?? {}, 'settleSmokeWorkers') as
      | ((workers: readonly (() => Promise<void>)[]) => Promise<PromiseSettledResult<void>[]>)
      | undefined;
    expect(settleSmokeWorkers, 'settleSmokeWorkers should await all started workers').toBeTypeOf('function');
    if (!settleSmokeWorkers) return;

    const workerError = new Error('browser context failed to close');
    let finishSlowWorker!: () => void;
    let slowWorkerFinished = false;
    const results = settleSmokeWorkers([
      async () => { throw workerError; },
      async () => {
        await new Promise<void>((resolve) => { finishSlowWorker = resolve; });
        slowWorkerFinished = true;
      },
    ]);

    await Promise.resolve();
    expect(slowWorkerFinished).toBe(false);
    finishSlowWorker();
    const settled = await results;

    expect(slowWorkerFinished).toBe(true);
    expect(settled.map((result) => result.status)).toEqual(['rejected', 'fulfilled']);
    expect(settled[0]).toMatchObject({ status: 'rejected', reason: workerError });
  });

  it('rejects invalid shard configuration before starting a scan', () => {
    expect(() => parseToolSmokeShard('8', '8')).toThrow('between 0 and 7');
    expect(() => parseToolSmokeShard('0', '0')).toThrow('positive integer');
    expect(parseToolSmokeWorkers('1')).toBe(1);
    expect(parseToolSmokeWorkers('2')).toBe(2);
    expect(parseToolSmokeWorkers('4')).toBe(4);
    expect(() => parseToolSmokeWorkers('5')).toThrow('from 1 to 4');
  });
});
