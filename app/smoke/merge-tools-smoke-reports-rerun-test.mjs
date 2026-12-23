import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const outputDirectory = mkdtempSync(join(tmpdir(), 'virki-smoke-attempts-'));

function writeShardArtifact(attempt, shardIndex, path, status, discoveryWarning) {
  const artifactName = `virki-tools-smoke-987654321-${attempt}-shard-${shardIndex}`;
  const shardDirectory = join(outputDirectory, artifactName, `shard-${shardIndex}`);
  mkdirSync(shardDirectory, { recursive: true });
  writeFileSync(join(shardDirectory, 'tool-smoke.json'), JSON.stringify({
    baseUrl: 'http://virki-os:8080',
    catalogSource: 'repository',
    catalogTotal: 8,
    shardCount: 8,
    shardIndex,
    startedAt: `2026-12-20T19:00:0${shardIndex}Z`,
    discoveryWarning,
    results: [{
      path,
      url: `http://virki-os:8080${path}`,
      kind: 'text',
      status,
      functional: { kind: 'text', status },
    }],
  }));
}

function writeShardAttemptLog(attempt, shardIndex) {
  const artifactName = `virki-tools-smoke-987654321-${attempt}-shard-${shardIndex}`;
  const shardDirectory = join(outputDirectory, artifactName, `shard-${shardIndex}`);
  mkdirSync(shardDirectory, { recursive: true });
  writeFileSync(join(shardDirectory, 'runner.log'), 'Playwright failed before writing tool-smoke.json.\n');
}

try {
  for (let shardIndex = 0; shardIndex < 7; shardIndex += 1) {
    writeShardArtifact(1, shardIndex, `/tool-${shardIndex}`, 'passed');
  }
  writeShardArtifact(1, 7, '/tool-7', 'passed');
  const homeWarning = 'Catalog home returned HTTP 403; using repository routes.';
  const categoryWarning = 'Catalog category returned HTTP 403; using repository routes.';
  for (let shardIndex = 0; shardIndex < 7; shardIndex += 1) {
    writeShardArtifact(2, shardIndex, `/tool-${shardIndex}`, 'passed', shardIndex === 6 ? categoryWarning : homeWarning);
  }
  writeShardAttemptLog(2, 7);

  const result = spawnSync(process.execPath, [resolve('smoke/merge-tools-smoke-reports.mjs'), '8'], {
    env: {
      ...process.env,
      GITHUB_RUN_ID: '987654321',
      GITHUB_RUN_ATTEMPT: '2',
      TOOL_SMOKE_SHARD_JOB_RESULT: 'failure',
      TOOL_SMOKE_OUTPUT_DIR: outputDirectory,
    },
    encoding: 'utf8',
  });
  assert.equal(result.error, undefined);
  assert.equal(result.status, 1, result.stderr || result.stdout);

  const report = JSON.parse(readFileSync(join(outputDirectory, 'tool-smoke.json'), 'utf8'));
  assert.deepEqual({
    tested: report.tested,
    passing: report.passing,
    failing: report.failing,
    shardReports: report.shardReports,
    discoveryWarnings: report.discoveryWarnings,
    aggregationErrors: report.aggregationErrors,
  }, {
    tested: 7,
    passing: 7,
    failing: 3,
    shardReports: 7,
    discoveryWarnings: [homeWarning, categoryWarning],
    aggregationErrors: [
      'Smoke shard 8/8 did not write a report.',
      'Smoke shard matrix job finished with status failure.',
      'Smoke shards covered 7 unique routes; catalog discovery found 8.',
    ],
  });
  assert.deepEqual(report.results.map(({ path }) => path).sort(), [
    '/tool-0', '/tool-1', '/tool-2', '/tool-3', '/tool-4', '/tool-5', '/tool-6', '[aggregation]', '[aggregation]', '[aggregation]',
  ]);
  const markdown = readFileSync(join(outputDirectory, 'tool-smoke.md'), 'utf8');
  assert.equal(markdown.match(/## Catalog discovery notes/g)?.length, 1);
  assert.equal(markdown.match(/- Catalog home returned HTTP 403; using repository routes\./g)?.length, 1);
  assert.equal(markdown.match(/- Catalog category returned HTTP 403; using repository routes\./g)?.length, 1);
  console.log('Missing rerun reports fail aggregation, and repeated catalog fallback warnings appear once.');
} finally {
  rmSync(outputDirectory, { recursive: true, force: true });
}
