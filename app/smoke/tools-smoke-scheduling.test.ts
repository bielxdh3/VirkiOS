import { describe, expect, it } from 'vitest';
import { parseToolSmokeShard, parseToolSmokeWorkers, selectToolSmokeShard, smokeToolCheckTimeoutMs } from './tools-smoke-scheduling';

describe('catalog smoke scheduling', () => {
  it('distributes every catalog route across shards exactly once', () => {
    const routes = Array.from({ length: 832 }, (_, index) => `/tool-${index}`);
    const shards = Array.from({ length: 12 }, (_, index) => selectToolSmokeShard(routes, index, 12));
    const assigned = shards.flatMap((shard) => shard.map(({ globalIndex }) => globalIndex)).sort((a, b) => a - b);

    expect(shards.map((shard) => shard.length)).toEqual([70, 70, 70, 70, 69, 69, 69, 69, 69, 69, 69, 69]);
    expect(assigned).toEqual(routes.map((_, index) => index));
    expect(shards[0].map(({ route }) => route)).toEqual(routes.filter((_, index) => index % 12 === 0));
  });

  it('uses a bounded 30-second per-tool deadline', () => {
    expect(smokeToolCheckTimeoutMs).toBe(30_000);
  });

  it('rejects invalid shard configuration before starting a scan', () => {
    expect(() => parseToolSmokeShard('8', '8')).toThrow('between 0 and 7');
    expect(() => parseToolSmokeShard('0', '0')).toThrow('positive integer');
    expect(parseToolSmokeWorkers('1')).toBe(1);
    expect(parseToolSmokeWorkers('4')).toBe(4);
    expect(() => parseToolSmokeWorkers('5')).toThrow('from 1 to 4');
  });
});
