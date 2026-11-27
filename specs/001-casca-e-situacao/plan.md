# Plano de implementação: Casca do portal e situação da plataforma

**Branch**: `001-casca-e-situacao` | **Data**: 2026-11-27 | **Spec**: [spec.md](spec.md)

## Contexto técnico
- **Linguagem**: TypeScript 5 estrito, React 18, Vite 5 (build e servidor de desenvolvimento com repasse de `/v1`).
- **Testes**: Vitest 2 com jsdom e Testing Library (componente; cobertura V8 da lógica pura) e Playwright (ponta a
  ponta) contra o BFF no compose do back-office.
- **Servir**: imagem com o build estático num nginx que repassa `/v1` ao BFF; no compose, `127.0.0.1:5173`.
- **Navegação**: estado próprio (sem roteador): a tela aberta é um código (T00, T01...), guardado no endereço como
  `#T30`, para o link funcionar ao recarregar. Uma dependência a menos.
- **Sem**: biblioteca de componentes, de estado ou de requisição; o `fetch` do navegador basta.

## Constitution Check
| Princípio | Como o plano atende | Situação |
|---|---|---|
| I, II | Tipos copiados do contrato do BFF; só `/v1` no mesmo endereço | Ok |
| III | Menu de `GET /v1/eu`; perfil de teste no topo | Ok |
| IV | Frases e `title` do BFF; ícone e palavra no semáforo | Ok |
| V | Documento só no corpo, campo limpo, sem autocompletar, nada no `localStorage` além do perfil | Ok |
| VI | Estado por tela; erro de uma tela não derruba a casca | Ok |
| VII | Componentes próprios, CSS próprio com a paleta do protótipo do back-office | Ok |
| IX | Testes de componente por tela e ponta a ponta nos três perfis | Ok |
| XI | Sem roteador nem biblioteca de componentes | Ok |

## Estrutura
```text
src/api/            bff.ts (pedidos com o perfil e problem+json), tipos.ts (do contrato)
src/logica/         perfis, cores (ícone e palavra), menus, criterios (CPF, CNPJ, consentimento, protocolo), datas
src/componentes/    Casca (menu lateral, barra do topo), Semaforo, Estado (carregando, problema), Copiar
src/telas/          Situacao (T00), Busca (T01), Resultado (T02), SaudeDoColetor (T30), Fluxos (T31),
                    TelaDoBff (T32, T33), NaoDisponivel
e2e/                testes Playwright contra o compose
Dockerfile, nginx.conf, tools/portoes-no-docker.sh
```

## Decisões (research)
- **R1**: o portal repete a conferência do critério só para ligar o botão cedo; quem decide é o BFF (PR04).
- **R2**: o ponta a ponta roda numa imagem do Playwright ligada à rede do compose, sem browser na máquina.
- **R3**: atualização a cada 30 s com `setInterval`, parada quando a tela fecha.
