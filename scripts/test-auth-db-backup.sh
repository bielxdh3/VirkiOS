#!/bin/sh
# Proves the sign-in database backup keeps no session data and that a restore comes back with empty tables.
# Needs Docker and the postgres image. Usage: sh scripts/test-auth-db-backup.sh
set -u
export MSYS_NO_PATHCONV=1
root=$(cd "$(dirname "$0")/.." && pwd)
src=virki-dbtest-src-$$
dst=virki-dbtest-dst-$$
failures=0
pass() { printf 'ok   %s\n' "$1"; }
fail() { printf 'FAIL %s\n' "$1"; failures=$((failures + 1)); }
cleanup() { docker rm -f "$src" "$dst" >/dev/null 2>&1; }
trap cleanup EXIT

start_pg() {
  docker run -d --name "$1" -e POSTGRES_PASSWORD=testpass-local -e POSTGRES_USER=virki_os_auth -e POSTGRES_DB=virki_os_auth postgres:17-alpine >/dev/null
  i=0
  while [ $i -lt 60 ]; do
    docker exec "$1" psql -U virki_os_auth -d virki_os_auth -c 'select 1' >/dev/null 2>&1 && return 0
    i=$((i + 1)); sleep 2
  done
  return 1
}

start_pg "$src" && start_pg "$dst" || { fail "databases did not start"; exit 1; }
docker exec -i "$src" psql -U virki_os_auth -d virki_os_auth -q < "$root/apps/virki-auth/schema.sql" >/dev/null
docker exec "$src" psql -U virki_os_auth -d virki_os_auth -q -c "INSERT INTO \"VirkiRpSession\" (\"idHash\",\"issuer\",\"subject\",\"tokenCiphertext\",\"expiresAt\") VALUES (repeat('a',64),'https://portal.example.test','SECRET-SUBJECT-123','SECRET-CIPHERTEXT-456', now() + interval '1 hour'); INSERT INTO \"VirkiRpPreauth\" (\"bindingHash\",\"expiresAt\") VALUES (repeat('b',64), now() + interval '1 hour');" >/dev/null

dump=$(sh "$root/scripts/deploy/backup-auth-db.sh" "$src" virki_os_auth virki_os_auth)
for table in VirkiOidcLoginFlow VirkiRpPreauth VirkiRpSession; do
  printf '%s' "$dump" | grep -q "CREATE TABLE public.\"$table\"" && pass "the backup has the $table table" || fail "the backup misses $table"
done
printf '%s' "$dump" | grep -q -E 'SECRET-SUBJECT-123|SECRET-CIPHERTEXT-456|^COPY |^INSERT ' && fail "the backup contains session data" || pass "the backup contains no session or transaction data"

printf '%s\n' "$dump" | docker exec -i "$dst" psql -U virki_os_auth -d virki_os_auth -q -v ON_ERROR_STOP=1 >/dev/null 2>&1 && pass "the backup restores into an empty database" || fail "restore failed"
for table in VirkiOidcLoginFlow VirkiRpPreauth VirkiRpSession; do
  n=$(docker exec "$dst" psql -U virki_os_auth -d virki_os_auth -t -A -c "SELECT count(*) FROM \"$table\"" 2>/dev/null | tr -d '[:space:]')
  [ "$n" = 0 ] && pass "restored $table is empty" || fail "restored $table has '$n' rows"
done
[ $failures -eq 0 ] && echo "all auth database backup checks passed" || { echo "$failures check(s) failed"; exit 1; }
