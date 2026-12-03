import { describe, expect, it } from 'vitest';
import {
  CALENDARIO,
  PERIODO_PADRAO,
  RELATIVOS,
  conferirIntervalo,
  deslocar,
  doCampo,
  fraseDoPeriodo,
  janela,
  lerPeriodo,
  mesmoPonto,
  paraCampo,
  parametrosDoPeriodo,
  podeAvancar,
  resolucao,
  resolucoesPossiveis,
  rotuloDoPeriodo,
  rotuloDoPonto,
  type Periodo,
} from './periodo';

// 03/12/2026 às 13:05 em Brasília.
const AGORA = '2026-12-03T16:05:00.000Z';
const atalho = (codigo: string) => ({ tipo: 'atalho', codigo }) as Periodo;

describe('período das telas do MQD', () => {
  it('abre na última 1 hora e tem os atalhos do CloudWatch e do Dynatrace', () => {
    expect(PERIODO_PADRAO).toEqual({ tipo: 'atalho', codigo: '1h' });
    expect(RELATIVOS.map((r) => r.codigo)).toEqual(['5m', '15m', '30m', '1h', '3h', '6h', '24h', '7d', '30d']);
    expect(CALENDARIO.map((r) => r.codigo)).toEqual(['hoje', 'ontem', 'este-mes', 'mes-passado']);
  });

  it('lê o período do endereço e escreve de volta', () => {
    expect(lerPeriodo({ periodo: '15m' })).toEqual(atalho('15m'));
    expect(lerPeriodo({ periodo: 'semana' })).toBeNull();
    expect(lerPeriodo({ de: '2026-12-03T15:00:00.000Z', ate: '2026-12-03T16:00:00.000Z' })).toEqual({ tipo: 'intervalo', de: '2026-12-03T15:00:00.000Z', ate: '2026-12-03T16:00:00.000Z' });
    expect(lerPeriodo({ de: '2026-12-03T16:00:00.000Z', ate: '2026-12-03T15:00:00.000Z' })).toBeNull();
    expect(lerPeriodo({ mes: '2026-11' })).toEqual({ tipo: 'intervalo', de: '2026-11-01T03:00:00.000Z', ate: '2026-12-01T03:00:00.000Z' });
    expect(lerPeriodo({ mes: '2026-00' })).toBeNull();
    expect(lerPeriodo({ mes: '2026-13' })).toBeNull();
    expect(lerPeriodo({})).toBeNull();
    expect(parametrosDoPeriodo(atalho('1h'))).toEqual({ periodo: '1h' });
    expect(parametrosDoPeriodo({ tipo: 'intervalo', de: 'a', ate: 'b' })).toEqual({ de: 'a', ate: 'b' });
  });

  it('confere o intervalo livre', () => {
    expect(conferirIntervalo(undefined, '2026-12-03T16:00:00.000Z')).toBe('Informe o início e o fim do período.');
    expect(conferirIntervalo('2026-12-03T16:00:00.000Z', '')).toBe('Informe o início e o fim do período.');
    expect(conferirIntervalo('ontem', '2026-12-03T16:00:00.000Z')).toBe('Informe o início e o fim do período.');
    expect(conferirIntervalo('2026-13-40T00:00:00.000Z', '2026-12-03T16:00:00.000Z')).toBe('Informe o início e o fim do período.');
    expect(conferirIntervalo('2026-12-03T16:00:00.000Z', '2026-12-03T16:00:00.000Z')).toBe('O fim do período precisa ser depois do início.');
    expect(conferirIntervalo('2026-01-01T00:00:00.000Z', '2026-12-03T16:00:00.000Z')).toBe('Escolha um período de até 90 dias.');
    expect(conferirIntervalo('2026-12-01T00:00:00.000Z', '2026-12-03T16:00:00.000Z')).toBeNull();
  });

  it('resolve os atalhos até agora e o calendário no horário de Brasília', () => {
    expect(janela(atalho('15m'), AGORA)).toEqual({ de: '2026-12-03T15:50:00.000Z', ate: AGORA });
    expect(janela(atalho('30d'), AGORA).de).toBe('2026-11-03T16:05:00.000Z');
    expect(janela(atalho('hoje'), AGORA)).toEqual({ de: '2026-12-03T03:00:00.000Z', ate: AGORA });
    expect(janela(atalho('ontem'), AGORA)).toEqual({ de: '2026-12-02T03:00:00.000Z', ate: '2026-12-03T03:00:00.000Z' });
    expect(janela(atalho('este-mes'), AGORA)).toEqual({ de: '2026-12-01T03:00:00.000Z', ate: AGORA });
    expect(janela(atalho('mes-passado'), AGORA)).toEqual({ de: '2026-11-01T03:00:00.000Z', ate: '2026-12-01T03:00:00.000Z' });
    // 01/12 às 01:00 em Brasília ainda é 01/12, mesmo sendo 04:00 em UTC; e 30/11 às 23:00 é novembro.
    expect(janela(atalho('hoje'), '2026-12-01T02:00:00.000Z').de).toBe('2026-11-30T03:00:00.000Z');
    expect(janela({ tipo: 'intervalo', de: 'a', ate: 'b' }, AGORA)).toEqual({ de: 'a', ate: 'b' });
  });

  it('anda para trás e para a frente sem passar de agora', () => {
    const anterior = deslocar(atalho('1h'), -1, AGORA);
    expect(anterior).toEqual({ tipo: 'intervalo', de: '2026-12-03T14:05:00.000Z', ate: '2026-12-03T15:05:00.000Z' });
    expect(podeAvancar(anterior, AGORA)).toBe(true);
    expect(podeAvancar(atalho('1h'), AGORA)).toBe(false);
    expect(deslocar(anterior, 1, AGORA)).toEqual({ tipo: 'intervalo', de: '2026-12-03T15:05:00.000Z', ate: AGORA });
    expect(deslocar({ tipo: 'intervalo', de: '2026-12-03T15:00:00.000Z', ate: '2026-12-03T15:50:00.000Z' }, 1, AGORA)).toEqual({ tipo: 'intervalo', de: '2026-12-03T15:15:00.000Z', ate: AGORA });
    expect(deslocar(atalho('mes-passado'), -1, AGORA)).toEqual({ tipo: 'intervalo', de: '2026-10-01T03:00:00.000Z', ate: '2026-11-01T03:00:00.000Z' });
    expect(deslocar(atalho('este-mes'), -1, AGORA)).toEqual({ tipo: 'intervalo', de: '2026-11-01T03:00:00.000Z', ate: '2026-12-01T03:00:00.000Z' });
  });

  it('escolhe a resolução da série pela janela', () => {
    expect(resolucao('2026-12-03T15:05:00.000Z', AGORA)).toBe('minuto');
    expect(resolucao('2026-12-01T16:05:00.000Z', AGORA)).toBe('hora');
    expect(resolucao('2026-11-03T16:05:00.000Z', AGORA)).toBe('dia');
    expect(resolucoesPossiveis('2026-12-03T15:05:00.000Z', AGORA)).toEqual(['minuto', 'hora', 'dia']);
    expect(resolucoesPossiveis('2026-12-01T16:05:00.000Z', AGORA)).toEqual(['hora', 'dia']);
    expect(resolucoesPossiveis('2026-09-05T16:05:00.000Z', AGORA)).toEqual(['dia']);
  });

  it('dá os rótulos dos pontos e marca o ponto de um instante', () => {
    expect(rotuloDoPonto('2026-12-03T00:00:00.000Z', 'dia')).toBe('2026-12-03');
    expect(rotuloDoPonto('2026-12-03T15:07:00.000Z', 'minuto')).toBe('03/12 às 12:07');
    expect(mesmoPonto('2026-12-03T15:07:31.000Z', '2026-12-03T15:07:00.000Z', 'minuto')).toBe(true);
    expect(mesmoPonto('2026-12-03T15:08:01.000Z', '2026-12-03T15:07:00.000Z', 'minuto')).toBe(false);
    expect(mesmoPonto('2026-12-03T15:59:00.000Z', '2026-12-03T15:00:00.000Z', 'hora')).toBe(true);
    expect(mesmoPonto('2026-12-03T23:59:00.000Z', '2026-12-03T00:00:00.000Z', 'dia')).toBe(true);
  });

  it('nomeia o período no seletor e no meio da frase', () => {
    expect(rotuloDoPeriodo(atalho('1h'))).toBe('Última 1 hora');
    expect(fraseDoPeriodo(atalho('15m'))).toBe('nos últimos 15 minutos');
    expect(fraseDoPeriodo(atalho('este-mes'))).toBe('neste mês');
    const intervalo: Periodo = { tipo: 'intervalo', de: '2026-12-03T15:00:00.000Z', ate: '2026-12-03T16:00:00.000Z' };
    expect(rotuloDoPeriodo(intervalo)).toBe('03/12 às 12:00 a 03/12 às 13:00');
    expect(fraseDoPeriodo(intervalo)).toBe('de 03/12 às 12:00 a 03/12 às 13:00');
  });

  it('converte o campo de data e hora no horário de Brasília', () => {
    expect(paraCampo(AGORA)).toBe('2026-12-03T13:05');
    expect(doCampo('2026-12-03T13:05')).toBe(AGORA);
    expect(doCampo('')).toBeNull();
    expect(doCampo('2026-13-40T99:99')).toBeNull();
  });
});
