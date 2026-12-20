import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const outputDirectory = mkdtempSync(join(tmpdir(), 'virki-smoke-attempts-'));

function writeShardArtifact(attempt, shardIndex, path, status) {
  const artifactName = `virki-tools-smoke-987654321-${attempt}-shard-${shardIndex}`;
  const shardDirectory = join(outputDirectory, artifactName, `shard-${shardIndex}`);
  mkdirSync(shardDirectory, { recursive: true });
  writeFileSync(join(shardDirectory, 'tool-smoke.json'), JSON.stringify({
    baseUrl: 'http://virki-os:8080',
    catalogSource: 'test catalog',
    catalogTotal: 8,
    shardCount: 8,
    shardIndex,
    startedAt: `2026-12-20T19:00:0${shardIndex}Z`,
    results: [{
      path,
      url: `http://virki-os:8080${path}`,
      kind: 'text',
      status,
      functional: { kind: 'text', status },
    }],
  }));
}

try {
  for (let shardIndex = 0; shardIndex < 7; shardIndex += 1) {
    writeShardArtifact(1, shardIndex, `/tool-${shardIndex}`, 'passed');
  }
  writeShardArtifact(1, 7, '/stale-shard-7', 'failed');
  writeShardArtifact(2, 7, '/tool-7', 'passed');

  const result = spawnSync(process.execPath, [resolve('smoke/merge-tools-smoke-reports.mjs'), '8'], {
    env: { ...process.env, TOOL_SMOKE_OUTPUT_DIR: outputDirectory },
    encoding: 'utf8',
  });
  assert.equal(result.error, undefined);
  assert.equal(result.status, 0, result.stderr || result.stdout);

  const report = JSON.parse(readFileSync(join(outputDirectory, 'tool-smoke.json'), 'utf8'));
  assert.deepEqual({
    tested: report.tested,
    passing: report.passing,
    failing: report.failing,
    shardReports: report.shardReports,
    aggregationErrors: report.aggregationErrors,
  }, {
    tested: 8,
    passing: 8,
    failing: 0,
    shardReports: 8,
    aggregationErrors: [],
  });
  assert.deepEqual(report.results.map(({ path }) => path).sort(), [
    '/tool-0', '/tool-1', '/tool-2', '/tool-3', '/tool-4', '/tool-5', '/tool-6', '/tool-7',
  ]);
  console.log('Merged seven successful attempt-1 shards and the successful attempt-2 shard.');
} finally {
  rmSync(outputDirectory, { recursive: true, force: true });
}
