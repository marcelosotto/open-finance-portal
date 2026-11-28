# Plano de implementação: Configuração do Coletor no portal

**Branch**: `003-configuracao-do-coletor` | **Data**: 2026-11-28 | **Spec**: [spec.md](spec.md)

## Contexto técnico
- React 18, TypeScript estrito, Vite 5, Vitest 2, Playwright 1.49.1; nenhuma dependência nova.
- BFF: `GET /v1/configuracao/itens?modulo=coletor`, `PUT /v1/configuracao/itens/{chave}`,
  `POST /v1/configuracao/colecoes/coletor.transmissoras` (spec 005 do BFF).

## Constitution Check
| Princípio | Como o plano atende | Situação |
|---|---|---|
| Só fala com o BFF | Todas as chamadas vão a `/v1` | Ok |
| Testes primeiro | Lógica pura com 100%; testes de componente; ponta a ponta contra o Coletor real | Ok |
| Simplicidade | Sem dependência nova; o formulário sai do tipo do valor lido | Ok |

## Estrutura
```text
src/logica/coletor.ts                 rótulos, regras, tipo de campo, conversão, abreviação, organisationId
src/telas/ConfiguracaoDoColetor.tsx   T32 (seções) e T33 (transmissoras)
src/telas/coletor.test.tsx            testes de componente
e2e/coletor.spec.ts                   ponta a ponta (@coletor)
tools/e2e-no-docker.sh                escolhe @dubles ou @coletor pelos contêineres de pé
```
