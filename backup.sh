#!/bin/bash
set -e

# Configuration
BACKUP_DIR="/backups/postgresql"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="$BACKUP_DIR/logistique_db_$TIMESTAMP.sql.gz"
RETENTION_DAYS=7

# Create backup directory
mkdir -p "$BACKUP_DIR"

echo " Starting PostgreSQL backup..."

# Perform backup
docker exec logistique-db pg_dump -U logistique logistique_db | gzip > "$BACKUP_FILE"

if [ $? -eq 0 ]; then
    echo "✅ Backup created: $BACKUP_FILE"
    echo "📊 Size: $(du -h "$BACKUP_FILE" | cut -f1)"
else
    echo "❌ Backup failed!"
    exit 1
fi

# Clean up old backups
echo "🧹 Cleaning up backups older than $RETENTION_DAYS days..."
find "$BACKUP_DIR" -name "logistique_db_*.sql.gz" -mtime +$RETENTION_DAYS -delete

echo "✅ Backup process complete!"
echo " Backup directory: $BACKUP_DIR"
echo "📦 Total backups: $(ls -1 "$BACKUP_DIR" | wc -l)"
