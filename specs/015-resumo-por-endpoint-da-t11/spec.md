# Especificação: Resumo por endpoint da T11

**Branch**: `015-resumo-por-endpoint-da-t11` (o trabalho segue na main do checkout) · **Criada**: 2026-12-04 · **Situação**: Implementada

**Entrada**: pendência da T11 "por endpoint": a tela se chamava "Conformidade por endpoint", mas só mostrava a série no tempo de todos os endpoints juntos. Decisão do usuário: opção 2, um resumo por endpoint acima da série.

**Origem**: T11 em [menus-dos-modulos.md](../../../open-finance-backoffice/docs/08-telas/menus-dos-modulos.md#t11) do back-office, M-08 (`agrupar=endpoint` e o filtro `endpoint`, que o MQD e o BFF já aceitavam), spec 011 (zoom da T12) e spec 012 (seletor de período).

## Clarifications

### Session 2026-12-04

- Q: Como fica a T11? → A: Opção 2 (decisão do usuário): acima da série, uma tabela com uma linha por endpoint do papel e da família filtrados, no período inteiro: validadas, IC, cobertura, conformidade ampliada e situação, do pior IC para o melhor.
- Q: O que faz "Investigar" num endpoint? → A: Mostra a série no tempo só daquele endpoint (a tabela de antes, filtrada por ele), com a trilha "Todos os endpoints › endpoint" para voltar.
- Q: O endereço? → A: O papel (`role`, só quando `CLIENT`), a família, o endpoint e o período vão no endereço, para mandar o link a alguém, como no zoom da T12. Mudar o papel ou a família tira o endpoint.
- Q: Muda o MQD ou o BFF? → A: Não.

## Requisitos
- **FR-001**: Sem endpoint escolhido, a T11 mostra "Por endpoint" (o resumo) e, abaixo, "Ao longo do período" (a série).
- **FR-002**: O resumo ordena pelo IC, do pior para o melhor; sem IC vai para o fim. Linha sem endpoint não tem "Investigar".
- **FR-003**: Com endpoint escolhido, a série é só dele e o resumo some; "Todos os endpoints" volta.
- **FR-004**: Vazio do resumo: "Nenhum endpoint com respostas validadas {período} com esses filtros."

## Critérios de sucesso
- **SC-001**: Da T11 ao endpoint que derruba o IC em um clique, com o link pronto para mandar.
- **SC-002**: Portões verdes.
