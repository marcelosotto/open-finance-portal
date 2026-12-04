# Plano de implementação: Desempenho das transmissoras (T27)

**Data**: 2026-12-04 · **Spec**: [spec.md](spec.md)

## Estrutura
```text
src/logica/desempenho.ts          o nível do zoom no endereço, os filtros, as situações e os formatos (100% de cobertura)
src/telas/Desempenho.tsx          a T27: bancos, endpoints, um endpoint (dias, horas e erros) e as chamadas de exemplo
src/App.tsx, src/logica/menus.ts  a T27 entre as telas prontas
src/estilos.css                   os quadrados dos dias e as barras por hora
```
As rotas são as `GET /v1/pcm/desempenho/*` do BFF (spec 014 do back-office).
