# Especificação: Zoom da instituição

**Branch**: `011-zoom-da-instituicao` (o trabalho segue na main do checkout) · **Criada**: 2026-12-03 · **Situação**: Implementada

**Entrada**: pedido do usuário: o detalhe de uma instituição a partir de Outras instituições (T12), para quem investiga por
que a nota de um banco está ruim, "nesse zoom que ele vai dando, até achar o motivo daquela nota ali ruim". As linhas da
T12 não abriam, e a tela não explicava IC, conformidade ampliada nem a situação.

**Origem**: spec 012 do MQD (`d8f35a4`), spec 010 do back-office (`50e3fdc`), T12, T13, T14 e T08 do back-office, RN48 e
RN57 (evidência pronta para levar ao banco).

## Clarifications

### Session 2026-12-03

Respondidas pela opção recomendada, sem pausa.

- Q: Tela nova ou a T12 com o banco escolhido? → A: A T12, com os níveis no endereço:
  `#T12?mes=…&banco=…&endpoint=…&erro=…`. O link vai para outra pessoa, recarregar mantém o nível e voltar no navegador
  volta um nível, com o mês e os filtros de cima.
- Q: Como medir o que mais derruba a nota? → A: Pelas respostas com o erro no mês ("Tirou 36 respostas do IC"), não
  pelas ocorrências: uma resposta com vários registros errados tira uma resposta só. Erros de schema tiram do IC; os de
  cabeçalho e de negócio, da conformidade ampliada.
- Q: Como levar a evidência ao banco? → A: "Copiar a evidência" (texto para a mensagem) e "Baixar a evidência (JSON)",
  montados do erro e dos `fapiInteractionId`, mais a resposta mascarada de cada interação. Nada de dado de cliente.
- Q: A ordem da lista da T12? → A: Da pior nota para a melhor, com "Investigar" em cada linha.

## Telas

### T12 — Outras instituições (lista)
"Como ler esta tela" (IC, conformidade ampliada, cobertura e situação, com os limiares), as transmissoras da pior nota
para a melhor e "Investigar".

### Nível do banco
Trilha "Outras instituições › Banco". Cartões de IC, conformidade ampliada, cobertura e respostas validadas; o porquê da
cor numa frase ("O IC está em 62,7%, abaixo do limiar oficial de 95,0%.", ou por que a amostra não basta para acusar o
banco) e quanto as regras além do schema tiram. "O que mais derruba a nota": os erros do mês por impacto, com o problema
em português e "Investigar". "Onde a nota cai": por família e por endpoint, da pior nota para a melhor, com "Abrir" no
endpoint. Os alertas abertos do banco.

### Nível do endpoint
A primeira ocorrência de erro no mês e se ainda está acontecendo (última vez nas últimas 2 horas). A nota por dia ou por
hora, com a primeira ocorrência marcada, amostra insuficiente e cobertura baixa. Os erros do endpoint por impacto.

### Nível do erro
O problema em português, a regra quebrada com a referência (schema oficial; RN30, RN31, RN35 ou RN36 do MQD), o campo, o
que a regra pede, o que veio (mascarado), o caminho de exemplo, o impacto, desde quando e se continua. A evidência: copiar,
baixar e as respostas com o erro por hora; "Ver a resposta" abre ali mesmo o corpo mascarado, com o valor de cada caminho
em destaque.

## Requisitos
- **FR-001**: Cada nível DEVE ter a trilha, e voltar DEVE manter o mês e os filtros de cima.
- **FR-002**: O endereço DEVE guardar o mês, o banco, o endpoint e o erro; o portal DEVE seguir o voltar do navegador.
- **FR-003**: A lógica do zoom (`src/logica/zoom.ts`) DEVE ter 100% de cobertura.

## Critérios de sucesso
- **SC-001**: No ambiente local, com a massa do Simulador, do banco com a pior nota até a resposta que a derruba em
  quatro cliques.
