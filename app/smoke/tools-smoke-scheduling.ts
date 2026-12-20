export const smokeToolCheckTimeoutMs = 40_000;
export const smokeBentoPdfToolCheckTimeoutMs = 50_000;
export const smokeToolFunctionalOutputTimeoutMs = 10_000;
export const smokeToolObservationWindowMs = 5_000;
export const smokeFailureScreenshotTimeoutMs = 2_000;

export function smokeToolCheckTimeoutMsForSubApp(subApp?: string): number {
  return subApp === 'bentopdf' ? smokeBentoPdfToolCheckTimeoutMs : smokeToolCheckTimeoutMs;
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
