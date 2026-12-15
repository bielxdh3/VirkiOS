const TOP_TOOLS_CACHE_MS = 5 * 60 * 1000;

const RECORD_TOOL_OPEN = `
  INSERT INTO stats.tool_open_daily (tool_id, utc_day, opens)
  VALUES ($1, $2::date, 1)
  ON CONFLICT (tool_id, utc_day)
  DO UPDATE SET opens = stats.tool_open_daily.opens + 1
`;

const TOP_TOOLS = `
  SELECT tool_id AS "toolId", SUM(opens)::bigint AS total_opens
  FROM stats.tool_open_daily
  WHERE utc_day >= ((CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date - 29)
    AND utc_day <= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date
  GROUP BY tool_id
  ORDER BY total_opens DESC, tool_id ASC
  LIMIT 20
`;

export function createPostgresStatsStore(pool, now = Date.now) {
  let cachedTopTools;
  let cacheExpiresAt = 0;

  return {
    async recordToolOpen(toolId, utcDay) {
      await pool.query(RECORD_TOOL_OPEN, [toolId, utcDay]);
    },

    async getTopTools(limit) {
      await pool.query('SELECT 1');
      const time = now();
      if (!cachedTopTools || cacheExpiresAt <= time) {
        const { rows } = await pool.query(TOP_TOOLS);
        cachedTopTools = rows.map(({ toolId, total_opens }) => ({ toolId, count: Number(total_opens) }));
        cacheExpiresAt = now() + TOP_TOOLS_CACHE_MS;
      }
      return cachedTopTools.slice(0, limit);
    },
  };
}
