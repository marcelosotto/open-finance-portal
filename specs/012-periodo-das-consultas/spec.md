# Especificação: Período das consultas

**Branch**: `012-periodo-das-consultas` (o trabalho segue na main do checkout) · **Criada**: 2026-12-03 · **Situação**: Implementada

**Entrada**: pedido do usuário: as telas de consulta do MQD sempre mostravam o total do mês (ou desde o início, nos
erros), e uma massa de teste nova se misturava com o passado. Ele quer um corte como no CloudWatch e no Dynatrace:
"última hora, último dia e um range ali para a gente conseguir filtrar".

**Origem**: spec 013 do MQD (`5fe0229`), spec 011 do back-office (`06adf1e`), T11, T12, T13 e o zoom da T12.

## Clarifications

### Session 2026-12-03

- Q: Quais opções? → A: O padrão do CloudWatch e do Dynatrace (decisão do usuário): atalhos até agora (5, 15 e 30
  minutos, 1, 3, 6 e 24 horas, 7 e 30 dias), calendário no horário de Brasília (hoje, ontem, este mês, mês passado), um
  intervalo livre de data e hora, as setas ◀ ▶, a atualização automática (desligada, 10 s, 1 min, 5 min) e a resolução
  automática da série.
- Q: Com que período a tela abre? → A: Na última 1 hora (decisão do usuário), para a massa recente aparecer sozinha.
- Q: Onde o período fica? → A: No endereço: um atalho vai como `periodo=1h` e é recalculado a cada vez, o intervalo vai
  fixo com `de` e `ate`. O último escolhido fica na aba, para as outras telas do MQD abrirem nele. Os links antigos com
  `mes` abrem o mês inteiro.
- Q: E a prévia do IQD (T10)? → A: Continua mensal, porque o indicador oficial é medido por mês.

## Telas

### O seletor (T11, T12, zoom da T12 e T13)
◀, o período (atalhos, calendário e "Intervalo de data e hora…"), ▶ (só quando o período termina antes de agora), a
atualização automática e a janela consultada em Brasília ("De 03/12 às 12:05 a 03/12 às 13:05"). O intervalo abre "De" e
"Até" com "Aplicar" e "Cancelar"; um intervalo invertido ou de mais de 90 dias mostra o problema e não consulta. Com a
atualização ligada, os dados ficam na tela enquanto a janela anda.

### A série (T11 e o nível do endpoint)
Por minuto até 1 hora, por hora até 3 dias e por dia acima disso; dá para trocar entre as resoluções que cabem na janela
(por minuto até 6 horas, por hora até 31 dias).

### O erro (T13 e o nível do erro)
O detalhe conta só o período: respostas, primeira e última vez, instituições afetadas e exemplos. Sem ocorrência no
período, a tela diz isso e sugere um período maior.

## Critérios de sucesso
- **SC-001**: Uma massa de teste solta agora aparece sozinha nas telas do MQD, sem o passado.
- **SC-002**: Lógica pura com 100% de cobertura; portões verdes.
