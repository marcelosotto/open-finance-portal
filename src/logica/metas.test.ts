import { describe, expect, it } from 'vitest';
import {
  fapiValido,
  hojeUtc,
  lerMeta,
  linhasPorBanco,
  metaParaTexto,
  metasDoIndicador,
  nomeDoIndicador,
  ocorrenciasAbertas,
  resultadoDoMqd,
  resumoDasCores,
  valorDoIndicador,
  type IndicadorPcm,
} from './metas';

const ind = (organizacao: string | null, indicador: string, cor: IndicadorPcm['cor'], nome?: string): IndicadorPcm => ({
  dia: '2026-12-03',
  organizacao,
  organizacaoNome: nome,
  indicador,
  valor: 0.97,
  metaInterna: 0.98,
  metaOficial: 0.95,
  cor,
  situacao: 'fechado',
});

describe('metas e indicadores do PCM (T20 e T25)', () => {
  it('nomeia e formata os indicadores', () => {
    expect(nomeDoIndicador('sucesso')).toBe('Chamadas com sucesso');
    expect(nomeDoIndicador('x')).toBe('x');
    expect(valorDoIndicador('disponibilidade_diaria', 0.9972)).toBe('99,72%');
    expect(valorDoIndicador('limites_por_dia', 1200)).toBe('1.200');
    expect(valorDoIndicador('sucesso', null)).toBe('—');
    expect(valorDoIndicador('sucesso', undefined)).toBe('—');
    expect(metasDoIndicador({ indicador: 'disponibilidade_diaria', metaInterna: 0.98, metaOficial: 0.95 })).toBe('interna 98,00% · oficial 95,00%');
    expect(metasDoIndicador({ indicador: 'limites_por_dia', metaInterna: 50, metaOficial: null })).toBe('interna 50');
  });

  it('agrupa por banco, os piores primeiro', () => {
    const linhas = linhasPorBanco([
      ind('b', 'sucesso', 'verde', 'Banco Beta'),
      ind('a', 'sucesso', 'verde', 'Banco Alfa'),
      ind('c', 'sucesso', 'verde'),
      ind('c', 'limites_por_dia', 'vermelho'),
      ind(null, 'sucesso', 'amarelo'),
    ]);
    expect(linhas.map((l) => [l.nome, l.pior])).toEqual([
      ['c', 'vermelho'],
      ['sem organização', 'amarelo'],
      ['Banco Alfa', 'verde'],
      ['Banco Beta', 'verde'],
    ]);
    expect(Object.keys(linhas[0]!.por)).toEqual(['sucesso', 'limites_por_dia']);
    expect(resumoDasCores(linhas)).toBe('4 bancos: 1 no vermelho, 1 no amarelo e 2 no verde.');
    expect(resumoDasCores(linhasPorBanco([ind('a', 'sucesso', 'verde')]))).toBe('1 banco: 1 no verde.');
    expect(resumoDasCores([])).toBeNull();
  });

  it('lê a meta digitada e confere a RN61', () => {
    const diaria = { sentido: 'maior-melhor' as const, metaOficial: 0.95 };
    const sucesso = { sentido: 'maior-melhor' as const, metaOficial: null };
    const limites = { sentido: 'menor-melhor' as const, metaOficial: null };
    expect(metaParaTexto(diaria, 0.997)).toBe('99,7');
    expect(metaParaTexto(limites, 50)).toBe('50');
    expect(lerMeta(diaria, '98,5')).toEqual({ valor: 0.985 });
    expect(lerMeta(diaria, '90')).toEqual({ erro: 'A meta interna não pode ser mais frouxa que a oficial (95%).' });
    expect(lerMeta(diaria, '101')).toEqual({ erro: 'Digite um percentual de 0 a 100.' });
    expect(lerMeta(diaria, '')).toEqual({ erro: 'Digite um número maior ou igual a zero.' });
    expect(lerMeta(diaria, 'abc')).toEqual({ erro: 'Digite um número maior ou igual a zero.' });
    expect(lerMeta(diaria, '-1')).toEqual({ erro: 'Digite um número maior ou igual a zero.' });
    expect(lerMeta(sucesso, '10')).toEqual({ valor: 0.1 });
    expect(lerMeta(limites, '30')).toEqual({ valor: 30 });
    expect(lerMeta(limites, '2,5')).toEqual({ erro: 'Digite uma contagem inteira.' });
  });

  it('confere o fapiInteractionId, o dia e o resultado do MQD', () => {
    expect(fapiValido(' 6f1c2d3e-0000-4000-8000-000000000001 ')).toBe(true);
    expect(fapiValido('abc')).toBe(false);
    expect(hojeUtc(new Date('2026-12-04T23:30:00Z'))).toBe('2026-12-04');
    expect(hojeUtc().length).toBe(10);
    expect(resultadoDoMqd('valid')).toEqual({ texto: 'Resposta válida', cor: 'verde' });
    expect(resultadoDoMqd('invalid').cor).toBe('vermelho');
    expect(resultadoDoMqd('not_validated').texto).toBe('Não validada');
    expect(resultadoDoMqd(null).texto).toBe('Sem validação no MQD');
    expect(ocorrenciasAbertas(1, false)).toBe('1 ocorrência aberta');
    expect(ocorrenciasAbertas(0, false)).toBe('0 ocorrências abertas');
    expect(ocorrenciasAbertas(100, true)).toBe('mais de 100 ocorrências abertas');
  });
});
