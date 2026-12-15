import assert from 'node:assert/strict';
import test from 'node:test';

const storageModule = await import('../src/stats-store.mjs').catch(() => ({}));

test('increments one tool and UTC day with a parameterized upsert', async () => {
  assert.equal(typeof storageModule.createPostgresStatsStore, 'function', 'PostgreSQL stats store is not implemented yet');
  const calls = [];
  const pool = { query: async (...args) => { calls.push(args); return { rows: [] }; } };
  const store = storageModule.createPostgresStatsStore(pool);

  await store.recordToolOpen('/acceleration-converter', '2026-12-14');

  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0][1], ['/acceleration-converter', '2026-12-14']);
  assert.match(calls[0][0], /INSERT INTO stats\.tool_open_daily/i);
  assert.match(calls[0][0], /ON CONFLICT \(tool_id, utc_day\)\s+DO UPDATE/i);
  assert.match(calls[0][0], /opens\s*=\s*stats\.tool_open_daily\.opens\s*\+\s*1/i);
});

test('aggregates only the last 30 UTC dates, sorts deterministically, and caches the top twenty for five minutes', async () => {
  assert.equal(typeof storageModule.createPostgresStatsStore, 'function', 'PostgreSQL stats store is not implemented yet');
  let now = 0;
  let aggregateCalls = 0;
  let aggregateRows = [
    { toolId: '/json-prettify', total_opens: '7' },
    { toolId: '/acceleration-converter', total_opens: '4' },
  ];
  let aggregateSql = '';
  const pool = {
    async query(sql) {
      if (sql === 'SELECT 1') return { rows: [{ value: 1 }] };
      aggregateCalls += 1;
      aggregateSql = sql;
      return { rows: aggregateRows };
    },
  };
  const store = storageModule.createPostgresStatsStore(pool, () => now);

  assert.deepEqual(await store.getTopTools(1), [{ toolId: '/json-prettify', count: 7 }]);
  assert.deepEqual(await store.getTopTools(2), [
    { toolId: '/json-prettify', count: 7 },
    { toolId: '/acceleration-converter', count: 4 },
  ]);
  assert.match(aggregateSql, /utc_day\s*>=\s*\(\(CURRENT_TIMESTAMP AT TIME ZONE 'UTC'\)::date - 29\)/i);
  assert.match(aggregateSql, /utc_day\s*<=\s*\(CURRENT_TIMESTAMP AT TIME ZONE 'UTC'\)::date/i);
  assert.match(aggregateSql, /GROUP BY tool_id/i);
  assert.match(aggregateSql, /ORDER BY total_opens DESC, tool_id ASC/i);
  assert.match(aggregateSql, /LIMIT 20/i);
  assert.equal(aggregateCalls, 1, 'a second limit should reuse the cached top twenty');

  aggregateRows = [{ toolId: '/json-prettify', total_opens: '8' }];
  now = 299_999;
  assert.deepEqual(await store.getTopTools(1), [{ toolId: '/json-prettify', count: 7 }]);
  assert.equal(aggregateCalls, 1, 'cache must remain live for five minutes');

  now = 300_000;
  assert.deepEqual(await store.getTopTools(1), [{ toolId: '/json-prettify', count: 8 }]);
  assert.equal(aggregateCalls, 2, 'cache must refresh at five minutes');
});

test('checks database availability even while an aggregate result is cached', async () => {
  assert.equal(typeof storageModule.createPostgresStatsStore, 'function', 'PostgreSQL stats store is not implemented yet');
  let databaseOnline = true;
  let aggregates = 0;
  const pool = {
    async query(sql) {
      if (sql === 'SELECT 1') {
        if (!databaseOnline) throw new Error('database is unavailable');
        return { rows: [{ value: 1 }] };
      }
      aggregates += 1;
      return { rows: [{ toolId: '/json-prettify', total_opens: '1' }] };
    },
  };
  const store = storageModule.createPostgresStatsStore(pool, () => 0);

  assert.deepEqual(await store.getTopTools(8), [{ toolId: '/json-prettify', count: 1 }]);
  databaseOnline = false;
  await assert.rejects(store.getTopTools(8), /database is unavailable/);
  assert.equal(aggregates, 1, 'the health check should fail without refreshing the cached aggregate');
});
