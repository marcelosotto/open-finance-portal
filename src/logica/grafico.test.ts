import { describe, expect, it } from 'vitest';
import { caminhoDaLinha, caminhoDoGrafico, horaMaisPerto, horasDoGrafico, topoDoEixo, xDaHora } from './grafico';

describe('gráfico da coleta', () => {
  it('separa as sem sucesso que não contam falha das com erro', () => {
    expect(horasDoGrafico([{ hora: 'h', coletas: 5875, comFalha: 161, ocorrencias: 267 }])).toEqual([{ hora: 'h', coletas: 5875, comErro: 161, semContarFalha: 106 }]);
  });

  it('nunca tem valor negativo, mesmo se as ocorrências vierem menores', () => {
    expect(horasDoGrafico([{ hora: 'h', coletas: 1, comFalha: 3, ocorrencias: 2 }])[0]!.semContarFalha).toBe(0);
  });

  it('pede a evolução sem filtro de erro, com ou sem o banco', () => {
    expect(caminhoDoGrafico(undefined, 24)).toBe('/v1/coletor/erros/evolucao?horas=24');
    expect(caminhoDoGrafico('org-1', 48)).toBe('/v1/coletor/erros/evolucao?transmissora=org-1&horas=48');
  });

  it('arredonda o topo do eixo para um número redondo', () => {
    expect(topoDoEixo(0)).toBe(1);
    expect(topoDoEixo(7)).toBe(10);
    expect(topoDoEixo(161)).toBe(200);
    expect(topoDoEixo(5875)).toBe(10000);
    expect(topoDoEixo(2100)).toBe(2500);
    expect(topoDoEixo(500)).toBe(500);
  });

  it('desenha a linha da esquerda para a direita, com o zero na base', () => {
    expect(caminhoDaLinha([0, 50, 100], 200, 100, 100)).toBe('M0,100 L100,50 L200,0');
    expect(caminhoDaLinha([300], 200, 100, 100)).toBe('M100,0');
  });

  it('acha a hora mais perto do ponteiro, sem sair das bordas', () => {
    expect(xDaHora(23, 24, 690)).toBe(690);
    expect(horaMaisPerto(0, 24, 690)).toBe(0);
    expect(horaMaisPerto(345, 24, 690)).toBe(12);
    expect(horaMaisPerto(-20, 24, 690)).toBe(0);
    expect(horaMaisPerto(900, 24, 690)).toBe(23);
    expect(horaMaisPerto(10, 1, 690)).toBe(0);
  });
});
