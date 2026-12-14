// Housekeeping for the three RP tables (the SDK's documented DELETEs). Expired rows are judged by the live
// database clock. Runs now and then every few minutes; never during a user's authorization request.
const STATEMENTS = [
  ['flows', 'DELETE FROM "VirkiOidcLoginFlow" WHERE "expiresAt" < clock_timestamp()'],
  ['preauth', 'DELETE FROM "VirkiRpPreauth" WHERE "expiresAt" < clock_timestamp()'],
  ['sessions', 'DELETE FROM "VirkiRpSession" WHERE "expiresAt" < clock_timestamp()'],
];

export async function runCleanup(db, log = () => {}) {
  const removed = {};
  try {
    for (const [name, sql] of STATEMENTS) {
      removed[name] = (await db.query(sql, [])).rowCount ?? 0;
    }
    return removed;
  } catch {
    // The database error may carry connection details: log only that it failed.
    log({ level: 'error', event: 'cleanup-failed' });
    return null;
  }
}

export async function startCleanup(db, { intervalMs = 600_000, log = () => {}, setIntervalFn = setInterval, clearIntervalFn = clearInterval } = {}) {
  await runCleanup(db, log);
  const timer = setIntervalFn(() => runCleanup(db, log), intervalMs);
  timer.unref?.();
  return () => clearIntervalFn(timer);
}
