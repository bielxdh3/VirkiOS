export const smokeToolCheckTimeoutMs = 20_000;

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

export function selectToolSmokeShard<T>(
  routes: readonly T[],
  shardIndex: number,
  shardCount: number,
): ToolSmokeShardAssignment<T>[] {
  const { index, count } = parseToolSmokeShard(String(shardIndex), String(shardCount));
  return routes.flatMap((route, globalIndex) => globalIndex % count === index ? [{ route, globalIndex }] : []);
}
