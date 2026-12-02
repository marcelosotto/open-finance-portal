import { FLUXO_FORA_DA_BUSCA, SEM_DADO_BRUTO, caminhoDosRegistros, desfechoDoFluxo, jsonFormatado, mostrando, problemaDoPayload } from './recursos';

describe('detalhe do recurso na busca do cliente (T02)', () => {
  it('monta o caminho do payload com os valores codificados', () => {
    expect(caminhoDosRegistros('b 1', 'org:cartao:r1:faturas')).toBe('/v1/atendimento/buscas/b%201/registros?fluxoId=org%3Acartao%3Ar1%3Afaturas');
  });

  it('diz como foi a última coleta do fluxo', () => {
    expect(desfechoDoFluxo(true)).toEqual({ cor: 'verde', palavra: 'Deu certo' });
    expect(desfechoDoFluxo(false)).toEqual({ cor: 'vermelho', palavra: 'Falhou' });
    expect(desfechoDoFluxo(null)).toEqual({ cor: 'cinza', palavra: 'Ainda não coletou' });
  });

  it('troca a frase do 503 e do 404 e deixa os outros erros como vieram', () => {
    const base = { type: 'urn:x', title: 'Frase do BFF', status: 0 };
    expect(problemaDoPayload({ ...base, status: 503 }).title).toBe(SEM_DADO_BRUTO);
    expect(problemaDoPayload({ ...base, status: 404 }).title).toBe(FLUXO_FORA_DA_BUSCA);
    expect(problemaDoPayload({ ...base, status: 500 })).toEqual({ ...base, status: 500 });
  });

  it('formata o JSON indentado, mesmo sem valor', () => {
    expect(jsonFormatado({ a: 1 })).toBe('{\n  "a": 1\n}');
    expect(jsonFormatado(undefined)).toBe('null');
  });

  it('conta os registros mostrados, no singular e no plural', () => {
    expect(mostrando(1, 1)).toBe('Mostrando 1 de 1 registro');
    expect(mostrando(50, 120)).toBe('Mostrando 50 de 120 registros');
  });
});
