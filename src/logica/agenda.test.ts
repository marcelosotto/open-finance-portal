import { SEM_FILTRO, TIPOS_DE_COLETA, caminhoDaAgenda, dadosAte, desfecho, doTipo, falhasSeguidas, frequencia, nomeDoFluxo, proximaColeta } from './agenda';

describe('Agenda da coleta (T34)', () => {
  it('nome em português de cada tipo de coleta', () => {
    expect(TIPOS_DE_COLETA).toHaveLength(5);
    expect(nomeDoFluxo('recursos', 'recursos')).toBe('Recursos do consentimento');
    expect(nomeDoFluxo('contas', 'transacoes')).toBe('Transações da conta');
    expect(nomeDoFluxo('cartao', 'transacoes')).toBe('Transações do cartão');
    expect(nomeDoFluxo('cartao', 'faturas')).toBe('Faturas do cartão');
    expect(nomeDoFluxo('emprestimo', 'pagamentos')).toBe('Pagamentos do empréstimo');
    expect(nomeDoFluxo('investimento', 'posicoes')).toBe('investimento · posicoes');
    expect(nomeDoFluxo('contas', undefined)).toBe('contas');
    expect(nomeDoFluxo(null, 'x')).toBe('—');
  });

  it('frequência em palavras', () => {
    expect(frequencia('P1D')).toBe('todo dia');
    expect(frequencia('P6D')).toBe('a cada 6 dias');
    expect(frequencia('P7D')).toBe('a cada 7 dias');
    expect(frequencia('P1M')).toBe('todo mês');
    expect(frequencia('P3M')).toBe('a cada 3 meses');
    expect(frequencia('PT6H')).toBe('PT6H');
    expect(frequencia(null)).toBe('—');
    expect(frequencia(undefined)).toBe('—');
  });

  it('desfecho em palavras e na cor', () => {
    expect(desfecho('sucesso')).toEqual({ texto: 'deu certo', cor: 'verde' });
    expect(desfecho('aguardando_retry')).toEqual({ texto: 'esperando o banco liberar', cor: 'amarelo' });
    expect(desfecho('timeout').texto).toBe('o banco não respondeu');
    expect(desfecho('nao_autorizado')).toEqual({ texto: 'não autorizado', cor: 'vermelho' });
    expect(desfecho('recurso_indisponivel_temporario').texto).toBe('recurso indisponível por enquanto');
    expect(desfecho('504')).toEqual({ texto: '504', cor: 'cinza' });
    expect(desfecho(null)).toEqual({ texto: '—', cor: 'cinza' });
  });

  it('falhas seguidas', () => {
    expect(falhasSeguidas(3)).toBe('3ª falha seguida');
    expect(falhasSeguidas(0)).toBeNull();
    expect(falhasSeguidas(undefined)).toBeNull();
  });

  it('próxima coleta com as notas', () => {
    const base = { estado: 'ativo', proximoVencimento: '2026-11-30T13:00:00.000Z', atrasoMinutos: 0, ultimoDesfecho: 'sucesso' };
    expect(proximaColeta(base)).toEqual({ quando: '30/11 às 10:00', notas: [] });
    expect(proximaColeta({ ...base, atrasoMinutos: 12, ultimoDesfecho: 'timeout' })).toEqual({
      quando: '30/11 às 10:00',
      notas: [
        { texto: 'atrasado 12 min', cor: 'vermelho' },
        { texto: 'nova tentativa', cor: 'amarelo' },
      ],
    });
    expect(proximaColeta({ ...base, proximoVencimento: null, atrasoMinutos: null, ultimoDesfecho: '' }).quando).toBe('—');
    expect(proximaColeta({ ...base, estado: 'em_quarentena' })).toEqual({ quando: '—', notas: [{ texto: 'parado até reativar', cor: 'vermelho' }] });
    expect(proximaColeta({ ...base, estado: 'bloqueado' }).notas[0]!.texto).toBe('parado até reativar');
    expect(proximaColeta({ ...base, estado: 'desligado' }).notas[0]!.texto).toBe('desligado');
  });

  it('dados até', () => {
    expect(dadosAte('2026-11-29')).toBe('29/11/2026');
    expect(dadosAte('2026-11-29T02:00:00.000Z')).toBe('28/11/2026');
    expect(dadosAte(null)).toBe('nunca coletado');
  });

  it('caminho sempre pela próxima coleta, com os filtros e o cursor', () => {
    expect(caminhoDaAgenda(SEM_FILTRO)).toBe('/v1/coletor/fluxos?ordem=proximaColeta');
    expect(caminhoDaAgenda({ transmissora: 'org 1', tipo: 'cartao:faturas', estado: 'ativo', atrasados: true, busca: ' urn:c:1 ', desfecho: '' }, 'c2')).toBe(
      '/v1/coletor/fluxos?ordem=proximaColeta&estado=ativo&transmissora=org%201&familia=cartao&atrasados=true&consentId=urn%3Ac%3A1&cursor=c2',
    );
    expect(caminhoDaAgenda({ ...SEM_FILTRO, busca: 'conta-9' })).toBe('/v1/coletor/fluxos?ordem=proximaColeta&resourceId=conta-9');
    expect(caminhoDaAgenda({ ...SEM_FILTRO, busca: '   ' }, null)).toBe('/v1/coletor/fluxos?ordem=proximaColeta');
  });

  it('com tipo escolhido, só o fluxo dele', () => {
    const itens = [
      { familia: 'cartao', fluxo: 'faturas' },
      { familia: 'cartao', fluxo: 'transacoes' },
      { familia: 'cartao' },
      { familia: 'contas', fluxo: 'transacoes' },
    ];
    expect(doTipo(itens, '')).toHaveLength(4);
    expect(doTipo(itens, 'cartao:faturas')).toEqual([{ familia: 'cartao', fluxo: 'faturas' }, { familia: 'cartao' }]);
  });
});
