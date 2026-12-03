# Plano de implementação: Zoom da instituição

**Branch**: `011-zoom-da-instituicao` | **Data**: 2026-12-03 | **Spec**: [spec.md](spec.md)

## Estrutura
```text
src/logica/zoom.ts             nível pelo endereço, período do mês, frase da nota, impacto, tipo e regra, situação, evidência
src/telas/ZoomDaInstituicao.tsx  níveis do banco, do endpoint e do erro, trilha e "Como ler"
src/telas/Mqd.tsx              T12 com "Investigar", ordem pela nota e o zoom
src/App.tsx                    a T12 com os parâmetros do endereço; o portal segue o hashchange
e2e/mqd.spec.ts                do banco até a resposta, contra o MQD de verdade
```
