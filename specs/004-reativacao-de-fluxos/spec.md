# Especificação: Reativar fluxos na T31

**Branch**: `004-reativacao-de-fluxos` · **Criada**: 2026-11-28 · **Situação**: Rascunho

**Entrada**: a T31 só lia. A spec 006 do BFF (`reativacao-de-fluxos`) ligou a reativação; esta spec põe os botões.

**Origem** (no back-office): T31, RN35, RN47, Q07, C-06, spec 006 do BFF.

## Clarifications

### Session 2026-11-28

Respondidas pela opção recomendada, sem pausa, como o dono do produto pede no Spec Kit.

- Q: Quem vê os botões? → A: Quem tem a ação `fazer` na T31 pelo `GET /v1/eu` (Engenharia).
- Q: Por linha e em lote? → A: "Reativar" em cada linha e "Reativar selecionados (n)" com caixas de marcar; os dois
  abrem a mesma janela, que pede só o motivo.
- Q: Como aparece o resultado? → A: Uma faixa "Resultado da reativação" com uma linha por fluxo, em palavras:
  Reativado, Não estava parado, Autorização sem validade, A transmissora não respondeu, Não encontrado.
- Q: E pausar? → A: Não há pausa por fluxo no Coletor; tirar da coleta é "Inativar" a transmissora na T33.

## Requisitos *(obrigatório)*
- **FR-001**: Com `fazer`, a T31 DEVE ter "Reativar" por linha e em lote, com o motivo obrigatório.
- **FR-002**: O resultado DEVE aparecer por fluxo, e a lista recarrega.
- **FR-003**: Erro do BFF aparece na janela, que continua aberta.

## Critérios de sucesso
- **SC-001**: Testes de componente e 100% na lógica pura (`src/logica/reativacao.ts`).
