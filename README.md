# Portal da plataforma de Open Finance

Telas em React com TypeScript da plataforma de consumo de Open Finance Brasil da instituição, no formato do portal
interno: menu escuro à esquerda que abre e fecha, barra clara no topo e conteúdo em fundo claro. O portal **só fala
com o BFF** do back-office (`open-finance-backoffice`), e os componentes são próprios e genéricos.

Decisão: ADR-010 do back-office. Perfis, matriz, frases e regras de tela ficam no back-office; este repositório só
desenha o que o BFF devolve.

## Situação
Repositório novo. As specs seguem a sequência do back-office (`docs/07-gerenciamento/sequencia-de-specs.md`):
`001-casca-e-situacao` e `002-simulador`.
