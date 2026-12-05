# Especificação: Ocorrências do PCM (T22)

**Criada**: 2026-12-04 · **Situação**: Implementada · O trabalho segue na main do checkout.

**Origem**: T22 em [menus-dos-modulos.md](../../../open-finance-backoffice/docs/08-telas/menus-dos-modulos.md#t22) do back-office (spec 015 dele) e UC08 e UC09 do Validador PCM (spec 003 dele).

## Requisitos
- **FR-001**: A T22 lista as ocorrências do PCM com o nível (ícone e palavra), a validação em palavras, o banco e o endpoint, os dias, a contagem e o estado, filtrando por estado (padrão: aberta) e severidade, com os filtros no endereço.
- **FR-002**: "Abrir" mostra o detalhe num painel: a descrição, os dias com a contagem, as chamadas de exemplo (com o `fapiInteractionId` para copiar), os alertas enviados com os destinos e o histórico.
- **FR-003**: Quem tem a ação "fazer" na T22 muda o estado pelas transições de RN72 do PCM (assumir, resolver, aceitar o risco, falso positivo, devolver para aberta), com o motivo (completado pelo portal quando curto, como nas outras telas) e o `If-Match` do `ETag` lido.
- **FR-004**: A recusa do BFF (412, 409, 422) aparece no painel, com a frase do BFF.
