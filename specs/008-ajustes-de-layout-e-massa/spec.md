# Especificação: Ajustes de layout e o fluxo da massa do Simulador

**Branch**: `claude/ajustes-de-layout-492a57` · **Criada**: 2026-11-30 · **Situação**: Feita

**Entrada**: ajustes pedidos pelo dono do produto usando o portal, um de cada vez, com print no navegador embutido.

**Origem** (no back-office): T43, T44, RN35, RN49, RN80, RN95, RN96, padrão de cadastro (`docs/08-telas/configuracao.md`).
Revê pontos das specs 002 (motivo) e 005 (T43 e T44).

## Clarifications

### Session 2026-11-30

- Q: O menu lateral rola junto com a tela? → A: Não. A casca ocupa a altura da janela; o menu e a área de conteúdo
  rolam cada um por si, e a barra do topo fica fixa.
- Q: Onde abre o painel de "Mudar", "Novo" e "Ver"? → A: Numa gaveta à direita (`PainelLateral`), com rolagem própria,
  foco ao abrir e Esc para fechar; nada abre no fim da página, e o conteúdo da gaveta não vaza para os lados.
- Q: O motivo é obrigatório? → A: Não. Revê a spec 002: o campo é opcional; vazio, o portal manda
  "Mudança de teste feita pelo portal, sem motivo informado."; com menos de 10 caracteres, completa o texto, para
  cumprir a RN35 do BFF (10 a 1000). Acima de 1000, o Salvar fica desligado.
- Q: Como fica a aba Clientes da T43? → A: Paginada (50 por página, com `temMais`), com o filtro "Todos os bancos"
  (padrão) ou um banco, busca pelo documento fictício e só o botão "Ver" em cada linha. As abas se agrupam em
  Consultar (Clientes) e Configurar (Lotes, Distribuições, Mundo virtual, Ajustes, Limpeza).
- Q: E o "Ver" do cliente? → A: Abre a página do cliente, com "‹ Voltar para a lista de clientes", que devolve a
  lista como estava. A página mostra os dados do cliente e, por banco, os produtos e os consentimentos.
- Q: A T44 continua? → A: Não. Revê a spec 005: os consentimentos do Simulador ficam dentro da massa. O consentimento
  abre numa página própria (resumo, permissões, recursos com o estado de cada um e as ações do estado: revogar,
  aprovar ou recusar a alçada) e volta para o cliente. A T44 sai do menu do portal; a permissão de ver e de mudar
  consentimentos continua vindo das ações da T44 no `GET /v1/eu`.
- Q: Existe "Adicionar produto"? → A: Não. Como no Open Finance, o consentimento nasce com os produtos que compartilha
  (o Simulador grava os recursos na criação e não acrescenta depois). O "+ Novo consentimento" escolhe banco, produtos,
  receptora, permissões e prazo; o portal cria os produtos que faltam e, em seguida, o consentimento só com eles.
- Q: E o produto que o cliente já tem no banco? → A: É reaproveitado, com "(já tem)" na caixa: dois consentimentos
  apontam para o mesmo recurso, sem duplicar.
- Q: Quais permissões? → A: As que cobrem os produtos marcados, com o cadastro sempre; o grupo de operações de crédito
  vai inteiro, porque o agrupamento não se divide. Dá para ajustar à mão.
- Q: E o cliente avulso? → A: O Simulador o cria sem consentimento (UC06). O painel tem a caixa "Criar também um
  consentimento neste banco", marcada por padrão: o portal cria o consentimento logo depois, com os produtos que o
  cliente ganhou e as permissões que os cobrem, a primeira receptora e 12 meses.

## Casos de borda
- Produto recusado no meio do "Novo consentimento": os já criados ficam guardados ("Já separados para este
  consentimento"), o recusado continua marcado e o banco fica travado; o próximo Salvar não duplica produto.
- Consentimento recusado depois dos produtos: o painel continua aberto e o Salvar seguinte só cria o consentimento.
- Falha no consentimento do avulso: o cliente fica criado e o aviso diz o motivo e "crie pela página do cliente".
- Só com a ação `ver`: vê a lista, a página do cliente e a do consentimento, sem botões de mudar (a Engenharia, que
  antes só via, agora muda).

## Requisitos *(obrigatório)*
- **FR-001**: Menu e conteúdo rolam separados; os painéis de cadastro abrem na gaveta à direita.
- **FR-002**: O motivo é opcional e o portal sempre manda um `X-Motivo` válido para a RN35.
- **FR-003**: A T44 não aparece no menu; o consentimento é uma página dentro da massa.
- **FR-004**: Só o "+ Novo consentimento" cria produto, e só para o consentimento que está sendo criado, reaproveitando
  o que o cliente já tem no banco.

## Critérios de sucesso
- **SC-001**: Portões verdes (`bash tools/portoes-no-docker.sh`): tipos, testes de componente e 100% na lógica pura
  (`gruposDosProdutos` e `motivoParaEnviar` incluídos).
- **SC-002**: Conferido no navegador contra o Simulador do compose, com print a cada ajuste.

## Fora do escopo (pede o back-office)
- Total de clientes por banco, transações por recurso e clientes de um lote: o BFF não oferece.
- Tirar a T44 do catálogo do BFF e da documentação do back-office.
- Motivo opcional também na RN35 do BFF.
- Cliente de perfil alto-volume com consentimento: o Coletor real pede um ano de transações e pode derrubar o
  Simulador local por memória.
