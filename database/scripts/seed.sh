#!/usr/bin/env sh
set -eu

cd "$(dirname "$0")/../.."

docker compose exec -T db sh -c \
  'psql -v ON_ERROR_STOP=1 -v seed_file=/database/seed/seed.json -v demo_password="$DEMO_USER_PASSWORD" -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f /database/seed/load.sql'
