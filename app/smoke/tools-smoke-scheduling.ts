export const smokeToolCheckTimeoutMs = 40_000;
export const smokeToolLocatorTimeoutMs = 10_000;
export const smokeToolFunctionalOutputTimeoutMs = 10_000;
export const smokeToolObservationWindowMs = 5_000;
export const smokeFailureScreenshotTimeoutMs = 2_000;

export function smokeToolTimeouts(path: string): { check: number; locator: number; functionalOutput: number } {
  // RMBG-1.4 is about 45 MB and the tool says its first run can take a minute.
  if (path === '/replace-background') return { check: 120_000, locator: 75_000, functionalOutput: 75_000 };
  return { check: smokeToolCheckTimeoutMs, locator: smokeToolLocatorTimeoutMs, functionalOutput: smokeToolFunctionalOutputTimeoutMs };
}

export function smokeBrowserLaunchArgs(baseUrl: string, target: string): string[] {
  const args = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'];
  if (target !== 'compose') return args;
  const url = new URL(baseUrl);
  if (url.protocol !== 'http:' || url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]') return args;

  // Compose uses a non-loopback HTTP hostname; match the secure context used by production without changing its headers.
  return [...args, `--unsafely-treat-insecure-origin-as-secure=${url.origin}`];
}

export async function settleSmokeWorkers(
  workers: readonly (() => Promise<void>)[],
): Promise<PromiseSettledResult<void>[]> {
  return Promise.allSettled(workers.map((worker) => Promise.resolve().then(worker)));
}

export type ToolSmokeShardAssignment<T> = {
  route: T;
  globalIndex: number;
};

export function parseToolSmokeShard(indexValue?: string, countValue?: string): { index: number; count: number } {
  const index = Number(indexValue ?? '0');
  const count = Number(countValue ?? '1');

  if (!Number.isInteger(count) || count < 1) {
    throw new Error(`TOOL_SMOKE_SHARD_COUNT must be a positive integer; received ${countValue ?? '1'}.`);
  }
  if (!Number.isInteger(index) || index < 0 || index >= count) {
    throw new Error(`TOOL_SMOKE_SHARD_INDEX must be between 0 and ${count - 1}; received ${indexValue ?? '0'}.`);
  }

  return { index, count };
}

export function parseToolSmokeWorkers(value?: string): number {
  const workers = Number(value ?? '4');
  if (!Number.isInteger(workers) || workers < 1 || workers > 4) {
    throw new Error(`TOOL_SMOKE_WORKERS must be an integer from 1 to 4; received ${value ?? '4'}.`);
  }
  return workers;
}

export function selectToolSmokeShard<T>(
  routes: readonly T[],
  shardIndex: number,
  shardCount: number,
): ToolSmokeShardAssignment<T>[] {
  const { index, count } = parseToolSmokeShard(String(shardIndex), String(shardCount));
  return routes.flatMap((route, globalIndex) => globalIndex % count === index ? [{ route, globalIndex }] : []);
}
