# Plano de implementação: Telas do Simulador

**Branch**: `002-simulador` | **Data**: 2026-11-27 | **Spec**: [spec.md](spec.md)

## Contexto técnico
Mesma base da spec 001 (React, TypeScript estrito, Vite, Vitest, Playwright); nenhuma dependência nova. O BFF
precisa da spec 004 (`alteracao-do-simulador`), no branch de mesmo nome do back-office.

## Constitution Check
| Princípio | Como o plano atende | Situação |
|---|---|---|
| I, II | Só rotas do BFF; tipos do contrato | Ok |
| III | Botões de mudar só com `alterar` em `GET /v1/eu` | Ok |
| IV | Erros com o `title` do BFF; nenhuma regra de perfil ou anomalia no portal | Ok |
| IX | Teste de componente por tela e ponta a ponta da mudança | Ok |

## Estrutura
```text
src/api/bff.ts                 pedido com método PUT e cabeçalhos (If-Match, X-Motivo); devolve o ETag
src/logica/motivo.ts           conferência do motivo (10 a 1000), para ligar o "Salvar" cedo
src/telas/Simulador.tsx        T40 (bancos e painel), T41 (perfis), T42 (anomalias), T53 (auditoria)
e2e/simulador.spec.ts          mudar o perfil do banco-lento e voltar, e ver a auditoria
```

## Decisões
- **R1**: o painel sempre relê o item antes de mudar, para mandar a versão atual.
- **R2**: o ponta a ponta muda o perfil e volta ao original, para o Simulador ficar como estava.
