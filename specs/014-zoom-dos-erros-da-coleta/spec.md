# Especificação: Zoom dos erros da coleta

**Branch**: `014-zoom-dos-erros-da-coleta` (o trabalho segue na main do checkout) · **Criada**: 2026-12-03 · **Situação**: Implementada

**Entrada**: o analista não acha os erros da coleta pela Saúde (T30). O cartão "Coletas na última hora" mostra
"13.890 · 10.227 deram certo · 3.663 com erro", todos os bancos aparecem em "Atenção", e o clique no banco abria a Agenda
(T34). Lá "tá tudo agendado": os fluxos com 500 seguem reagendados pelo backoff e só vão para a quarentena na 5ª falha
seguida.

**Origem**: spec 011 do Coletor (API 0.7.0: `GET /api/v1/erros`, `/erros/evolucao`, `/fluxos/falha`, filtros da lista
pelo último desfecho; RN46b, RN95, RN96), spec 013 do back-office (rotas `/v1/coletor/erros`, `/v1/coletor/erros/evolucao`,
`/v1/coletor/fluxos/falha` e os filtros novos de `/v1/coletor/fluxos`), T30 e T34, e o zoom da instituição da spec 011
deste portal.

## Clarifications

### Session 2026-12-03

- Q: Tela própria ou dentro da Saúde? → A: dentro da T30, decisão do usuário: "eu imaginava ali na saúde da coleta (...)
  aí você clicava, aí ia abrindo e dando zoom". O nível fica no endereço: `#T30?banco=…` (ou `#T30?erros=1`, todos os
  bancos), com o erro (`familia`, `fluxo`, `endpoint`, `desfecho`, `codigo`), a janela (`horas`, `evolucao`) e o fluxo
  (`fluxoId`). O link vai para outra pessoa, recarregar mantém o nível e voltar no navegador volta um nível.
- Q: O que abre o zoom na T30? → A: o cartão "Coletas na última hora" ("Ver os erros", todos os bancos), o nome do banco e
  a coluna "Na última hora" (o banco). A Agenda continua pelos atrasados de cada banco e por links dentro do zoom.
- Q: A janela? → A: a última hora, a mesma do cartão, para o "com erro" bater; 6 h, 24 h e 48 h no seletor. A evolução
  abre em 24 h.
- Q: Com todos os bancos, uma linha por banco? → A: não: o mesmo erro no mesmo endpoint junta os bancos ("2 bancos"), na
  ordem de quantas vezes aconteceu. Se só um banco tem o erro, "Investigar" já filtra por ele.
- Q: E onde a base de transações do Coletor está desligada (produção, até o jurídico)? → A: decisão do usuário: os erros e
  as chamadas são volume e ficam no ClickHouse do Coletor, com a mesma chave da base (ADR-012 do Coletor). Desligada, o
  BFF responde 503 com "Os erros da coleta não estão disponíveis neste ambiente.", e a tela mostra esse aviso, sem
  "Tentar de novo". O Coletor fora do ar continua com o erro comum e o botão.
- Q: Quem vê os fluxos e a chamada? → A: quem vê a Agenda (T34), porque as rotas são técnicas (Engenharia). Os outros
  param na evolução, com a nota "A lista de fluxos é da Engenharia."

## Telas

### Nível dos erros
Trilha "Saúde › Erros · {banco ou todos os bancos}". Cartões "Coletas", "Com erro" (a taxa, e que contam para a
quarentena) e "Sem sucesso, sem contar falha" (sem cota, 429, recurso indisponível, lista em preparação). "Onde mais
falha", por tipo de coleta. A tabela dos erros, do que mais aconteceu para o que menos aconteceu: o erro em poucas palavras
("500 · falha passageira", "202 · lista em preparação") com a frase do motivo e a regra (RNxx do Coletor), onde (o tipo
de coleta e o endpoint), quantas vezes ("140 de 200 coletas (70%)"), os fluxos com esse erro agora, se ainda está
acontecendo e "Investigar".

### Nível do erro
O porquê e a regra. A evolução por hora, com barras (as coletas do endpoint e a parte com o erro), o começo do problema
marcado e a frase "Começou em 03/12 às 18:00. Ainda acontecendo (última vez 03/12 às 19:05)." Os fluxos com esse erro
agora, da falha mais recente para a mais antiga: transmissora, consentimento e recurso, falhas seguidas, último código, próxima tentativa
com a espera do backoff, quantas falhas faltam para a quarentena e "Ver a chamada", com "Carregar mais".

### Nível da chamada
O fluxo (transmissora, o que coleta, consentimento, recurso, falhas seguidas com o caminho até a quarentena, próxima
tentativa); o porquê da falha e a regra; a chamada (método e URL, endpoint, status ou timeout, quando e quanto demorou,
repetições da RN44, `correlationId` com "Copiar", `x-fapi-interaction-id` e os códigos do banco); o que o banco devolveu
(o envelope de erro oficial guardado pelo Coletor, ou por que não foi guardado); e o link para o fluxo na Agenda.

### T34 — Agenda da coleta
Filtro novo "Último desfecho": todos, "Com falha (qualquer um sem sucesso)" ou cada desfecho em palavras. Todos os filtros
vão para o endereço (`#T34?transmissora=…&desfecho=com_falha&atrasados=1`), e o voltar do navegador os traz de volta.

## Requisitos
- **FR-001**: Cada nível DEVE ter a trilha, e voltar DEVE manter o banco e a janela de cima.
- **FR-002**: O endereço DEVE guardar o nível e os filtros; o portal DEVE seguir o voltar do navegador e o link colado.
- **FR-003**: A T34 DEVE filtrar pelo último desfecho e guardar todos os filtros no endereço.
- **FR-004**: A lógica do zoom (`src/logica/erros.ts`) DEVE ter 100% de cobertura.

## Critérios de sucesso
- **SC-001**: No ambiente local, com a regra `accounts-500` do Simulador ligada, do cartão da T30 até o 500 das transações
  da conta e até a chamada que falhou em quatro cliques.
