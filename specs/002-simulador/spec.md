# Especificação: Telas do Simulador

**Branch**: `002-simulador` (sobre `001-casca-e-situacao`) · **Criada**: 2026-11-27 · **Situação**: Rascunho

**Entrada**: linha 5 da "Primeira entrega visível" (`open-finance-backoffice/docs/07-gerenciamento/sequencia-de-specs.md`):
as telas do Simulador, para mudar um cenário e ver a coleta reagir.

**Origem** (no back-office): T40, T41, T42, T53, RN31, RN35, RN36, RN40, RN40a, PR08, padrão de tela de configuração
e de cadastro (`docs/08-telas/configuracao.md`), spec 004 do BFF (`alteracao-do-simulador`).

## Clarifications

### Session 2026-11-27

Respondidas pela opção recomendada, sem pausa, como o dono do produto pede no Spec Kit.

- Q: O que dá para mudar nesta spec? → A: O perfil de comportamento de um banco simulado (T40) e as anomalias
  ligadas dele (T42), pelo item `simulador.instituicoes.{endereco}` da spec 004 do BFF. Criar, inativar e apagar
  banco, regras, pacotes e massa ficam para a `configuracao-e-auditoria`.
- Q: Como "ver a coleta reagir"? → A: Depois de mudar, a tela diz "Mudança aplicada." e oferece "Ver a situação da
  plataforma" (T00) e "Ver a saúde do Coletor" (T30). No compose com dublês a coleta não reage (o dublê do Coletor
  é fixo); reage com o Coletor de verdade coletando do Simulador.
- Q: Quem muda? → A: Só quem tem a ação `alterar` na tela, pelo `GET /v1/eu` (Engenharia). (Revisto: o back-office passou a ter só os perfis Atendimento e Engenharia; o que era da Configuração é da Engenharia.) Quem só
  tem `ver` vê sem os botões de mudar.
- Q: Como fica o motivo? → A: (Revisto na spec 008: o campo passou a ser opcional e o portal completa o texto.) Campo obrigatório no painel, de 10 a 1000 caracteres, enviado em `X-Motivo`; o
  painel lê o item antes e manda a versão em `If-Match`. Erro do BFF (412, 422) mostra o `title` (e o `detail` do
  Simulador, quando vier).

## Cenários de uso e testes *(obrigatório)*

### História 1 — Mudar o perfil de um banco simulado (P1)
Na T40, Caio abre "Mudar" num banco, escolhe o perfil, escreve o motivo e salva; a lista mostra o perfil novo.

### História 2 — Ligar e desligar anomalias (P1)
Na T42, Caio marca ou desmarca as anomalias de um banco, com motivo, e salva.

### História 3 — Ver os perfis e a auditoria (P2)
T41 lista os perfis de comportamento e de massa; T53 lista quem mudou o quê, quando, antes, depois e por quê.

### Casos de borda
- Sem motivo: (revisto na spec 008) o Salvar fica ligado e o portal manda um motivo padrão.
- Alguém mudou antes (412): a frase do BFF e "Recarregar".
- Simulador fora (503) ou ausente (404): a frase do BFF no lugar da lista.

## Requisitos *(obrigatório)*
- **FR-001**: T40 DEVE listar os bancos simulados com nome, perfil, situação e anomalias ligadas.
- **FR-002**: O painel "Mudar" DEVE ler o item, mandar `If-Match` e `X-Motivo` e mostrar o resultado ou o erro.
- **FR-003**: T42 DEVE mostrar, por banco, as anomalias do catálogo com as ligadas marcadas, e mudar com motivo.
- **FR-004**: T41 e T53 DEVEM mostrar o que o BFF devolve.
- **FR-005**: Os botões de mudar só aparecem com a ação `alterar` da tela.

## Critérios de sucesso
- **SC-001**: Testes de componente e de ponta a ponta passam; a lógica pura segue com 100%.
- **SC-002**: No compose, a Engenharia muda o perfil do "banco-lento" e vê o registro na auditoria.
