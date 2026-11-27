#!/bin/bash
# Portões na máquina (constituição do portal): tipos estritos, testes de componente com cobertura (100% na
# lógica pura) e o build. Roda num contêiner do Node, porque o Controle de Aplicativo do Windows pode bloquear os
# binários nativos do build. O ponta a ponta está em tools/e2e-no-docker.sh (precisa do compose do back-office).
#
# Uso, na raiz do repositório (Git Bash ou WSL): bash tools/portoes-no-docker.sh
set -euo pipefail

if [ "${1:-}" != "--dentro" ]; then
  MSYS_NO_PATHCONV=1 docker run --rm \
    -v "$(pwd):/repo:ro" \
    -v portal-npm:/root/.npm \
    node:22-bookworm \
    bash /repo/tools/portoes-no-docker.sh --dentro
  echo "== Portões verdes"
  exit 0
fi

mkdir -p /app
cd /repo
tar --exclude='./.git' --exclude='./node_modules' --exclude='./dist' --exclude='./coverage' -cf - . | (cd /app && tar xf -)
cd /app
echo "== Dependências"
npm ci --no-audit --no-fund --loglevel=error
echo "== Tipos"
npx tsc --noEmit -p tsconfig.json
echo "== Testes de componente e cobertura da lógica"
npx vitest run --coverage
echo "== Build"
npx vite build
