#!/bin/bash
# REP12 daily database backup
BACKUP_DIR=/opt/rep12/backups
DATE=$(date +%Y%m%d_%H%M)
docker exec deploy-db-1 pg_dump -U rep12 rep12 | gzip > $BACKUP_DIR/rep12_$DATE.sql.gz
# Keep last 14 daily backups
find $BACKUP_DIR -name "rep12_*.sql.gz" -mtime +14 -delete
echo "$(date): backup done -> rep12_$DATE.sql.gz"
