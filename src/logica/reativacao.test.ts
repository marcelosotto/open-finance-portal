import { alternar, fraseDaReativacao } from './reativacao';

describe('reativação de fluxos (T31)', () => {
  it('diz o resultado em palavras', () => {
    expect(fraseDaReativacao('reativado')).toBe('Reativado');
    expect(fraseDaReativacao('nao_estava_parado')).toBe('Não estava parado');
    expect(fraseDaReativacao('consentimento_sem_validade')).toBe('Autorização sem validade');
    expect(fraseDaReativacao('sem_resposta')).toBe('A transmissora não respondeu; tente de novo depois');
    expect(fraseDaReativacao('nao_encontrado')).toBe('Não encontrado');
  });

  it('marca e desmarca', () => {
    expect(alternar([], 'f1')).toEqual(['f1']);
    expect(alternar(['f1', 'f2'], 'f1')).toEqual(['f2']);
  });
});
