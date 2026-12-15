#!/bin/sh
set -eu

url=$(cat /run/secrets/virki_stats_database_url)
if [ -z "$url" ]; then
  echo 'Stats database URL is not configured; skipping stats database bootstrap.' >&2
  return 0 2>/dev/null || exit 0
fi

prefix='postgresql://virki_stats:'
suffix='@virki-db:5432/virki_stats'
case "$url" in
  "$prefix"*"$suffix")
    password=${url#"$prefix"}
    password=${password%"$suffix"}
    ;;
  *)
    echo 'Stats database URL must use the configured internal database.' >&2
    exit 1
    ;;
esac
case "$password" in
  ''|*[!0123456789abcdef]*)
    echo 'Stats database password must be a 48-character lowercase hex value.' >&2
    exit 1
    ;;
esac
if [ "${#password}" -ne 48 ]; then
  echo 'Stats database password must be a 48-character lowercase hex value.' >&2
  exit 1
fi

if psql --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" --tuples-only --no-align \
  --command "SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'virki_stats'" | grep -qx '1'; then
  role_sql="ALTER ROLE virki_stats WITH LOGIN PASSWORD '$password';"
else
  role_sql="CREATE ROLE virki_stats LOGIN PASSWORD '$password';"
fi
printf '%s\n' "$role_sql" | psql --set=ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB"

if ! psql --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" --tuples-only --no-align \
  --command "SELECT 1 FROM pg_catalog.pg_database WHERE datname = 'virki_stats'" | grep -qx '1'; then
  createdb --username "$POSTGRES_USER" --owner virki_stats virki_stats
fi
psql --set=ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  --command 'ALTER DATABASE virki_stats OWNER TO virki_stats' \
  --command 'REVOKE CONNECT ON DATABASE virki_stats FROM PUBLIC' \
  --command 'GRANT CONNECT ON DATABASE virki_stats TO virki_stats'
psql --set=ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname virki_stats \
  --file=/docker-entrypoint-initdb.d/20-tool-stats.sql.template
