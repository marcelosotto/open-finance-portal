# Especificação: Massa, consentimentos e receptoras do Simulador no portal

**Branch**: `005-massa-consentimentos-receptoras` · **Criada**: 2026-11-28 · **Situação**: Rascunho

**Entrada**: as três telas do Simulador que faltavam: T43 (Massa de dados), T44 (Consentimentos) e T45 (Receptoras),
sobre a spec 007 do BFF.

**Origem** (no back-office): T43, T44, T45, RN35, RN40a, PR05, S-08, padrão de cadastro (`docs/08-telas/configuracao.md`).

## Clarifications

### Session 2026-11-28

Respondidas pela opção recomendada, sem pausa, como o dono do produto pede no Spec Kit.

- Q: Como fica a T43? → A: Resumo no alto e seis abas (Clientes, Lotes, Distribuições, Mundo virtual, Ajustes,
  Limpeza), cada uma no padrão de cadastro, com painel lateral, motivo, Cancelar e Salvar.
- Q: O lote sem distribuição salva? → A: "Igual entre os bancos ativos", com o perfil cliente comum; ou uma
  distribuição salva, pelo nome.
- Q: A limpeza? → A: "Ver o que será apagado" mostra a contagem sem pedir motivo; depois, a caixa "Entendi que isso
  não pode ser desfeito", o motivo e o botão vermelho "Apagar".
- Q: A T44? → A: (Revisto na spec 008: a T44 saiu do menu; o consentimento virou página dentro da massa, aberta pelo cliente.) Pede o documento do cliente fictício e lista os consentimentos dele; "Recursos" lê o detalhe do
  consentimento; as ações seguem o estado (revogar; aprovar ou recusar a alçada).
- Q: A T45? → A: A lista sem credenciais; na criação, a faixa com usuário e senha até "Já copiei".

## Requisitos *(obrigatório)*
- **FR-001**: Toda escrita DEVE mandar o motivo em `X-Motivo` (opcional na tela desde a spec 008); o erro do BFF aparece no painel, que continua aberto.
- **FR-002**: A Engenharia muda; quem tem só a ação `ver` vê as telas sem os botões de mudar. (Revisto: o back-office passou a ter só os perfis Atendimento e Engenharia; o que era da Configuração é da Engenharia.)
- **FR-003**: As credenciais de teste só aparecem na faixa da criação.

## Critérios de sucesso
- **SC-001**: Testes de componente e 100% na lógica pura (`src/logica/simulador.ts`).
- **SC-002**: Ponta a ponta (só leitura) contra o Simulador de verdade.
