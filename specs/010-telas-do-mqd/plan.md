# Plano de implementação: Telas do menu MQD

**Branch**: `010-telas-do-mqd` | **Data**: 2026-12-03 | **Spec**: [spec.md](spec.md)

## Estrutura
```text
src/logica/mqd.ts        famílias, índices, semáforo, classificação, gatilhos, consulta, limites do motivo e do arquivo, período
src/telas/Mqd.tsx        T10 a T16
src/api/bff.ts           pedido com formulário (o arquivo do retorno oficial)
src/App.tsx              as telas no menu
e2e/mqd.spec.ts          contra o Validador MQD de verdade (@coletor), só leitura
```
Nenhuma dependência nova.
