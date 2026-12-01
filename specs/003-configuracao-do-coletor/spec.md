# Especificação: Configuração do Coletor no portal

**Branch**: `003-configuracao-do-coletor` · **Criada**: 2026-11-28 · **Situação**: Rascunho

**Entrada**: as telas T32 (Configuração do Coletor) e T33 (Instituições e endpoints) mostravam só o estado do BFF
(501). A spec 005 do BFF (`configuracao-do-coletor`) ligou os itens do Coletor; esta spec desenha as duas telas.

**Origem** (no back-office): T32, T33, RN31, RN35, RN36, RN38, padrão de tela de configuração e de cadastro
(`docs/08-telas/configuracao.md`), spec 005 do BFF.

## Clarifications

### Session 2026-11-28

Respondidas pela opção recomendada, sem pausa, como o dono do produto pede no Spec Kit.

- Q: De onde a T32 lê? → A: De `GET /v1/configuracao/itens?modulo=coletor`: as seis seções, cada uma com o valor, a
  versão e a última mudança. Cada seção abre em leitura (item, valor atual, regra) e tem o próprio "Editar".
- Q: Que tipo de campo cada valor ganha? → A: Número para número, caixa de marcar para sim ou não, caixas de marcar
  para os métodos do filtro do MQD (lista fechada do contrato) e para os fluxos ligados (desmarcar tira o fluxo),
  texto separado por vírgula para as listas abertas (versões desligadas, canais de alerta). O tipo vem do valor lido.
- Q: O que a T33 muda? → A: O nome (Editar) e a situação (Inativar ou Reativar), e cadastra pelo `organisationId` e o
  nome ("+ Nova transmissora"). URL base, QCA e certificado ficam fora: o Coletor não os guarda (clarificação da spec
  005 do BFF).
- Q: Erros? → A: 412, 422 (com os campos que o módulo apontou) e 409 aparecem embaixo do formulário, que continua
  aberto com o que foi preenchido.
- Q: O ponta a ponta muda o Coletor? → A: Muda o teto da cota e volta ao valor de antes, contra o Coletor de verdade
  (perfil `coletor` do compose). Os testes que dependem dos dados dos dublês ganham a etiqueta `@dubles`; o script
  escolhe pelos contêineres de pé.

## Cenários de uso e testes *(obrigatório)*

### História 1 — Mudar uma seção (P1)
Engenharia abre a T32, clica em "Editar" na cota, muda o teto, escreve o motivo e salva; a seção volta à leitura com
a versão nova e a última mudança.

### História 2 — Transmissoras (P1)
Engenharia cadastra, renomeia, inativa e reativa transmissoras na T33, sempre com motivo.

### História 3 — Só com `ver`, só vê (P1)
(Revisto: o back-office passou a ter só os perfis Atendimento e Engenharia; o que era da Configuração é da Engenharia.) Quem tem só a ação `ver` vê as duas telas sem "Editar", "Inativar" e "+ Nova transmissora".

## Requisitos *(obrigatório)*
- **FR-001**: A T32 DEVE mostrar as seções em leitura e, com a ação `alterar`, o formulário com motivo, "Cancelar" e
  "Salvar", mandando `If-Match` com a versão lida e `X-Motivo` codificado.
- **FR-002**: A T33 DEVE listar as transmissoras (nome, `organisationId` abreviado, situação) e, com `alterar`,
  "+ Nova transmissora", "Editar" e "Inativar" ou "Reativar".
- **FR-003**: O erro do BFF DEVE aparecer embaixo do formulário, com o `title`, o `detail` e os campos.

## Critérios de sucesso
- **SC-001**: Testes de componente das duas telas e 100% na lógica pura (`src/logica/coletor.ts`).
- **SC-002**: O ponta a ponta muda e volta a cota contra o Coletor de verdade.
