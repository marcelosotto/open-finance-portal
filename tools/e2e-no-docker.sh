#!/bin/bash
# Ponta a ponta contra o ambiente do back-office (constituição IX). Pré-requisito, no back-office, um dos modos:
#   bash tools/ambiente.sh up --dubles   (dublês: roda os testes @dubles)
#   bash tools/ambiente.sh up            (Coletor de verdade: roda os @coletor)
# Os testes sem etiqueta rodam nos dois. O Playwright roda numa imagem com os navegadores, ligada à rede comum do ambiente;
# o portal é http://portal.
#
# Uso, na raiz do repositório (Git Bash ou WSL): bash tools/e2e-no-docker.sh
set -euo pipefail
rede="${REDE_DO_COMPOSE:-open-finance-local}"

if [ "${1:-}" != "--dentro" ]; then
  # Com o Coletor de verdade de pé, os testes que dependem dos dados dos dublês ficam de fora, e vice-versa.
  if docker ps --format '{{.Names}}' | grep -q 'coletor-real'; then fora='@dubles'; else fora='@coletor'; fi
  MSYS_NO_PATHCONV=1 docker run --rm --network "$rede" \
    -v "$(pwd):/repo:ro" \
    -v portal-npm:/root/.npm \
    -e PORTAL_URL=http://portal \
    -e E2E_FORA="$fora" \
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
npx playwright test --grep-invert "$E2E_FORA"
