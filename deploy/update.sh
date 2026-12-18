#!/usr/bin/env bash
# Atualizar a app no servidor com o que está na main do GitHub.
set -euo pipefail
cd "$(dirname "$0")/.."
git pull --ff-only
docker compose -f docker-compose.prod.yml up -d --build
docker image prune -f
