import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const mergeScript = resolve(process.cwd(), 'smoke', 'merge-tools-smoke-reports.mjs');
const getBuiltinModule = Reflect.get(process, 'getBuiltinModule') as ((name: string) => unknown) | undefined;
const nativeChildProcess = getBuiltinModule?.call(process, 'node:child_process');
const nativeSpawnSync = Reflect.get(nativeChildProcess ?? {}, 'spawnSync') as
  | ((command: string, args: string[], options: { encoding: 'utf8' }) => {
    error?: Error;
    status: number | null;
    stderr: string;
    stdout: string;
  })
  | undefined;

describe('smoke report aggregation across rerun attempts', () => {
  it('keeps seven successful prior shards and selects the retried shard report', () => {
    expect(nativeSpawnSync, 'native Node spawnSync should be available').toBeTypeOf('function');
    if (!nativeSpawnSync) return;

    const source = `
      import { spawnSync } from 'node:child_process';
      import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
      import { tmpdir } from 'node:os';
      import { join } from 'node:path';

      function writeShardArtifact(root, attempt, shardIndex, path, status) {
        const artifactName = 'virki-tools-smoke-987654321-' + attempt + '-shard-' + shardIndex;
        const shardDirectory = join(root, artifactName, 'shard-' + shardIndex);
        mkdirSync(shardDirectory, { recursive: true });
        writeFileSync(join(shardDirectory, 'tool-smoke.json'), JSON.stringify({
          baseUrl: 'http://virki-os:8080',
          catalogSource: 'test catalog',
          catalogTotal: 8,
          shardCount: 8,
          shardIndex,
          startedAt: '2026-12-20T19:00:0' + shardIndex + 'Z',
          results: [{
            path,
            url: 'http://virki-os:8080' + path,
            kind: 'text',
            status,
            functional: { kind: 'text', status },
          }],
        }));
      }

      const outputDirectory = mkdtempSync(join(tmpdir(), 'virki-smoke-attempts-'));
      try {
        for (let shardIndex = 0; shardIndex < 7; shardIndex += 1) {
          writeShardArtifact(outputDirectory, 1, shardIndex, '/tool-' + shardIndex, 'passed');
        }
        writeShardArtifact(outputDirectory, 1, 7, '/stale-shard-7', 'failed');
        writeShardArtifact(outputDirectory, 2, 7, '/tool-7', 'passed');

        const result = spawnSync(process.execPath, [${JSON.stringify(mergeScript)}, '8'], {
          env: { ...process.env, TOOL_SMOKE_OUTPUT_DIR: outputDirectory },
          encoding: 'utf8',
        });
        const report = JSON.parse(readFileSync(join(outputDirectory, 'tool-smoke.json'), 'utf8'));
        process.stdout.write(JSON.stringify({ status: result.status, stderr: result.stderr, report }));
      } finally {
        rmSync(outputDirectory, { recursive: true, force: true });
      }
    `;

    const result = nativeSpawnSync(process.execPath, ['--input-type=module', '-e', source], { encoding: 'utf8' });

    expect(result.error).toBeUndefined();
    expect(result.status, result.stderr).toBe(0);
    const { status, stderr, report } = JSON.parse(result.stdout) as {
      status: number;
      stderr: string;
      report: {
        tested: number;
        passing: number;
        failing: number;
        shardReports: number;
        aggregationErrors: string[];
        results: { path: string }[];
      };
    };

    expect(status, stderr).toBe(0);
    expect(report).toMatchObject({
      tested: 8,
      passing: 8,
      failing: 0,
      shardReports: 8,
      aggregationErrors: [],
    });
    expect(report.results.map(({ path }) => path).sort()).toEqual([
      '/tool-0', '/tool-1', '/tool-2', '/tool-3', '/tool-4', '/tool-5', '/tool-6', '/tool-7',
    ]);
  });
});
