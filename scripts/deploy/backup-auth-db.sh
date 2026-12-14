#!/bin/sh
# Backup of the sign-in database WITHOUT its data. The database only holds login flows, pending logins and
# sessions: short-lived, encrypted and safe to lose, so the backup is the schema only and a restore always starts
# with zero sessions (everybody signs in again). Usage: backup-auth-db.sh <container> <database> <user> > schema.sql
# Restore:  docker exec -i <container> psql -U <user> -d <database> < schema.sql
set -eu
container=${1:?container}
database=${2:?database}
user=${3:?user}
docker exec "$container" pg_dump -U "$user" -d "$database" --schema-only --no-owner --no-privileges
