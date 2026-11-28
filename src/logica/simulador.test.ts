import { PRODUTOS, acoesDoConsentimento, dividirIgual, estadosDoRecurso, situacaoDoLote, total } from './simulador';

describe('massa e consentimentos do Simulador (T43, T44)', () => {
  it('tem os 12 produtos oficiais', () => {
    expect(PRODUTOS).toHaveLength(12);
  });

  it('estados do recurso', () => {
    expect(estadosDoRecurso('AVAILABLE')).toEqual(['AVAILABLE', 'TEMPORARILY_UNAVAILABLE', 'UNAVAILABLE']);
    expect(estadosDoRecurso('PENDING_AUTHORISATION')[0]).toBe('PENDING_AUTHORISATION');
  });

  it('ações conforme o estado do consentimento', () => {
    expect(acoesDoConsentimento('AUTHORISED')).toEqual(['revogar']);
    expect(acoesDoConsentimento('AWAITING_AUTHORISATION')).toEqual(['aprovar', 'recusar']);
    expect(acoesDoConsentimento('REJECTED')).toEqual([]);
  });

  it('total e divisão igual', () => {
    expect(total({ a: 33.3, b: 66.7 })).toBe(100);
    expect(total({ a: Number.NaN, b: 10 })).toBe(10);
    expect(dividirIgual(['a', 'b', 'c'])).toEqual({ a: 34, b: 33, c: 33 });
    expect(dividirIgual([])).toEqual({});
  });

  it('situação do lote', () => {
    expect(situacaoDoLote('em_andamento')).toBe('Em andamento');
    expect(situacaoDoLote('concluido')).toBe('Concluído');
    expect(situacaoDoLote('parcial')).toBe('Parcial');
    expect(situacaoDoLote('outra')).toBe('outra');
  });
});
