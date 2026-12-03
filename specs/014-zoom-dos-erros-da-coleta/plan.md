# Plano de implementação: Zoom dos erros da coleta

**Branch**: `014-zoom-dos-erros-da-coleta` | **Data**: 2026-12-03 | **Spec**: [spec.md](spec.md)

## Estrutura
```text
src/logica/erros.ts          nível pelo endereço, caminhos do BFF, rótulo do erro, junção por erro, evolução, backoff e quarentena
src/logica/agenda.ts         filtro "Último desfecho", filtros da T34 no endereço, "lista em preparação"
src/telas/ErrosDaColeta.tsx  trilha e os níveis dos erros, do erro (evolução e fluxos) e da chamada
src/telas/Coleta.tsx         a T30 abre o zoom pelo cartão, pelo nome do banco e pela coluna "Na última hora"; a T34 com o filtro novo
src/App.tsx                  a T30 com os parâmetros do endereço; a T34 segue o endereço sem remontar
src/api/tipos.ts             ErrosDaColeta, EvolucaoDosErros, UltimaFalhaDoFluxo e os campos novos do fluxo
```

## Contrato
As rotas da spec 013 do back-office. O portal não chama o Coletor.
