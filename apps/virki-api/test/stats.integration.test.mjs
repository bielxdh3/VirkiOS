import assert from 'node:assert/strict';
import test from 'node:test';

const databaseUrl = process.env.STATS_TEST_DATABASE_URL;

async function waitForStatsSchema(pool) {
  // A fresh PostgreSQL 17 data directory can still be in initdb after the app test container starts.
  const deadline = Date.now() + 90_000;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const { rows: [row] } = await pool.query("SELECT to_regclass('stats.tool_open_daily') AS table_name");
      if (row.table_name === 'stats.tool_open_daily') return;
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('Stats database schema was not ready within 90 seconds.', { cause: lastError });
}

test('PostgreSQL persists daily tool opens and ranks only the latest 30 UTC dates', { skip: !databaseUrl }, async (t) => {
  const url = new URL(databaseUrl);
  assert.equal(url.hostname, 'virki-stats-test-db', 'integration tests require the throwaway PostgreSQL network alias');
  const [{ Pool }, storageModule] = await Promise.all([
    import('pg'),
    import('../src/stats-store.mjs'),
  ]);
  const pool = new Pool({ connectionString: databaseUrl, connectionTimeoutMillis: 1_500 });
  const store = storageModule.createPostgresStatsStore(pool, () => 0);
  const toolIds = ['/acceleration-converter', '/json-prettify'];

  t.after(async () => {
    await pool.query('DELETE FROM stats.tool_open_daily WHERE tool_id = ANY($1::text[])', [toolIds]);
    await pool.end();
  });

  await waitForStatsSchema(pool);
  await pool.query('DELETE FROM stats.tool_open_daily WHERE tool_id = ANY($1::text[])', [toolIds]);
  const { rows: [dates] } = await pool.query(`
    SELECT
      to_char((CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD') AS today,
      to_char((CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date - 29, 'YYYY-MM-DD') AS oldest_included,
      to_char((CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date - 30, 'YYYY-MM-DD') AS just_outside,
      to_char((CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date + 1, 'YYYY-MM-DD') AS future
  `);

  await store.recordToolOpen(toolIds[0], dates.today);
  await store.recordToolOpen(toolIds[0], dates.today);
  await store.recordToolOpen(toolIds[0], dates.oldest_included);
  await store.recordToolOpen(toolIds[1], dates.today);
  await store.recordToolOpen(toolIds[1], dates.today);
  await store.recordToolOpen(toolIds[1], dates.today);
  await pool.query(
    `INSERT INTO stats.tool_open_daily (tool_id, utc_day, opens) VALUES ($1, $2::date, 100)`,
    [toolIds[0], dates.just_outside],
  );
  await pool.query(
    `INSERT INTO stats.tool_open_daily (tool_id, utc_day, opens) VALUES ($1, $2::date, 200)`,
    [toolIds[1], dates.future],
  );

  assert.deepEqual(await store.getTopTools(2), [
    { toolId: toolIds[0], count: 3 },
    { toolId: toolIds[1], count: 3 },
  ]);
  const { rows } = await pool.query(
    'SELECT utc_day::text, opens FROM stats.tool_open_daily WHERE tool_id = $1 ORDER BY utc_day',
    [toolIds[0]],
  );
  assert.deepEqual(rows, [
    { utc_day: dates.just_outside, opens: '100' },
    { utc_day: dates.oldest_included, opens: '1' },
    { utc_day: dates.today, opens: '2' },
  ]);
  const { rows: futureRows } = await pool.query(
    'SELECT utc_day::text, opens FROM stats.tool_open_daily WHERE tool_id = $1 ORDER BY utc_day',
    [toolIds[1]],
  );
  assert.deepEqual(futureRows, [
    { utc_day: dates.today, opens: '3' },
    { utc_day: dates.future, opens: '200' },
  ]);
});
