#!/usr/bin/env bash
# Cópia da base de dados para backups/ (guarda as dos últimos 14 dias).
# Agendar todos os dias às 03:30 (crontab -e):
#   30 3 * * * /home/ubuntu/makemespeak/deploy/backup.sh >> /home/ubuntu/makemespeak/backups/backup.log 2>&1
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p backups
file="backups/makemespeak-$(date +%F).sql.gz"
docker compose -f docker-compose.prod.yml exec -T db pg_dump -U makemespeak makemespeak | gzip > "$file"
find backups -name 'makemespeak-*.sql.gz' -mtime +14 -delete
echo "$(date '+%F %T') cópia feita: $file"
