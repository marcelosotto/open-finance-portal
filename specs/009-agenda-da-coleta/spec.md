# Especificação: Saúde nova do Coletor e Agenda da coleta

**Branch**: `ultima-releitura-na-saude` · **Criada**: 2026-11-30 · **Situação**: Implementada

**Entrada**: a T30 diz, numa frase e em quatro números, se a coleta está em dia, por transmissora; a nova T34 mostra
o que o Coletor coleta de cada consentimento, quando coletou e quando coleta de novo.

**Origem**: contrato combinado entre Coletor, BFF e portal em 30/11/2026 (`GET /v1/coletor/saude` com
`transmissoras[].organisationId`, `GET /v1/coletor/fluxos/resumo` e `GET /v1/coletor/fluxos` com `ordem`,
`atrasados`, `consentId` e `resourceId`).

## T30 — Coletor › Saúde
- No topo, à direita: "atualizado às HH:MM:SS · a cada 30 s".
- Faixa de frase única, na cor da pior situação: "1.240 fluxos ativos: 1.198 em dia, 42 atrasados. O mais atrasado
  está há 12 min, no HML-Sicoob." e o motivo, quando houver (transmissora parada, taxa de erro ou o motivo da saúde).
- Quatro cartões: Em dia (ativos − vencidos), Atrasados (vencidos), Coletas na última hora ("X deram certo · Y com
  erro": ok = round(coletas × (1 − taxa de erro))) e Lista de consentimentos ("relida há N min", "N novos"; em falha,
  vermelho).
- Tabela por transmissora, saúde e resumo juntos pelo `organisationId`: Transmissora, Situação (Em dia, Atenção,
  Parado), Fluxos ativos, Em dia, Atrasados ("8 · 5 min"), Última coleta ("há 1 min"), Na última hora ("310 ok ·
  1 erro"). Cada título explica a coluna ao passar o mouse. O nome abre a T34 filtrada pela transmissora, quando o
  perfil vê a T34.
- Situação: Parado com ativos > 0 e nenhum em dia; Atenção com algum vencido ou a saúde em amarelo ou vermelho;
  senão Em dia.
- Sem o resumo (falha ou perfil sem permissão), a tela continua com o que a saúde manda e esconde Fluxos ativos, Em
  dia e Última coleta.
- "Detalhes técnicos", recolhido: o semáforo geral, a releitura por extenso, 429, 423, 529, erro, quarentena,
  bloqueados, captura, envio, buffer, base de transações e instâncias. Os alertas abertos ficam embaixo.

## T34 — Coletor › Agenda da coleta
- Filtros: transmissora (do resumo), tipo de coleta (os cinco fluxos), situação (ativo, em quarentena, bloqueado,
  desligado), "Só atrasados" e a busca por consentimento ou recurso ("urn:…" vai como `consentId`, o resto como
  `resourceId`). Sempre `ordem=proximaColeta`; "Carregar mais" pelo `proximoCursor`.
- Colunas: Transmissora (+ consentId), O que coleta (nome em português + resourceId), Frequência ("todo dia", "a cada
  6 dias", "todo mês"), Última coleta (data e hora, desfecho em palavras e "Nª falha seguida"), Próxima coleta (data
  e hora, "atrasado N min", "nova tentativa", "parado até reativar"), Dados até (`dataCoberta` ou "nunca coletado").
- O endereço guarda o filtro de entrada (`#T34?transmissora=…`).

## Decisões
- O BFF não filtra pelo fluxo, só pela família: o tipo de coleta manda `familia` e a tela mostra só o fluxo escolhido
  da página (o cartão tem transações e faturas na mesma família).
- A releitura não informa de quanto em quanto tempo roda: o cartão mostra "N novos" sem "a cada N min".
- O alerta mais grave saiu do topo (o desenho aprovado põe ali só a hora da atualização); a lista de alertas
  continua no fim da tela.
- A T31 continua como está.

## Critérios de sucesso
- 100% de cobertura na lógica pura (`src/logica/saude.ts`, `src/logica/agenda.ts`) e testes de componente das duas
  telas com o BFF falso.
