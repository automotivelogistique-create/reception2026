#!/bin/sh
# Entrypoint backup - configure cron et lance

set -e

# Variables d'environnement requises
: "${POSTGRES_HOST:?POSTGRES_HOST non défini}"
: "${POSTGRES_DB:?POSTGRES_DB non défini}"
: "${POSTGRES_USER:?POSTGRES_USER non défini}"
: "${POSTGRES_PASSWORD:?POSTGRES_PASSWORD non défini}"
: "${BACKUP_PATH:=/backups}"
: "${RETENTION_DAYS:=30}"
: "${BACKUP_SCHEDULE:=0 2 * * *}"

echo "Backup service starting..."
echo "  Host: $POSTGRES_HOST"
echo "  DB: $POSTGRES_DB"
echo "  Schedule: $BACKUP_SCHEDULE"
echo "  Retention: $RETENTION_DAYS days"
echo "  Path: $BACKUP_PATH"

# Crée le répertoire de backup
mkdir -p "$BACKUP_PATH"

# Génère le crontab
echo "$BACKUP_SCHEDULE /backup.sh >> /var/log/cron.log 2>&1" > /etc/crontabs/root

# Lance cron en arrière-plan et log
crond -L /dev/stdout &

# Garde le conteneur vivant
tail -f /dev/null