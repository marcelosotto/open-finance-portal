# Especificação: Visão geral, investigar chamada e metas do PCM (T20, T23 e T25)

**Criada**: 2026-12-04 · **Fonte**: spec 016 do back-office (BFF) e spec 011 do Validador PCM

## Requisitos
- **FR-001 (T20)**: Uma linha por banco com os quatro indicadores do dia (disponibilidade do dia e de 90 dias, sucesso e limites) na cor da RN61, os piores primeiro; as metas ao passar o mouse; o resumo das cores; o dia no endereço (`#T20?dia=`), padrão hoje em UTC, com "provisório" no dia aberto; o total de ocorrências abertas leva à T22 e o nome do banco, à T27.
- **FR-002 (T23)**: Campo de `fapiInteractionId` (no endereço, `#T23?fapi=`) que mostra as medições, as ocorrências em que a chamada é exemplo (cada uma abre na T22) e a validação do MQD. As chamadas de exemplo da T22 ganham "Investigar".
- **FR-003 (T25)**: As metas com a oficial só leitura e a interna editável (percentual ou contagem), conferida na tela pela RN61, salvas com motivo e `If-Match`; a recusa do BFF aparece na tela. Sem a ação "alterar", só leitura.
- **FR-004**: A lógica pura (`logica/metas.ts`) tem 100% de cobertura.
