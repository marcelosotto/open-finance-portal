# Plano de implementação: Cadastros do Simulador no portal

**Branch**: `006-cadastros-do-simulador` | **Data**: 2026-11-28 | **Spec**: [spec.md](spec.md)

## Contexto técnico
- React e TypeScript; nenhuma dependência nova. BFF: operações de item e de coleção (`simulador.instituicoes`,
  `simulador.massa-perfis`, `simulador.cenarios-regras`) e as listas `/v1/simulador/bancos`, `/perfis` e `/cenarios`.

## Estrutura
```text
src/logica/cadastros.ts            rótulos, resumos, efeito, alcance, período em UTC, nome da cópia
src/telas/SimuladorCadastros.tsx   T40, T41 e T42 no padrão de cadastro
src/telas/Simulador.tsx            fica com o motivo, a recusa e a auditoria (T53)
src/telas/SimuladorMassa.tsx       exporta o painel lateral e o aviso, reaproveitados
e2e/simulador.spec.ts              cria e apaga contra o Simulador de verdade
```
