import {
  FAMILIAS,
  alertaPrincipal,
  caminhoDosFluxos,
  contagens,
  diferencas,
  abreviar,
  converter,
  fluxo,
  mostrar,
  organisationIdValido,
  paraTexto,
  regra,
  rotulo,
  secoes,
  tipoDoCampo,
  transmissoras,
  type ItemDoColetor,
} from './coletor';

const item = (chave: string): ItemDoColetor => ({ chave, nome: chave, versao: null, valor: null });

describe('itens do Coletor (T32, T33)', () => {
  it('separa as seções das transmissoras', () => {
    const itens = [item('coletor.cota'), item('coletor.transmissoras.abc'), item('simulador.instituicoes.x')];
    expect(secoes(itens).map((i) => i.chave)).toEqual(['coletor.cota']);
    expect(transmissoras(itens).map((i) => i.chave)).toEqual(['coletor.transmissoras.abc']);
  });

  it('rótulo e regra de cada campo', () => {
    expect(rotulo('timeoutSegundos')).toBe('Timeout (s)');
    expect(regra('timeoutSegundos')).toBe('1 a 15 (F07)');
    expect(rotulo('campoNovo')).toBe('campoNovo');
    expect(regra('corpoNaoVazio')).toBe('');
    expect(regra('campoNovo')).toBe('');
  });

  it('mostra cada tipo de valor', () => {
    expect(mostrar(null)).toBe('—');
    expect(mostrar(undefined)).toBe('—');
    expect(mostrar(true)).toBe('Sim');
    expect(mostrar(false)).toBe('Não');
    expect(mostrar([])).toBe('—');
    expect(mostrar(['GET', 'POST'])).toBe('GET, POST');
    expect(mostrar([{ familia: 'contas', fluxo: 'transacoes', periodicidade: 'P1D' }])).toBe('contas · transacoes (P1D)');
    expect(mostrar({ a: 1 })).toBe('{"a":1}');
    expect(mostrar(20)).toBe('20');
    expect(fluxo({ familia: 'cartao', fluxo: 'faturas', periodicidade: 'P1M' })).toBe('cartao · faturas (P1M)');
  });

  it('escolhe o tipo do campo', () => {
    expect(tipoDoCampo('metodos', ['GET'])).toBe('metodos');
    expect(tipoDoCampo('ligados', [])).toBe('fluxos');
    expect(tipoDoCampo('tetoDaColetaPct', 20)).toBe('numero');
    expect(tipoDoCampo('corpoNaoVazio', true)).toBe('marcar');
    expect(tipoDoCampo('vermelho', [])).toBe('lista');
    expect(tipoDoCampo('periodicidadeDeRecursos', 'P1D')).toBe('texto');
  });

  it('converte o formulário de volta', () => {
    expect(converter('numero', '25')).toBe(25);
    expect(converter('numero', '0,9')).toBe(0.9);
    expect(converter('numero', 'vinte')).toBe('vinte');
    expect(converter('numero', ' ')).toBe(' ');
    expect(converter('lista', 'a, b,, ')).toEqual(['a', 'b']);
    expect(converter('texto', 'P1D')).toBe('P1D');
    expect(paraTexto(['a', 'b'])).toBe('a, b');
    expect(paraTexto(null)).toBe('');
    expect(paraTexto(undefined)).toBe('');
    expect(paraTexto(15)).toBe('15');
  });

  it('abrevia e confere o organisationId', () => {
    expect(abreviar('5a17c312-66de-4249-a161-e8939fa6b129')).toBe('5a17c312…b129');
    expect(abreviar('curto')).toBe('curto');
    expect(organisationIdValido('5a17c312-66de-4249-a161-e8939fa6b129')).toBe(true);
    expect(organisationIdValido('5a17c312')).toBe(false);
  });
});

describe('telas do Coletor (T30, T31, T32)', () => {
  it('caminho dos fluxos com filtros e página', () => {
    expect(FAMILIAS).toHaveLength(4);
    expect(caminhoDosFluxos('bloqueado', { transmissora: '', familia: '' })).toBe('/v1/coletor/fluxos?estado=bloqueado');
    expect(caminhoDosFluxos('em_quarentena', { transmissora: 'a b', familia: 'cartao' }, 'c=1')).toBe(
      '/v1/coletor/fluxos?estado=em_quarentena&transmissora=a%20b&familia=cartao&cursor=c%3D1',
    );
  });

  it('contagens', () => {
    expect(contagens({ ok: 10, erro: 2 })).toBe('ok 10 · erro 2');
    expect(contagens({})).toBe('nenhum');
    expect(contagens(undefined)).toBe('nenhum');
  });

  it('alerta principal', () => {
    expect(alertaPrincipal([])).toBeNull();
    expect(alertaPrincipal(undefined)).toBeNull();
    expect(alertaPrincipal([{ nivel: 'informativo', banco: null, detalhe: 'buffer cheio' }])).toBe('Coletor: buffer cheio');
    expect(
      alertaPrincipal([
        { nivel: 'informativo', banco: null, detalhe: 'x' },
        { nivel: 'amarelo', banco: 'Banco Gama', detalhe: 'lento' },
        { nivel: 'vermelho', banco: 'Banco Lento', detalhe: 'atraso de 2 h' },
      ]),
    ).toBe('Banco Lento: atraso de 2 h (e mais 2)');
  });

  it('diferenças entre o atual e o rascunho', () => {
    expect(diferencas({ a: 1, b: true, c: [] }, { a: 2, b: true, d: 'x' })).toEqual([
      { campo: 'a', antes: '1', depois: '2' },
      { campo: 'd', antes: '—', depois: 'x' },
    ]);
  });
});
