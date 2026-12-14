import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runCleanup, startCleanup } from '../src/cleanup.mjs';

function fakeDb({ fail = false } = {}) {
  const queries = [];
  return {
    queries,
    async query(sql, params = []) {
      queries.push({ sql, params });
      if (fail) throw new Error('db down, password=hunter2');
      return { rowCount: 2, rows: [] };
    },
  };
}

test('removes expired rows from exactly the three SDK tables, judged by the live clock', async () => {
  const db = fakeDb();
  const result = await runCleanup(db);
  assert.deepEqual(db.queries.map((q) => q.sql), [
    'DELETE FROM "VirkiOidcLoginFlow" WHERE "expiresAt" < clock_timestamp()',
    'DELETE FROM "VirkiRpPreauth" WHERE "expiresAt" < clock_timestamp()',
    'DELETE FROM "VirkiRpSession" WHERE "expiresAt" < clock_timestamp()',
  ]);
  assert.ok(db.queries.every((q) => q.params.length === 0));
  assert.deepEqual(result, { flows: 2, preauth: 2, sessions: 2 });
});

test('a database failure is reported without leaking the error text and does not throw', async () => {
  const logs = [];
  const result = await runCleanup(fakeDb({ fail: true }), (entry) => logs.push(entry));
  assert.equal(result, null);
  assert.equal(logs[0].event, 'cleanup-failed');
  assert.doesNotMatch(JSON.stringify(logs), /hunter2|db down/);
});

test('startCleanup runs once now and then on the interval, and the timer never keeps the process alive', async () => {
  const db = fakeDb();
  let scheduled;
  const timer = { unref() { this.unrefd = true; } };
  const stop = await startCleanup(db, { intervalMs: 600_000, setIntervalFn: (fn, ms) => { scheduled = { fn, ms }; return timer; }, clearIntervalFn: () => { timer.cleared = true; } });
  assert.equal(db.queries.length, 3);
  assert.equal(scheduled.ms, 600_000);
  assert.equal(timer.unrefd, true);
  await scheduled.fn();
  assert.equal(db.queries.length, 6);
  stop();
  assert.equal(timer.cleared, true);
});
