# Plano de implementação: Massa, consentimentos e receptoras do Simulador no portal

**Branch**: `005-massa-consentimentos-receptoras` | **Data**: 2026-11-28 | **Spec**: [spec.md](spec.md)

## Contexto técnico
- React 18, TypeScript estrito; nenhuma dependência nova. `pedir` ganhou o `DELETE` (apagar distribuição).

## Estrutura
```text
src/logica/simulador.ts         produtos oficiais, estados do recurso, ações do consentimento, totais, situação do lote
src/telas/SimuladorMassa.tsx    T43 (seis abas), T44 e T45, com um painel lateral comum
src/telas/massa.test.tsx        testes de componente
e2e/massa.spec.ts               ponta a ponta, só leitura
```
