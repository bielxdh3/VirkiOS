import { describe, expect, it } from 'vitest';
import {
  parseToolSmokeShard,
  parseToolSmokeWorkers,
  selectToolSmokeShard,
  smokeBentoPdfToolCheckTimeoutMs,
  smokeToolCheckTimeoutMs,
  smokeToolCheckTimeoutMsForSubApp,
  smokeToolFunctionalOutputTimeoutMs,
  smokeToolObservationWindowMs,
  smokeFailureScreenshotTimeoutMs,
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

  it('gives the slow BentoPDF sub-app a separate bounded route deadline', () => {
    expect(smokeBentoPdfToolCheckTimeoutMs).toBe(50_000);
    expect(smokeToolCheckTimeoutMsForSubApp('bentopdf')).toBe(50_000);
    expect(smokeToolCheckTimeoutMsForSubApp('omnitools')).toBe(40_000);
    expect(smokeToolCheckTimeoutMsForSubApp()).toBe(40_000);
  });

  it('keeps passive navigation observation within a five-second window', () => {
    expect(smokeToolObservationWindowMs).toBe(5_000);
    expect(smokeToolObservationWindowMs).toBeLessThan(smokeToolCheckTimeoutMs);
  });

  it('bounds failure screenshot capture so one failed tool does not stall its shard', () => {
    expect(smokeFailureScreenshotTimeoutMs).toBe(2_000);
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
