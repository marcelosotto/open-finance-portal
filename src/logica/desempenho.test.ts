import { describe, expect, it } from 'vitest';
import {
  chaveDoErro,
  comVazios,
  diaEscolhido,
  disponibilidade,
  filtroDaEvidencia,
  grupoDoEndpoint,
  janelaDoDia,
  mesCorrente,
  mesesDoSeletor,
  nivelDoDesempenho,
  nomeDoEndpoint,
  nomeDoErro,
  nomeDoMes,
  parametrosDoDesempenho,
  situacaoNaTela,
  tempo,
  type DiaDoEndpoint,
} from './desempenho';

const dia = (d: string, chamadas: number) => ({ dia: d, chamadas }) as DiaDoEndpoint;

describe('desempenho (T27)', () => {
  it('lê e escreve o nível do zoom, com o endpoint desconhecido vazio', () => {
    const nivel = nivelDoDesempenho({ mes: '2026-12', banco: 'b', endpoint: '', metodo: 'GET', versao: 'v2', outro: 'x' });
    expect(nivel).toEqual({ mes: '2026-12', banco: 'b', endpoint: '', metodo: 'GET', versao: 'v2' });
    expect(parametrosDoDesempenho({ ...nivel, dia: '', erro: undefined })).toEqual({ mes: '2026-12', banco: 'b', endpoint: '', metodo: 'GET', versao: 'v2' });
    expect(grupoDoEndpoint(nivel)).toEqual({ transmissora: 'b', endpoint: '', metodo: 'GET', versao: 'v2' });
    expect(grupoDoEndpoint({})).toEqual({ transmissora: '', endpoint: '', metodo: '', versao: '' });
  });

  it('monta a consulta com vazios e sem ausentes', () => {
    expect(comVazios('/x', { a: '', b: undefined, c: '1' })).toBe('/x?a=&c=1');
    expect(comVazios('/x', { b: undefined })).toBe('/x');
  });

  it('traduz o erro do endereço em filtro e o erro da lista em chave', () => {
    expect(filtroDaEvidencia('lentas')).toEqual({ lentas: 'true' });
    expect(filtroDaEvidencia('status:503')).toEqual({ statusCode: '503' });
    expect(filtroDaEvidencia('codigo:A:B')).toEqual({ errorCode: 'A:B' });
    expect(filtroDaEvidencia('outcome:timeout')).toEqual({ outcome: 'timeout' });
    expect(chaveDoErro({ statusCode: 503, errorCode: 'X', outcome: 'response' })).toBe('codigo:X');
    expect(chaveDoErro({ statusCode: 503, errorCode: null, outcome: 'response' })).toBe('status:503');
    expect(chaveDoErro({ statusCode: null, errorCode: null, outcome: 'connection-failure' })).toBe('outcome:connection-failure');
  });

  it('dá cor e palavra a cada situação', () => {
    expect(situacaoNaTela('conforme')).toEqual({ cor: 'verde', palavra: 'Conforme' });
    expect(situacaoNaTela('dentro-da-tolerancia')).toEqual({ cor: 'amarelo', palavra: 'Dentro da tolerância' });
    expect(situacaoNaTela('em-risco')).toEqual({ cor: 'amarelo', palavra: 'Em risco' });
    expect(situacaoNaTela('nao-conforme')).toEqual({ cor: 'vermelho', palavra: 'Não conforme' });
    expect(situacaoNaTela('sem-sla')).toEqual({ cor: 'cinza', palavra: 'Sem SLA' });
    expect(situacaoNaTela(null)).toEqual({ cor: 'cinza', palavra: 'Sem chamada' });
  });

  it('formata disponibilidade, tempo, endpoint e erro', () => {
    expect(disponibilidade(0.99523)).toBe('99,52%');
    expect(disponibilidade(null)).toBe('—');
    expect(disponibilidade(undefined)).toBe('—');
    expect(tempo(1820)).toBe('1.820 ms');
    expect(tempo(null)).toBe('—');
    expect(tempo(undefined)).toBe('—');
    expect(nomeDoEndpoint({ endpoint: '/a', httpMethod: 'GET', versao: 'v2' })).toBe('GET /a (v2)');
    expect(nomeDoEndpoint({ endpoint: '', httpMethod: 'POST', versao: '' })).toBe('POST endpoint desconhecido');
    expect(nomeDoErro({ statusCode: 503, errorCode: 'SERVICE_UNAVAILABLE', outcome: 'response' })).toBe('503 SERVICE_UNAVAILABLE');
    expect(nomeDoErro({ statusCode: 404, errorCode: null, outcome: 'response' })).toBe('404');
    expect(nomeDoErro({ statusCode: null, errorCode: null, outcome: 'connection-failure' })).toBe('falha de conexão');
    expect(nomeDoErro({ statusCode: null, errorCode: null, outcome: 'timeout' })).toBe('timeout');
  });

  it('escolhe o dia, a janela e os meses', () => {
    expect(diaEscolhido([dia('2026-12-01', 3), dia('2026-12-02', 0)])).toBe('2026-12-01');
    expect(diaEscolhido([dia('2026-12-01', 3)], '2026-12-09')).toBe('2026-12-09');
    expect(diaEscolhido([])).toBeUndefined();
    expect(janelaDoDia('2026-12-31')).toEqual({ de: '2026-12-31T00:00:00.000Z', ate: '2027-01-01T00:00:00.000Z' });
    expect(mesCorrente(new Date('2026-12-04T23:00:00Z'))).toBe('2026-12');
    expect(mesCorrente().length).toBe(7);
    expect(nomeDoMes('2026-12')).toBe('dezembro de 2026');
    expect(nomeDoMes('2026-13')).toBe('13 de 2026');
    const meses = mesesDoSeletor(new Date('2026-02-10T00:00:00Z'));
    expect(meses).toHaveLength(12);
    expect(meses.slice(0, 3)).toEqual(['2026-02', '2026-01', '2025-12']);
    expect(mesesDoSeletor()).toHaveLength(12);
  });
});
