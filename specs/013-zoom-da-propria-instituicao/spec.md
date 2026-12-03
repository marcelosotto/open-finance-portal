# Especificação: Zoom da própria instituição

**Branch**: `013-zoom-da-propria-instituicao` (o trabalho segue na main do checkout) · **Criada**: 2026-12-03 · **Situação**: Implementada

**Entrada**: pergunta do usuário: com a própria instituição fora de Outras instituições (T12), onde se investigam os problemas dela? A T10 mostrava só a nota do mês, sem abrir detalhe, e o zoom da T12 era só do papel `CLIENT`.

**Origem**: spec 014 do MQD (RN58), spec 012 do back-office, spec 011 do portal (zoom da T12), T10, T11, T13 e [menus-dos-modulos.md](../../../open-finance-backoffice/docs/08-telas/menus-dos-modulos.md#t10-zoom) do back-office.

## Clarifications

### Session 2026-12-03

- Q: Onde fica o zoom da própria instituição? → A: Na T10 (decisão do usuário): "Investigar" em cada família da prévia.
- Q: Tela nova? → A: Não. Os níveis do endpoint e do erro do zoom da T12 passam a receber o papel; o nível da família é novo. O MQD e o BFF já aceitavam `role=SERVER`.
- Q: Os erros por família? → A: A lista de erros do MQD não filtra por família; o portal filtra pelo segmento da família no endpoint (`/open-banking/{familia}/v2/...`).
- Q: O período? → A: O seletor da spec 012, começando no mês da prévia.

## Critérios de sucesso
- **SC-001**: Da família da T10 até a resposta mascarada da própria instituição, sem sair do back-office.
- **SC-002**: Lógica pura com 100% de cobertura; portões verdes.
