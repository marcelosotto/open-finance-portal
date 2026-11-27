# Tarefas: Casca do portal e situação da plataforma

Testes antes da implementação (constituição IX).

## Fase 1: Preparação
- [x] T001 `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html` e `tools/portoes-no-docker.sh`

## Fase 2: Base
- [x] T002 [P] Testes da lógica pura em `src/logica/logica.test.ts` (perfis, cores, menus, critérios, datas)
- [x] T003 `src/logica/*.ts` e `src/api/{bff,tipos}.ts`

## Fase 3: História 1 — casca e perfil (P1)
- [x] T004 [P] [US1] Teste em `src/telas/telas.test.tsx` (menu do `GET /v1/eu`, abre e fecha, troca de perfil)
- [x] T005 [US1] `src/componentes/{Casca,Basicos}.tsx` (semáforo, estados, copiar, topo), `src/App.tsx`, `src/estilos.css`

## Fase 4: História 2 — T00 (P1)
- [x] T006 [P] [US2] Teste em `src/telas/telas.test.tsx`
- [x] T007 [US2] `src/telas/Situacao.tsx`

## Fase 5: História 3 — T01 e T02 (P1)
- [x] T008 [P] [US3] Testes em `src/telas/telas.test.tsx`
- [x] T009 [US3] `src/telas/Busca.tsx` (Busca e Resultado)

## Fase 6: História 4 — coleta (P2)
- [x] T010 [P] [US4] Testes em `src/telas/telas.test.tsx`
- [x] T011 [US4] `src/telas/Coleta.tsx` (SaudeDoColetor, Fluxos, TelaDoBff, NaoDisponivel)

## Fase 7: Ambiente e ponta a ponta
- [x] T012 `Dockerfile` e `nginx.conf`; serviço `portal` no compose do back-office (branch próprio lá)
- [x] T013 `e2e/*.spec.ts` contra o compose, nos três perfis
- [x] T014 Portões verdes, varredura de anonimato e commit
