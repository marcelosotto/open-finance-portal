# Especificação: Desempenho das transmissoras (T27)

**Criada**: 2026-12-04 · **Situação**: Implementada · O trabalho segue na main do checkout.

**Origem**: T27 em [menus-dos-modulos.md](../../../open-finance-backoffice/docs/08-telas/menus-dos-modulos.md#t27) do back-office (spec 014 dele) e UI10 a UI14 do Validador PCM (spec 002 dele).

## Requisitos
- **FR-001**: A T27 mostra, no mês escolhido (padrão: o corrente, em UTC), uma linha por banco com chamadas, endpoints não conformes, em risco e conformes, a disponibilidade do mês e a de 90 dias, o pior P95 contra o SLA e os limites (429 · 423 · 529), com a etiqueta "pela medição da instituição" no topo.
- **FR-002**: O zoom desce banco › endpoints (um quadrado colorido por dia, como a faixa do painel oficial) › um endpoint (tabela dos dias, barras por hora do dia escolhido e erros do dia) › até 5 chamadas de exemplo (as mais lentas do dia ou as de um erro), com o `fapiInteractionId` para copiar.
- **FR-003**: O nível do zoom fica no endereço (`#T27?mes=&banco=&endpoint=&metodo=&versao=&dia=&erro=`), com a trilha "Desempenho › banco › endpoint › dia › chamadas"; o endpoint vazio é o "endpoint desconhecido".
- **FR-004**: Toda situação tem ícone e palavra (conforme, dentro da tolerância, em risco, não conforme, sem SLA), nunca só a cor (RNF10).
- **FR-005**: "Como ler esta tela" explica a disponibilidade, o P95, o SLA, a regra do mês e os limites.
