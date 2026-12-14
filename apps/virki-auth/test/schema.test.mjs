import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { applySchema, SCHEMA_FILE } from '../src/schema.mjs';

test('the schema creates only the three RP tables and is safe to run on every start', () => {
  const sql = readFileSync(SCHEMA_FILE, 'utf8');
  const creates = [...sql.matchAll(/CREATE TABLE (IF NOT EXISTS )?"(\w+)"/g)];
  assert.deepEqual(creates.map((m) => m[2]).sort(), ['VirkiOidcLoginFlow', 'VirkiRpPreauth', 'VirkiRpSession']);
  assert.ok(creates.every((m) => m[1]), 'every table is CREATE TABLE IF NOT EXISTS');
  assert.doesNotMatch(sql.replace(/--.*$/gm, ''), /DROP |TRUNCATE |DELETE /i);
});

test('applySchema sends the file to the database once', async () => {
  const seen = [];
  await applySchema({ query: async (text, values) => { seen.push([text, values]); } });
  assert.equal(seen.length, 1);
  assert.match(seen[0][0], /VirkiRpSession/);
});
