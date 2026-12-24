import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const patch = fileURLToPath(new URL('./patch.mjs', import.meta.url));

test('BentoPDF build patch is valid JavaScript', () => {
  const result = spawnSync(process.execPath, ['--check', patch], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr || result.stdout);
});
