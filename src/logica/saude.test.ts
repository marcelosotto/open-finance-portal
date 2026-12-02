import type { ResumoDosFluxos, TransmissoraNaSaude } from '../api/tipos';
import { haQuanto, milhar } from './datas';
import { cartaoDaReleitura, cartoes, fraseDoTopo, linhasPorTransmissora, okEErro, pior, situacao, type LinhaDaTransmissora } from './saude';

const contagem = { total: 0, ativos: 0, desligados: 0, emQuarentena: 0, bloqueados: 0, vencidos: 0 };

const resumo = (itens: ResumoDosFluxos['itens'], totais = { ...contagem, total: 1240, ativos: 1240, vencidos: 42 }): ResumoDosFluxos => ({
  atualizadoEm: '2026-11-30T13:00:00.000Z',
  totais,
  itens,
});

const linha = (extra: Partial<LinhaDaTransmissora>): LinhaDaTransmissora => ({
  organisationId: 'o',
  nome: 'Banco',
  cor: 'verde',
  ativos: 10,
  emDia: 10,
  ultimaColetaEm: null,
  vencidos: 0,
  atrasoMinutos: 0,
  ultimaHora: null,
  taxaDeErro: null,
  situacao: 'em_dia',
  ...extra,
});

describe('formatos da T30', () => {
  it('tempo relativo', () => {
    const agora = '2026-11-30T13:00:00.000Z';
    expect(haQuanto('2026-11-30T12:59:30.000Z', agora)).toBe('há menos de 1 min');
    expect(haQuanto('2026-11-30T13:05:00.000Z', agora)).toBe('há menos de 1 min');
    expect(haQuanto('2026-11-30T12:48:00.000Z', agora)).toBe('há 12 min');
    expect(haQuanto('2026-11-30T10:30:00.000Z', agora)).toBe('há 2 h');
    expect(haQuanto('2026-11-29T12:00:00.000Z', agora)).toBe('há 1 dia');
    expect(haQuanto('2026-11-27T12:00:00.000Z', agora)).toBe('há 3 dias');
  });

  it('milhar', () => {
    expect(milhar(1240)).toBe('1.240');
    expect(milhar(1234567)).toBe('1.234.567');
    expect(milhar(42)).toBe('42');
  });
});

describe('saúde por transmissora (T30)', () => {
  it('coletas da última hora em ok e erro', () => {
    expect(okEErro(311, 0.0032)).toEqual({ ok: 310, erro: 1 });
    expect(okEErro(10, undefined)).toEqual({ ok: 10, erro: 0 });
    expect(okEErro(undefined, 0.1)).toBeNull();
    expect(okEErro(null, 0.1)).toBeNull();
  });

  it('situação: parado, atenção ou em dia', () => {
    expect(situacao({ ativos: 5, emDia: 0, vencidos: 5 })).toBe('parado');
    expect(situacao({ ativos: 0, emDia: 0, vencidos: 0, cor: 'verde' })).toBe('em_dia');
    expect(situacao({ ativos: 5, emDia: 3, vencidos: 2 })).toBe('atencao');
    expect(situacao({ ativos: null, emDia: null, vencidos: 0, cor: 'amarelo' })).toBe('atencao');
    expect(situacao({ cor: 'vermelho' })).toBe('atencao');
    expect(situacao({})).toBe('em_dia');
  });

  it('junta a saúde e o resumo pelo organisationId', () => {
    const saude: TransmissoraNaSaude[] = [
      { nome: 'Banco Alfa', organisationId: 'a', cor: 'amarelo', vencidos: 1, atrasoMinutos: 3, coletasUltimaHora: 311, taxaDeErro: 0.0032 },
      { nome: 'Banco Sem Id', vencidos: 2 },
      { nome: 'Banco Parado', organisationId: 'b', cor: 'vermelho', atrasoMinutos: 90 },
    ];
    const linhas = linhasPorTransmissora(
      saude,
      resumo([
        { ...contagem, organisationId: 'a', nome: 'Banco Alfa', ativos: 100, vencidos: 8, atrasoMinutos: 5, ultimaColetaEm: '2026-11-30T12:59:00.000Z' },
        { ...contagem, organisationId: 'b', nome: 'Parado', ativos: 4, vencidos: 4, atrasoMinutos: null },
        { ...contagem, organisationId: 'c', nome: 'Só no resumo', ativos: 2, vencidos: 0 },
      ]),
    );
    expect(linhas.map((l) => [l.nome, l.ativos, l.emDia, l.vencidos, l.atrasoMinutos, l.situacao])).toEqual([
      ['Banco Alfa', 100, 92, 8, 5, 'atencao'],
      ['Banco Sem Id', null, null, 2, 0, 'atencao'],
      ['Banco Parado', 4, 0, 4, 90, 'parado'],
      ['Só no resumo', 2, 2, 0, 0, 'em_dia'],
    ]);
    expect(linhas[0]!.ultimaHora).toEqual({ ok: 310, erro: 1 });
    expect(linhas[0]!.ultimaColetaEm).toBe('2026-11-30T12:59:00.000Z');
    expect(linhas[1]!.organisationId).toBeNull();
    expect(linhas[2]!.ultimaColetaEm).toBeNull();
    expect(linhas[3]).toMatchObject({ organisationId: 'c', cor: null, ultimaHora: null, taxaDeErro: null });
  });

  it('sem o resumo, só com a saúde', () => {
    const linhas = linhasPorTransmissora([{ nome: 'A', organisationId: 'a', vencidos: 3, atrasoMinutos: 7, coletasUltimaHora: 10, taxaDeErro: 0.1 }, { nome: 'B' }], null);
    expect(linhas.map((l) => [l.ativos, l.emDia, l.vencidos, l.atrasoMinutos, l.situacao])).toEqual([
      [null, null, 3, 7, 'atencao'],
      [null, null, 0, 0, 'em_dia'],
    ]);
    expect(cartoes(linhas, null)).toEqual({ ativos: null, emDia: null, atrasados: 3, coletas: 10, ok: 9, erro: 1 });
  });

  it('cartões com o resumo', () => {
    const linhas = [linha({ ultimaHora: { ok: 310, erro: 1 } }), linha({})];
    expect(cartoes(linhas, resumo([]))).toEqual({ ativos: 1240, emDia: 1198, atrasados: 42, coletas: 311, ok: 310, erro: 1 });
  });

  it('a pior cor', () => {
    expect(pior('verde', 'amarelo')).toBe('amarelo');
    expect(pior('vermelho', 'cinza')).toBe('vermelho');
    expect(pior('verde', 'cinza')).toBe('cinza');
  });
});

