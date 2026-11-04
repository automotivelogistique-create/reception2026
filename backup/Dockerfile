FROM postgres:16-alpine

WORKDIR /backup

# Script de backup
COPY backup/backup.sh /backup.sh
RUN chmod +x /backup.sh

# Cron
RUN apk add --no-cache dcron

# Crontab (backup quotidien à 2h00)
ENV BACKUP_SCHEDULE="0 2 * * *"
ENV RETENTION_DAYS=30
ENV BACKUP_PATH=/backups

# Entry point
COPY backup/entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

VOLUME ["/backups"]

ENTRYPOINT ["/entrypoint.sh"]
CMD ["crond", "-f", "-L", "/dev/stdout"]