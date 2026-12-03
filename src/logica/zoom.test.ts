import { describe, expect, it } from 'vitest';
import {
  daFamilia,
  diferencaDasRegras,
  evidenciaEmTexto,
  explicacaoDoTipo,
  fraseDaNota,
  impacto,
  nivelDoZoom,
  parametrosDoZoom,
  referenciaDaRegra,
  situacaoDoErro,
  valorNoCaminho,
} from './zoom';

describe('zoom da instituição', () => {
  it('lê e escreve o nível do endereço, com o período sempre', () => {
    const umaHora = { tipo: 'atalho', codigo: '1h' } as const;
    expect(nivelDoZoom({ periodo: '15m', banco: 'org', endpoint: '', erro: 'k' }, umaHora)).toEqual({ periodo: { tipo: 'atalho', codigo: '15m' }, familia: undefined, banco: 'org', endpoint: undefined, erro: 'k' });
    expect(nivelDoZoom({ familia: 'accounts' }, umaHora).familia).toBe('accounts');
    expect(parametrosDoZoom({ periodo: umaHora, familia: 'accounts' })).toEqual({ periodo: '1h', familia: 'accounts' });
    expect(nivelDoZoom({ mes: 'novembro' }, umaHora).periodo).toEqual(umaHora);
    expect(nivelDoZoom({}, umaHora)).toEqual({ periodo: umaHora, familia: undefined, banco: undefined, endpoint: undefined, erro: undefined });
    expect(parametrosDoZoom({ periodo: umaHora, banco: 'org', erro: 'k' })).toEqual({ periodo: '1h', banco: 'org', erro: 'k' });
    expect(parametrosDoZoom({ periodo: { tipo: 'intervalo', de: 'a', ate: 'b' } })).toEqual({ de: 'a', ate: 'b' });
  });

  it('explica a cor numa frase', () => {
    expect(fraseDaNota({ validadas: 0, ic: null })).toEqual({ texto: 'Nenhuma resposta deste banco foi validada no período.', cor: 'cinza' });
    expect(fraseDaNota({ validadas: 10, ic: undefined }).cor).toBe('cinza');
    expect(fraseDaNota({ validadas: 100, ic: 0.614, cobertura: 1 })).toEqual({ texto: 'O IC está em 61,4%, abaixo do limiar oficial de 95,0%.', cor: 'vermelho' });
    expect(fraseDaNota({ validadas: 100, ic: 0.97 }).texto).toBe('O IC está em 97,0%: passa no limiar oficial de 95,0%, mas fica abaixo da meta de 99,0%.');
    expect(fraseDaNota({ validadas: 100, ic: 0.995 })).toEqual({ texto: 'O IC está em 99,5%, acima da meta de 99,0%.', cor: 'verde' });
    expect(fraseDaNota({ validadas: 10, ic: 0.6, cobertura: 1, amostraInsuficiente: true }).texto).toBe(
      'Amostra insuficiente: só 10 respostas validadas (o mínimo é 30). O IC de 60,0% ainda não basta para acusar o banco.',
    );
    expect(fraseDaNota({ validadas: 100, ic: 0.6, cobertura: 0.5, amostraInsuficiente: true }).texto).toContain('cobertura de 50,0% (o mínimo é 80,0%)');
    expect(fraseDaNota({ validadas: 100, ic: 0.6, amostraInsuficiente: true }).texto).toBe('Amostra insuficiente. O IC de 60,0% ainda não basta para acusar o banco.');
  });

  it('mostra quanto as regras além do schema tiram', () => {
    expect(diferencaDasRegras({ ic: 0.9, conformidadeAmpliada: 0.75 })).toBe('As regras além do schema tiram mais 15,0 pontos (conformidade ampliada de 75,0%).');
    expect(diferencaDasRegras({ ic: 0.9, conformidadeAmpliada: 0.9 })).toBeNull();
    expect(diferencaDasRegras({ ic: null, conformidadeAmpliada: 0.5 })).toBeNull();
    expect(diferencaDasRegras({ ic: 0.9, conformidadeAmpliada: null })).toBeNull();
  });

  it('explica o tipo e a regra', () => {
    expect(explicacaoDoTipo('enum')).toBe('O valor não está na lista de valores permitidos.');
    expect(explicacaoDoTipo('novo_tipo')).toBe('Tipo novo_tipo.');
    expect(explicacaoDoTipo(undefined)).toBe('Tipo desconhecido.');
    expect(referenciaDaRegra('header', 'interaction_id_ausente')).toContain('RN30');
    expect(referenciaDaRegra('header', 'interaction_id_divergente')).toContain('RN30');
    expect(referenciaDaRegra('business', 'fora_da_janela')).toContain('RN31');
    expect(referenciaDaRegra('business', 'total_records_divergente')).toContain('RN35');
    expect(referenciaDaRegra('business', 'transaction_id_repetido')).toContain('RN36');
    expect(referenciaDaRegra('schema', 'pattern')).toContain('Schema oficial');
    expect(referenciaDaRegra('business', 'outra')).toBe('Regra de negócio (regras além do MQD).');
  });

  it('diz o impacto do erro na nota', () => {
    expect(impacto({ origemRegra: 'schema', respostas: 12 })).toBe('Tirou 12 respostas do IC');
    expect(impacto({ origemRegra: 'business', respostas: 1 })).toBe('Tirou 1 resposta da conformidade ampliada');
    expect(impacto({})).toBe('Tirou 0 respostas da conformidade ampliada');
  });

  it('diz se o erro ainda está acontecendo', () => {
    const agora = '2026-12-03T15:00:00.000Z';
    expect(situacaoDoErro('2026-12-03T14:00:00.000Z', agora)).toEqual({ texto: 'Ainda acontecendo: a última vez foi em 03/12 às 11:00.', cor: 'vermelho' });
    expect(situacaoDoErro('2026-12-02T14:00:00.000Z', agora).texto).toBe('Parou: a última vez foi em 02/12 às 11:00.');
    expect(situacaoDoErro(null).cor).toBe('cinza');
    expect(situacaoDoErro('2000-01-01T00:00:00.000Z').cor).toBe('verde');
  });

  it('lê o valor num ponteiro JSON', () => {
    const corpo = { data: [{ creditDebitType: 'X', 'a/b': 1, 'c~d': 2 }] };
    expect(valorNoCaminho(corpo, '/data/0/creditDebitType')).toBe('X');
    expect(valorNoCaminho(corpo, '/data/0/a~1b')).toBe(1);
    expect(valorNoCaminho(corpo, '/data/0/c~0d')).toBe(2);
    expect(valorNoCaminho(corpo, '/data/0/creditDebitType/mais')).toBeUndefined();
    expect(valorNoCaminho(corpo, '')).toEqual(corpo);
  });

  it('monta a evidência em texto para o banco', () => {
    const texto = evidenciaEmTexto('Banco Beta', {
      endpoint: '/open-banking/accounts/v2/accounts/{accountId}/transactions',
      campo: 'data.creditDebitType',
      tipoOficial: 'enum',
      origemRegra: 'schema',
      esperado: '["CREDITO","DEBITO"]',
      valorMascarado: 'X',
      primeiraVez: '2026-12-03T12:00:00.000Z',
      ultimaVez: '2026-12-03T13:00:00.000Z',
      respostas: 11,
      interacoesPorHora: [{ hora: '2026-12-03T12:00:00.000Z', fapiInteractionIds: ['f-1', 'f-2'] }],
    });
    expect(texto).toContain('Instituição: Banco Beta');
    expect(texto).toContain('Problema: O valor não está na lista de valores permitidos. (enum)');
    expect(texto).toContain('Primeira vez: 03/12 às 09:00 · Última vez: 03/12 às 10:00');
    expect(texto).toContain('x-fapi-interaction-id de exemplo: f-1, f-2');
    const vazio = evidenciaEmTexto('Banco Beta', { endpoint: '/x', campo: 'c', tipoOficial: 'pattern' });
    expect(vazio).toContain('Esperado: —');
    expect(vazio).toContain('Recebido (mascarado): —');
    expect(vazio).toContain('Primeira vez: — · Última vez: —');
    expect(vazio).toContain('Respostas com o erro: 0');
    expect(vazio).toContain('x-fapi-interaction-id de exemplo: —');
  });

  it('diz se o endpoint é da família', () => {
    expect(daFamilia('/open-banking/accounts/v2/accounts/{accountId}/transactions', 'accounts')).toBe(true);
    expect(daFamilia('/open-banking/credit-cards-accounts/v2/accounts', 'accounts')).toBe(false);
    expect(daFamilia(undefined, 'accounts')).toBe(false);
    expect(daFamilia('/open-banking/accounts/v2/accounts', undefined)).toBe(false);
  });
});
