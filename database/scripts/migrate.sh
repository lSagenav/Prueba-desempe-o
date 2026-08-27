#!/usr/bin/env sh
set -eu

cd "$(dirname "$0")/../.."

docker compose exec -T db sh -c '
  set -eu
  for rw_migration in /database/migrations/*.sql; do
    echo "Applying ${rw_migration}"
    psql -v ON_ERROR_STOP=1 -v app_db_password="$APP_DB_PASSWORD" -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f "$rw_migration"
  done
'
