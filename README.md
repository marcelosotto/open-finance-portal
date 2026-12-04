# Portal da plataforma de Open Finance

Telas em React com TypeScript da plataforma de consumo de Open Finance Brasil da instituição, no formato do portal
interno: menu escuro à esquerda que abre e fecha, barra clara no topo e conteúdo em fundo claro. O portal **só fala
com o BFF** do back-office (`open-finance-backoffice`), e os componentes são próprios e genéricos.

Decisão: ADR-010 do back-office. Perfis, matriz, frases e regras de tela ficam no back-office; este repositório só
desenha o que o BFF devolve.

O back-office tem dois perfis: Atendimento e Engenharia. O seletor "Perfil de teste" do local usa `bruna.teste`
(Atendimento) e `igor.teste` (Engenharia); a Engenharia muda o que antes era do perfil Configuração, que deixou de
existir. O menu "Configuração" (T50, T51, T53) e a tela "Configuração do Coletor" (T32) continuam.

## Situação
Repositório novo. As specs seguem a sequência do back-office (`docs/07-gerenciamento/sequencia-de-specs.md`):
`001-casca-e-situacao` (casca, T00, busca e coleta) e `002-simulador` (T40 a T42 e a auditoria T53; precisa da spec 004 do BFF).
A `008-ajustes-de-layout-e-massa` registra os ajustes de uso: menu com rolagem própria, painéis em gaveta, motivo
opcional e a massa do Simulador com a página do cliente e a do consentimento (a T44 saiu do menu).
A `009-agenda-da-coleta` traz a Saúde do Coletor (T30) em frase, cartões e situação por transmissora, e a nova
Agenda da coleta (T34), com a próxima coleta de cada fluxo.
A `010-telas-do-mqd` desenha o menu MQD (T10 a T16) sobre o Validador MQD de verdade: prévia do IQD, conformidade,
outras instituições, erros com a evidência, alertas com reconhecimento, retorno oficial e reprocessamento.
A `011-zoom-da-instituicao` abre cada banco da T12: a nota explicada, onde cai, desde quando, o erro e a resposta
mascarada, com a trilha e os filtros no endereço.
A `014-zoom-dos-erros-da-coleta` faz o zoom dos erros dentro da Saúde (T30): do cartão "Coletas na última hora" ou do
banco até o erro por código e endpoint, a evolução por hora com o começo do problema, os fluxos com o erro e a chamada que
falhou, com a trilha e o nível no endereço; a Agenda (T34) filtra pelo último desfecho.
A `012-periodo-das-consultas` põe nas telas do MQD o seletor de período no padrão do CloudWatch e do Dynatrace:
atalhos de 5 minutos a 30 dias, calendário, intervalo de data e hora, setas e atualização automática, abrindo na
última 1 hora.
A `013-zoom-da-propria-instituicao` abre, a partir de cada família da prévia do IQD (T10), o mesmo zoom da T12 para a
própria instituição como transmissora: a família, o endpoint, o erro e a resposta mascarada.
A `015-resumo-por-endpoint-da-t11` põe na T11, acima da série, uma linha por endpoint no período inteiro, do pior IC
para o melhor; "Investigar" mostra a série só daquele endpoint, com o papel, a família e o endpoint no endereço.

## Como rodar
- Portões (tipos, testes de componente com cobertura e build), num contêiner do Node:
  `bash tools/portoes-no-docker.sh`
- Ambiente: no back-office, `docker compose --profile dubles up --build -d` sobe o portal em
  `http://localhost:5173`, junto com o BFF. Com a porta 8080 da máquina ocupada, `SIMULADOR_PORTA=18080`.
- Ponta a ponta (Playwright num contêiner ligado à rede do compose): `bash tools/e2e-no-docker.sh`
- Desenvolvimento com recarga: `npm run dev`, com `BFF_URL` apontando para o BFF (padrão `http://localhost:8090`).
