# Especificação: O que faltava nas telas do Coletor

**Branch**: `007-telas-do-coletor` · **Criada**: 2026-11-28 · **Situação**: Rascunho

**Entrada**: comparar cada tela documentada do Coletor com o portal e fechar o que faltar, sem rota nova no Coletor.

**Origem** (no back-office): T30, T31, T32, T33, padrão de configuração e de cadastro (`docs/08-telas/`), C-05, C-06,
C-07, C-08.

## Clarifications

### Session 2026-11-28

Respondidas pela opção recomendada, sem pausa, como o dono do produto pede no Spec Kit.

- Q: O que falta na T30? → A: O alerta mais grave no topo ("! Banco Lento: … (e mais N)"), a captura (chamadas por
  resultado) e o envio por destino (aceites, recusas e descartes), que o BFF já devolve. Registros por papel, URLs fora
  do catálogo e versões da biblioteca o Coletor não informa: a tela diz isso, sem inventar número.
- Q: A T31? → A: Filtros por transmissora (o cadastro da T33) e por família (recursos, contas, cartão, empréstimos) e
  "Mais fluxos" pelo `proximoCursor`.
- Q: O "histórico" da T32? → A: As mudanças do item na auditoria do BFF (`listarAuditoria` com a chave), da mais nova
  para a mais velha. "Ver antes e depois" mostra, antes de salvar, o que muda campo a campo.
- Q: A T33 para quem só tem `ver`? → A: (Revisto: a Engenharia agora muda a T33.) "Ver" abre o painel em leitura (nome, organisationId, situação).

## Requisitos *(obrigatório)*
- **FR-001**: Nenhuma rota nova no BFF nem no Coletor.
- **FR-002**: Filtro trocado volta à primeira página e limpa a seleção.

## Critérios de sucesso
- **SC-001**: Testes de componente e 100% na lógica pura (`src/logica/coletor.ts`).
- **SC-002**: Ponta a ponta contra o Coletor de verdade.

## Fora desta spec
- T50 (destinos de alerta) e a auditoria de operação do Coletor na T53: dependem de decisão e de rota que o Coletor não
  tem (lista de destinos cadastrados; auditoria sem `fluxoId`).