describe('frase do topo da T30', () => {
  const numeros = { ativos: 1240, emDia: 1198, atrasados: 42, coletas: 0, ok: 0, erro: 0 };

  it('com atraso, o mais atrasado e a taxa de erro', () => {
    const linhas = [
      linha({ nome: 'Banco Beta', vencidos: 2, atrasoMinutos: 4, cor: 'amarelo', taxaDeErro: 0.02, situacao: 'atencao' }),
      linha({ nome: 'Banco Alfa', vencidos: 40, atrasoMinutos: 12, cor: 'amarelo', taxaDeErro: 0.079, situacao: 'atencao' }),
      linha({ nome: 'Banco Delta', vencidos: 0, atrasoMinutos: 30 }),
    ];
    expect(fraseDoTopo({ semaforo: 'amarelo', motivo: 'Atraso alto' }, linhas, numeros)).toEqual({
      cor: 'amarelo',
      texto: '1.240 fluxos ativos: 1.198 em dia, 42 atrasados. O mais atrasado está há 12 min, no Banco Alfa. Taxa de erro de 7,9% no Banco Alfa.',
    });
  });

  it('transmissora parada fica vermelha', () => {
    const linhas = [linha({ nome: 'Banco Alfa', ativos: 4, emDia: 0, vencidos: 4, atrasoMinutos: 90, situacao: 'parado' }), linha({ nome: 'Banco Gama', ativos: 2, emDia: 0, vencidos: 2, situacao: 'parado' })];
    const frase = fraseDoTopo({ semaforo: 'verde' }, linhas, { ...numeros, ativos: 6, emDia: 0, atrasados: 6 });
    expect(frase.cor).toBe('vermelho');
    expect(frase.texto).toBe('6 fluxos ativos: 0 em dia, 6 atrasados. O mais atrasado está há 1 h 30 min, no Banco Alfa. Parado: Banco Alfa, Banco Gama.');
  });

  it('tudo em dia', () => {
    expect(fraseDoTopo({ semaforo: 'verde', motivo: 'Tudo certo' }, [linha({})], { ...numeros, emDia: 1240, atrasados: 0 })).toEqual({ cor: 'verde', texto: '1.240 fluxos ativos, todos em dia.' });
  });

  it('sem o resumo e com o motivo da saúde', () => {
    const sem = { ...numeros, ativos: null, emDia: null };
    expect(fraseDoTopo({ semaforo: 'vermelho', motivo: 'Instância parada' }, [], { ...sem, atrasados: 0 })).toEqual({ cor: 'vermelho', texto: 'Nenhum fluxo atrasado. Instância parada.' });
    expect(fraseDoTopo({ semaforo: 'amarelo', motivo: 'Fila cheia.' }, [], { ...sem, atrasados: 1 }).texto).toBe('1 fluxo atrasado. Fila cheia.');
    expect(fraseDoTopo({ semaforo: 'cinza' }, [], { ...sem, atrasados: 1500 })).toEqual({ cor: 'cinza', texto: '1.500 fluxos atrasados.' });
  });
});

describe('cartão da lista de consentimentos', () => {
  const agora = '2026-11-30T13:00:00.000Z';
  const ultima = { tipo: 'mudancas' as const, inicio: '2026-11-30T12:58:00.000Z', fim: '2026-11-30T12:58:05.000Z', resultado: 'ok' as const, lidos: 30, gravados: 3 };

  it('deu certo, falhou ou sem releitura', () => {
    expect(cartaoDaReleitura({ ultima, ultimaComSucessoEm: ultima.inicio }, agora)).toEqual({ cor: 'verde', principal: 'relida há 2 min', detalhe: '3 novos' });
    expect(cartaoDaReleitura({ ultima: { ...ultima, tipo: 'inteira', gravados: 1 }, ultimaComSucessoEm: null }, agora).detalhe).toBe('1 novo · lista inteira');
    expect(cartaoDaReleitura({ ultima: { ...ultima, resultado: 'falha' }, ultimaComSucessoEm: '2026-11-30T12:00:00.000Z' }, agora)).toEqual({
      cor: 'vermelho',
      principal: 'falhou há 2 min',
      detalhe: 'A última que deu certo foi há 1 h.',
    });
    expect(cartaoDaReleitura({ ultima: { ...ultima, resultado: 'falha' }, ultimaComSucessoEm: null }, agora).detalhe).toBe('Nenhuma deu certo ainda.');
    expect(cartaoDaReleitura({ ultima: null, ultimaComSucessoEm: null }, agora)).toEqual({ cor: 'cinza', principal: 'ainda não relida', detalhe: 'O Coletor ainda não releu a lista.' });
    expect(cartaoDaReleitura(null, agora).principal).toBe('—');
    expect(cartaoDaReleitura(undefined, agora).principal).toBe('—');
  });
});
