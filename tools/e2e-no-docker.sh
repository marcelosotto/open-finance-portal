#!/bin/bash
# Ponta a ponta contra o compose do back-office (constituição IX). Pré-requisito, no back-office:
#   docker compose --profile dubles up --build -d
# O Playwright roda numa imagem com os navegadores, ligada à rede do compose; o portal é http://portal.
#
# Uso, na raiz do repositório (Git Bash ou WSL): bash tools/e2e-no-docker.sh
set -euo pipefail
rede="${REDE_DO_COMPOSE:-open-finance-backoffice_default}"

if [ "${1:-}" != "--dentro" ]; then
  MSYS_NO_PATHCONV=1 docker run --rm --network "$rede" \
    -v "$(pwd):/repo:ro" \
    -v portal-npm:/root/.npm \
    -e PORTAL_URL=http://portal \
    mcr.microsoft.com/playwright:v1.49.1-noble \
    bash /repo/tools/e2e-no-docker.sh --dentro
  echo "== Ponta a ponta verde"
  exit 0
fi

mkdir -p /app
cd /repo
tar --exclude='./.git' --exclude='./node_modules' --exclude='./dist' -cf - . | (cd /app && tar xf -)
cd /app
npm ci --no-audit --no-fund --loglevel=error
npx playwright test
