# Constituição do portal da plataforma de Open Finance

Alinhada à constituição 1.0.0 do back-office (`open-finance-backoffice/.specify/memory/constitution.md`) e ao ADR-010
dele. Quando as duas divergirem, vale a do back-office para regra de negócio e esta para o que é só do portal.

## Princípios centrais

### I. O back-office é a fonte da verdade
Telas, textos, perfis, matriz e frases estão em `open-finance-backoffice/docs/` e o contrato em
`open-finance-backoffice/openapi/bff.yaml`. O portal **não cria regra**: só desenha o que o BFF devolve. Toda spec
cita os IDs de origem (T, RN, UC, PR, ADR).

### II. Só o BFF
O portal só chama o BFF (PR03). Nenhuma tela chama um módulo direto, e o portal não guarda dado de cliente além da
tela aberta.

### III. Perfil pelo BFF
Os menus e as ações vêm de `GET /v1/eu`; o portal nunca mostra um item que o BFF não liberou (RN04). No local, o
seletor de perfil manda `X-Perfil-Teste` e `X-Usuario-Teste`; não há login (ADR-010).

### IV. Frases do BFF, sem nada técnico para o Atendimento
O texto de semáforo, linha do tempo, o que dizer e erro vem pronto do BFF (`title` do `problem+json`, frases do
catálogo). O portal não reescreve frase nem mostra JSON, status HTTP, nome de campo ou identificador ao Atendimento
(PR06). O semáforo nunca depende só da cor: tem ícone e palavra (RNF10).

### V. Documento só no corpo e nunca guardado
CPF, CNPJ e conta só vão no corpo do `POST` da busca; o campo é limpo depois da busca, sem autocompletar, e o valor
nunca vai para URL, armazenamento do navegador ou log (PR05, T01).

### VI. Degradar sem esconder
Erro de uma parte vira o estado comum daquela parte (estados comuns do back-office); o resto da tela continua
(PR12).

### VII. Componentes próprios e genéricos
Nenhum nome, pacote ou marca de design system corporativo. O visual segue o formato do portal interno (menu escuro
à esquerda que abre e fecha, barra clara no topo), com componentes próprios que o time do portal possa trocar pelos
oficiais sem mudar telas nem chamadas.

### VIII. Anonimato
Nenhum nome, marca, sistema, domínio ou dado que identifique a instituição dona da plataforma, em código, textos,
exemplos, nomes de arquivo ou commits. Todo commit passa pela varredura dos termos proibidos.

### IX. Testes primeiro (inegociável)
Cada tela tem teste de componente; os fluxos principais têm teste de ponta a ponta contra o BFF de verdade no
`docker compose`, com os dublês dos módulos. A lógica pura (formatação, escolha de ícone e palavra, montagem de
pedido) tem 100% de linhas e ramos.

### X. Roda 100% local
`docker compose` do back-office sobe o portal em `127.0.0.1:5173`, junto com o BFF. Build e testes rodam em
contêiner na máquina; o CI do GitHub, se existir, só roda em push na `main` e pelo disparo manual.

### XI. Simplicidade
React com TypeScript e Vite; Vitest e Testing Library nos testes de componente; Playwright no ponta a ponta. Nenhuma
dependência nova sem necessidade demonstrada no plano da spec.

## Fluxo de trabalho e portões
- Cada spec segue o Spec Kit (specify, clarify, plan, tasks, analyze, implement) num branch próprio.
- Portões na máquina: tipos estritos (`tsc`, que faz o papel do lint), testes de componente com cobertura e o ponta
  a ponta contra o BFF.
- Push, PR e merge só com ordem do dono do produto.

## Governança
Emendar exige mudança neste arquivo com o motivo e a versão nova; o que muda regra de negócio muda primeiro no
back-office. Versão semântica como no back-office.

**Versão**: 1.0.0 | **Ratificada**: 2026-11-27 | **Última emenda**: 2026-11-27
