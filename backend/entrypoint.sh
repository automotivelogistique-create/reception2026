#!/bin/sh
# Entrypoint backend - attend DB, migre, lance

set -e

# Attend Postgres
echo "Waiting for PostgreSQL..."
until pg_isready -h "${POSTGRES_HOST:-postgres}" -U "${POSTGRES_USER:-reception}" -d "${POSTGRES_DB:-reception}"; do
  sleep 2
done

echo "PostgreSQL ready - running migrations"
alembic upgrade head

echo "Starting application..."
exec "$@"