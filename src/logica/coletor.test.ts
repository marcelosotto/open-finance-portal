import {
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
