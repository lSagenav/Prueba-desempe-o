#!/usr/bin/env sh
set -eu

cd "$(dirname "$0")/../.."

docker compose exec -T db sh -c \
  'PGPASSWORD="$APP_DB_PASSWORD" psql -v ON_ERROR_STOP=1 \
    -U riwi_runtime -d "$POSTGRES_DB" -f /database/tests/security.sql'
