# Plano de implementação: Reativar fluxos na T31

**Branch**: `004-reativacao-de-fluxos` | **Data**: 2026-11-28 | **Spec**: [spec.md](spec.md)

## Contexto técnico
- React 18, TypeScript estrito; nenhuma dependência nova. BFF: `POST /v1/coletor/fluxos/reativacoes`.

## Estrutura
```text
src/logica/reativacao.ts   frase do resultado e a seleção do lote
src/telas/Coleta.tsx       Fluxos (T31) com "Reativar", "Reativar selecionados" e a janela do motivo
src/telas/telas.test.tsx   testes de componente
```
