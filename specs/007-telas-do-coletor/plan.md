# Plano de implementação: O que faltava nas telas do Coletor

**Branch**: `007-telas-do-coletor` | **Data**: 2026-11-28 | **Spec**: [spec.md](spec.md)

## Estrutura
```text
src/logica/coletor.ts                  famílias, caminho dos fluxos, contagens, alerta principal, diferenças
src/telas/Coleta.tsx                   T30 (captura, envio, alerta no topo) e T31 (filtros, "Mais fluxos")
src/telas/ConfiguracaoDoColetor.tsx    T32 (histórico, "Ver antes e depois") e T33 ("Ver")
e2e/coletor.spec.ts                    contra o Coletor de verdade
```
