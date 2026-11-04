#!/bin/sh
# Script de backup PostgreSQL

set -e

TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_FILE="${BACKUP_PATH}/reception_${TIMESTAMP}.sql.gz"

echo "[$(date)] Starting backup to $BACKUP_FILE"

# Dump de la base
PGPASSWORD="$POSTGRES_PASSWORD" pg_dump \
  -h "$POSTGRES_HOST" \
  -U "$POSTGRES_USER" \
  -d "$POSTGRES_DB" \
  --no-owner --no-acl --clean --if-exists | gzip > "$BACKUP_FILE"

if [ $? -eq 0 ]; then
  echo "[$(date)] Backup successful: $BACKUP_FILE"
  
  # Nettoyage anciens backups (rétention)
  find "$BACKUP_PATH" -name "reception_*.sql.gz" -type f -mtime +"$RETENTION_DAYS" -delete
  echo "[$(date)] Old backups cleaned (retention: $RETENTION_DAYS days)"
else
  echo "[$(date)] Backup FAILED"
  rm -f "$BACKUP_FILE"
  exit 1
fi