import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const bootstrapScript = fileURLToPath(new URL('../db/10-tool-stats.sh', import.meta.url));

test('empty optional stats URL lets the PostgreSQL entrypoint continue after sourcing the bootstrap script', () => {
  const result = spawnSync('sh', [
    '-c',
    'cat() { :; }; . "$1"; printf "entrypoint-continues\\n"',
    'sh',
    bootstrapScript,
  ], { encoding: 'utf8' });

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, 'entrypoint-continues\n');
  assert.match(result.stderr, /Stats database URL is not configured/u);
});
