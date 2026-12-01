# Especificação: Casca do portal e situação da plataforma

**Branch**: `001-casca-e-situacao` · **Criada**: 2026-11-27 · **Situação**: Rascunho

**Entrada**: linha 4 da "Primeira entrega visível" (`open-finance-backoffice/docs/07-gerenciamento/sequencia-de-specs.md`)
e ADR-010: o portal em React com o menu escuro que abre e fecha, a barra do topo, o seletor de perfil, a T00, a busca
do cliente (T01 e T02) e as telas da coleta (T30 a T33).

**Origem** (no back-office): ADR-010, PR02, PR03, PR05, PR06, PR12, RN04, RN05, RN10, RN13, RN19, RN23, RN51,
RNF10, T00, T01, T02, T30 a T33, estados comuns, `openapi/bff.yaml` (specs 001 a 003 do BFF).

## Clarifications

### Session 2026-11-27

Respondidas pela opção recomendada, sem pausa, como o dono do produto pede no Spec Kit.

- Q: Como fica a busca por conta, se o BFF ainda não tem a lista de bancos com o COMPE? → A: A opção "Conta"
  aparece desligada, com a frase "A busca por conta chega quando a lista de bancos estiver disponível." Pedido ao
  back-office: uma rota com os bancos do cadastro de participantes e o `compeCode` (P-08).
- Q: O que mostram T32 e T33, se a configuração do Coletor responde 501 no BFF? → A: A tela chama a rota do BFF e
  mostra o estado que vier; hoje, "Esta tela ainda não está disponível." Quando a spec de configuração do BFF sair,
  a tela ganha o conteúdo.
- Q: Quais telas do menu o portal abre nesta spec? → A: T00, T01 (com a T02 depois da busca), T30, T31, T32 e T33.
  As demais telas que o BFF liberar aparecem no menu e abrem "Esta tela ainda não está disponível." As telas que só
  se abrem a partir de outra (T02, T03, T06 a T09) não entram no menu.
- Q: Que usuários de teste o seletor usa? → A: Os da execução local do back-office: (Revisto: o back-office passou a ter só os perfis Atendimento e Engenharia; o que era da Configuração é da Engenharia.) Atendimento `bruna.teste`
  e Engenharia `igor.teste`. Um código guardado no navegador que não existe mais cai no Atendimento.
- Q: Como o portal chega ao BFF no local? → A: Pelo mesmo endereço do portal: o servidor do portal repassa `/v1` ao
  BFF (no compose, `http://bff:8090`). O navegador nunca fala com outro endereço.

## Cenários de uso e testes *(obrigatório)*

### História 1 — Entrar, escolher o perfil e ver o menu (P1)
Quem abre o portal escolhe o perfil no topo; o menu escuro à esquerda mostra só o que `GET /v1/eu` liberou, abre e
fecha, e a "Situação da plataforma" fica acima de tudo.

**Cenários**: Atendimento vê só "Situação da plataforma" e "Atendimento"; Engenharia vê os seis menus (inclusive
"Configuração"); trocar o perfil troca o menu; o menu fecha e abre.

### História 2 — Ver a situação da plataforma (P1)
A T00 mostra a cor geral, os blocos, os bancos, o que dizer, "Copiar resumo para a engenharia" e, só para a
Engenharia, "Ver detalhe técnico". Atualiza a cada 30 segundos.

**Cenários**: blocos e bancos com ícone e palavra; MQD e PCM cinza; o botão copia o resumo; Atendimento sem
"Ver detalhe técnico"; erro do BFF vira o estado comum com "Tentar de novo".

### História 3 — Buscar o cliente e entender o caso (P1)
A T01 busca por CPF ou CNPJ, autorização ou protocolo; o botão só liga com o valor válido; o campo é limpo depois.
A T02 mostra o critério mascarado, a situação geral, as duas seções, o que dizer com "Copiar" e o que aconteceu,
com "Ver mais".

**Cenários**: CPF válido mostra o resultado; CPF inválido mantém o botão desligado e mostra "Confira o número
digitado"; 422 e 429 do BFF mostram o `title`; nada encontrado; aviso de informação faltando; "Nova busca".

### História 4 — Telas da coleta (P2)
T30 (saúde, atualiza a cada 30 s), T31 (fluxos com atenção, abas "Em quarentena" e "Bloqueados", só leitura), T32 e
T33 (o estado que o BFF devolver).

**Cenários**: a T30 mostra a tabela por transmissora e os alertas abertos; a T31 mostra "Nenhum fluxo em
quarentena." sem itens; a T32 mostra "Esta tela ainda não está disponível."

### Casos de borda
- BFF fora do ar: "Não conseguimos carregar esta tela agora. Tente de novo em alguns minutos." e "Tentar de novo".
- 403 do BFF: a frase do `title` ("Seu perfil não tem acesso a esta tela.").
- Perfil escolhido guardado no navegador; o documento digitado nunca.
- Menu fechado: só os ícones ficam visíveis, e o conteúdo usa a largura toda.

## Requisitos *(obrigatório)*
- **FR-001**: O portal DEVE chamar só o BFF, pelo próprio endereço (`/v1`).
- **FR-002**: O seletor DEVE mandar `X-Perfil-Teste` e `X-Usuario-Teste` em todo pedido.
- **FR-003**: O menu DEVE vir de `GET /v1/eu` e abrir e fechar; "Situação da plataforma" fica no topo para todos.
- **FR-004**: A T00 DEVE seguir `GET /v1/situacao`, atualizar a cada 30 s e copiar `resumoParaCopiar`.
- **FR-005**: A T01 DEVE conferir o critério antes de ligar o botão, mandar o valor só no corpo do `POST` e limpar o
  campo depois; o campo de documento não autocompleta.
- **FR-006**: A T02 DEVE mostrar o que `ResultadoDoCliente` traz, com ícone e palavra em toda cor, e os estados
  "nada encontrado" (sem seção, OD-10) e "parcial" (avisos).
- **FR-007**: T30 a T33 DEVEM mostrar o que o BFF devolve, ou o estado comum do erro.
- **FR-008**: Erros DEVEM mostrar o `title` do `problem+json`; sem resposta, o estado comum de módulo indisponível.
- **FR-009**: O compose do back-office DEVE subir o portal em `127.0.0.1:5173`.

## Critérios de sucesso
- **SC-001**: Os testes de componente passam, com 100% de linhas e ramos na lógica pura (`src/logica`).
- **SC-002**: Os testes de ponta a ponta passam contra o BFF no compose, nos dois perfis.
- **SC-003**: Nenhum documento em URL, armazenamento do navegador ou log do portal.

## Premissas
- O BFF está nas specs 001 a 003 (main do back-office em `32f1cb9`).
- Escalar para a Engenharia fica para a spec do BFF e do portal que tratar dela.
