# Plano de implementação: Resumo por endpoint da T11

**Branch**: `015-resumo-por-endpoint-da-t11` | **Data**: 2026-12-04 | **Spec**: [spec.md](spec.md)

## Estrutura
```text
src/telas/Mqd.tsx         ResumoPorEndpoint; a T11 com o papel, a família e o endpoint no endereço
src/telas/mqd.test.tsx    o resumo, "Investigar", a trilha, o endereço e o erro do resumo
```
A consulta do resumo é `GET /v1/mqd/conformidade?role&familia&de&ate&agrupar=endpoint`; a série do endpoint acrescenta `endpoint` à consulta de antes.
