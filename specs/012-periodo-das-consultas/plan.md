# Plano de implementação: Período das consultas

**Branch**: `012-periodo-das-consultas` | **Data**: 2026-12-03 | **Spec**: [spec.md](spec.md)

## Estrutura
```text
src/logica/periodo.ts                 atalhos, calendário em Brasília, janela, setas, resolução, rótulos e o campo de data e hora
src/componentes/SeletorDePeriodo.tsx  o seletor, o relógio da atualização automática e o período guardado na aba
src/componentes/Basicos.tsx           useBff com "manter" (sem piscar na atualização automática)
src/logica/zoom.ts                    o nível do zoom com o período no lugar do mês
src/telas/Mqd.tsx                     T11, T12 e T13 com o seletor
src/telas/ZoomDaInstituicao.tsx       os níveis do zoom na janela do seletor
src/App.tsx                           T11 e T13 com os parâmetros do endereço
e2e/mqd.spec.ts                       os últimos 30 dias, para pegar a massa do ambiente
```
