# Especificação: Cadastros do Simulador no portal

**Branch**: `006-cadastros-do-simulador` · **Criada**: 2026-11-28 · **Situação**: Rascunho

**Entrada**: fechar as telas T40 (Bancos simulados), T41 (Perfis) e T42 (Cenários e anomalias) no padrão de cadastro,
sobre a spec 008 do BFF. Antes, a T40 só mudava o perfil, a T41 era só leitura e a T42 só tinha o quadro de anomalias.

**Origem** (no back-office): T40, T41, T42, RN31, RN35, RN38, RN40, padrão de cadastro (`docs/08-telas/configuracao.md`).

## Clarifications

### Session 2026-11-28

Respondidas pela opção recomendada, sem pausa, como o dono do produto pede no Spec Kit.

- Q: Como fica a T40? → A: Lista com banco (etiqueta "anomalia"), endereço, perfil, público, quantos produtos e
  situação; "+ Novo banco", Editar, Inativar ou Reativar; quem tem só `ver` vê com "Ver" (a Engenharia, que antes só via, agora muda). O painel tem nome, perfil (com a
  descrição), público, os 12 produtos com "marcar todos" e "limpar" e, só em Editar, a seção "Avançado" (QCA,
  capacidade mínima 300, limite operacional).
- Q: "Inativar" apaga? → A: O Simulador apaga banco sem clientes. A confirmação avisa; o aviso depois diz o que
  aconteceu (apagado ou inativo).
- Q: A T41? → A: Perfis de comportamento em leitura, com como se comportam e os bancos que usam. Perfis de dados no
  padrão de cadastro: Ver e Copiar nos prontos; Editar, Copiar e Apagar nos criados; "+ Novo perfil de dados". A cópia
  sugere o nome "{nome}-copia".
- Q: A T42? → A: Regras de cenário no padrão de cadastro, com o interruptor "Ligada" na linha (pede só o motivo), os
  campos do efeito conforme o tipo e o período em UTC. O quadro de anomalias vira banco × anomalia, com um interruptor
  por célula.

## Requisitos *(obrigatório)*
- **FR-001**: Toda escrita DEVE mandar o motivo em `X-Motivo`; mudança, com `If-Match` da versão lida.
- **FR-002**: O "Salvar" só liga com os campos válidos (nome, faixas, capacidade, alcance, efeito, período).
- **FR-003**: Quem tem só a ação `ver` vê as três telas sem os botões de mudar, com o painel em leitura. (Revisto: o back-office passou a ter só os perfis Atendimento e Engenharia; o que era da Configuração é da Engenharia.)

## Critérios de sucesso
- **SC-001**: Testes de componente e 100% na lógica pura (`src/logica/cadastros.ts`).
- **SC-002**: Ponta a ponta contra o Simulador de verdade: criar, editar e inativar um banco; copiar e apagar um
  perfil de dados; criar, desligar e apagar uma regra.
