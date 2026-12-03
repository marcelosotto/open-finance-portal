# Especificação: Telas do menu MQD

**Branch**: `010-telas-do-mqd` (o trabalho segue na main do checkout) · **Criada**: 2026-12-03 · **Situação**: Implementada

**Entrada**: o menu MQD do portal abria "Esta tela ainda não está disponível." O BFF passou a ler e agir pelo Validador
MQD de verdade (spec 009 do back-office, `62369e5`); faltam as telas T10 a T16 para a Engenharia.

**Origem**: T10 a T16 de `docs/08-telas/menus-dos-modulos.md` do back-office e as rotas `/v1/mqd/*` do contrato do BFF.
Componentes próprios e genéricos, como as demais telas (ADR-010 do back-office): sem o nome nem o pacote do design
system corporativo.

## Clarifications

### Session 2026-12-03

Respondidas pela opção recomendada, sem pausa. O pedido foi "comece as telas", depois do BFF.

- Q: O motivo das ações é obrigatório? → A: Como nas outras telas, é opcional; o portal completa o que faltar
  (`motivo.ts`). O limite é o do MQD: 500 caracteres.
- Q: Qual régua no reprocessamento? → A: Campo de texto com o `reguaId`; o BFF ainda não lista as réguas (T17 é de uma
  spec seguinte).
- Q: A T11 é "por endpoint", mas o MQD agrega por período com os filtros pedidos. → A: A tela mostra uma linha por dia
  ou por hora, com papel, família e granularidade; a quebra por endpoint depende do MQD (pergunta ao usuário).

## Telas

### T10 — MQD › Prévia do IQD
Mês (padrão: o corrente em UTC); "dezembro/2026 · provisório", o IQD com a classificação (ícone e palavra), o risco de
não conformidade e os avisos do MQD. Tabela por família: IC, IR, FC ("não informado" sem as métricas do cliente
oficial), IQF, IA e a classificação. Embaixo, a saúde do Validador MQD: cobertura, atraso da ingestão e as métricas do
cliente oficial. Vazio: "Ainda não há respostas validadas neste mês."

### T11 — MQD › Conformidade por endpoint
Filtros: papel (padrão transmissora, `SERVER`), família e granularidade (dia ou hora). Tabela por período: validadas de
recebidas, IC, cobertura, conformidade ampliada e situação, com "amostra insuficiente".

### T12 — MQD › Outras instituições
Mês; uma linha por transmissora no papel `CLIENT`, pelo nome do cadastro do Coletor (sem cadastro, o organisationId).

### T13 — MQD › Erros
Filtros de estado e papel; tabela com estado, instituição, endpoint, campo, tipo, ocorrências e última vez; "Mais
erros" pelo cursor. "Ver" abre o painel: origem, papel, instituição, o que a régua pede, o valor mascarado, o caminho de
exemplo, a primeira evidência e as interações por hora com cada `fapiInteractionId`.

### T14 — MQD › Alertas
Abas Abertos, Reconhecidos e Encerrados; nível com ícone e palavra, o que o gatilho quer dizer, papel, instituição,
endpoint e abertura. "Reconhecer" (com a ação "fazer") abre o painel com o motivo e manda o `If-Match` com a versão
lida; a recusa (versão mudada) aparece embaixo e o painel continua aberto.

### T15 — MQD › Retorno oficial
Tipo (IQD mensal ou tickets semanais), arquivo CSV de até 5 MB e motivo; o arquivo vai como veio, em formulário. Mostra
o registro (linhas, período, SHA-256) e a lista das cargas.

### T16 — MQD › Reprocessar
Período em dias UTC (o fim não incluso, depois do início), a régua e o motivo; mostra a situação (na fila, em
andamento, concluído, falhou) e as respostas lidas e gravadas, relendo a cada 5 s até terminar.

## Requisitos
- **FR-001**: As telas T10 a T16 DEVEM abrir pelo menu que o BFF libera (RN04) e chamar só o BFF.
- **FR-002**: O semáforo, a classificação e o nível DEVEM ter ícone e palavra, nunca só a cor (RNF10).
- **FR-003**: As ações DEVEM respeitar as ações da tela no `GET /v1/eu`; sem "fazer", a T14 só lê.
- **FR-004**: A lógica de formatação e conferência (`src/logica/mqd.ts`) DEVE ter 100% de cobertura.

## Critérios de sucesso
- **SC-001**: Os testes de componente das sete telas passam, com a lógica a 100%.
- **SC-002**: No ambiente local (127.0.0.1:5173), com o MQD de verdade, a Engenharia lê as sete telas, reconhece um
  alerta e carrega um arquivo de tickets.
