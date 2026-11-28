import {
  ANOMALIAS,
  FALHAS,
  LANCAMENTOS,
  PUBLICOS,
  TIPOS_DE_EFEITO,
  bancosPorPerfil,
  campoDeData,
  camposDoEfeito,
  dataDoCampo,
  descreverAlcance,
  descreverEfeito,
  descreverPeriodo,
  efeitoCompleto,
  efeitoDosCampos,
  marcar,
  nomeDaCopia,
  nomeDoComportamento,
  nomeValido,
  periodoValido,
  produtosEmPalavras,
  reais,
  resumoDoComportamento,
  rotulo,
} from './cadastros';
import { PRODUTOS } from './simulador';

describe('cadastros do Simulador (T40, T41, T42)', () => {
  it('catálogos e rótulos', () => {
    expect(PUBLICOS).toHaveLength(3);
    expect(LANCAMENTOS).toHaveLength(10);
    expect(TIPOS_DE_EFEITO).toHaveLength(5);
    expect(ANOMALIAS['revogado-com-403']).toBe('Revogado com 403');
    expect(rotulo(FALHAS, 'json-invalido')).toBe('JSON inválido');
    expect(rotulo(FALHAS, 'outra')).toBe('outra');
    expect(rotulo(FALHAS, null)).toBe('—');
    expect(nomeDoComportamento('lento')).toBe('Lento');
    expect(nomeDoComportamento('personalizado')).toBe('personalizado');
  });

  it('produtos em palavras e marcar na ordem do catálogo', () => {
    expect(produtosEmPalavras(['cartoes', 'contas'])).toBe('Cartão de crédito, Contas');
    expect(produtosEmPalavras([])).toBe('nenhum');
    expect(produtosEmPalavras(undefined)).toBe('nenhum');
    expect(marcar(PRODUTOS, ['cartoes'], 'contas', true)).toEqual(['contas', 'cartoes']);
    expect(marcar(PRODUTOS, ['contas', 'cartoes'], 'contas', false)).toEqual(['cartoes']);
  });

  it('nome válido e nome da cópia', () => {
    expect(nomeValido('meu-perfil')).toBe(true);
    expect(nomeValido('Meu Perfil')).toBe(false);
    expect(nomeDaCopia('cliente-comum', [])).toBe('cliente-comum-copia');
    expect(nomeDaCopia('cliente-comum', ['cliente-comum-copia', 'cliente-comum-copia-2'])).toBe('cliente-comum-copia-3');
  });

  it('resumo do comportamento', () => {
    expect(resumoDoComportamento({ taxaDeErroPct: 0.2, latenciaPorClasse: { media: { tipicoMs: 266 } } })).toBe('erro 0,2% · latência típica 266 ms');
    expect(resumoDoComportamento({ taxaDeErroPct: 8 })).toBe('erro 8%');
    expect(resumoDoComportamento(null)).toBe('—');
  });

  it('descreve o efeito', () => {
    expect(descreverEfeito({ tipo: 'status', status: 500 })).toBe('Forçar 500');
    expect(descreverEfeito({ tipo: 'indisponibilidade', resultado: 'corte' })).toBe('Indisponível: Conexão cortada');
    expect(descreverEfeito({ tipo: 'latencia', latenciaMs: 3000 })).toBe('Atraso de 3000 ms');
    expect(descreverEfeito({ tipo: 'latencia', latenciaMs: 16000 })).toBe('Atraso de 16000 ms (termina em 504)');
    expect(descreverEfeito({ tipo: 'latencia' })).toBe('Atraso de undefined ms');
    expect(descreverEfeito({ tipo: 'defeito', defeito: 'enum-invalido' })).toBe('Defeito: enum-invalido');
    expect(descreverEfeito({ tipo: 'transporte', falha: 'corpo-truncado' })).toBe('Falha: Corpo truncado');
    expect(descreverEfeito({ tipo: 'timeout' })).toBe('timeout');
    expect(descreverEfeito(undefined)).toBe('—');
  });

  it('campos do efeito ida e volta', () => {
    const vazio = camposDoEfeito(null);
    expect(vazio).toEqual({ tipo: 'latencia', status: '', resultado: '503', latenciaMs: '', defeito: '', falha: 'conexao-cortada' });
    expect(camposDoEfeito({ tipo: 'status', status: 500, latenciaMs: 10 })).toMatchObject({ status: '500', latenciaMs: '10' });
    expect(efeitoDosCampos({ ...vazio, tipo: 'status', status: '429' })).toEqual({ tipo: 'status', status: 429 });
    expect(efeitoDosCampos({ ...vazio, tipo: 'indisponibilidade', resultado: '504' })).toEqual({ tipo: 'indisponibilidade', resultado: '504' });
    expect(efeitoDosCampos({ ...vazio, latenciaMs: '200' })).toEqual({ tipo: 'latencia', latenciaMs: 200 });
    expect(efeitoDosCampos({ ...vazio, tipo: 'defeito', defeito: 'enum-invalido' })).toEqual({ tipo: 'defeito', defeito: 'enum-invalido' });
    expect(efeitoDosCampos({ ...vazio, tipo: 'transporte' })).toEqual({ tipo: 'transporte', falha: 'conexao-cortada' });
  });

  it('efeito completo', () => {
    const vazio = camposDoEfeito(null);
    expect(efeitoCompleto({ ...vazio, tipo: 'status', status: '500' })).toBe(true);
    expect(efeitoCompleto({ ...vazio, tipo: 'status', status: '200' })).toBe(true);
    expect(efeitoCompleto({ ...vazio, tipo: 'status', status: '302' })).toBe(false);
    expect(efeitoCompleto({ ...vazio, tipo: 'status', status: '700' })).toBe(false);
    expect(efeitoCompleto({ ...vazio, tipo: 'status', status: '' })).toBe(false);
    expect(efeitoCompleto({ ...vazio, tipo: 'status', status: '500.5' })).toBe(false);
    expect(efeitoCompleto(vazio)).toBe(false);
    expect(efeitoCompleto({ ...vazio, latenciaMs: '-1' })).toBe(false);
    expect(efeitoCompleto({ ...vazio, latenciaMs: '0' })).toBe(true);
    expect(efeitoCompleto({ ...vazio, tipo: 'defeito' })).toBe(false);
    expect(efeitoCompleto({ ...vazio, tipo: 'defeito', defeito: 'x' })).toBe(true);
    expect(efeitoCompleto({ ...vazio, tipo: 'transporte' })).toBe(true);
  });

  it('alcance e período', () => {
    const nome = (e: string) => (e === 'banco-gama' ? 'Banco Gama' : e);
    expect(descreverAlcance({ instituicao: 'banco-gama', endpoint: 'accountsGetAccounts', cliente: '123' }, nome)).toBe('Banco Gama · accountsGetAccounts · cliente 123');
    expect(descreverAlcance({}, nome)).toBe('todos');
    expect(campoDeData('2026-11-28T10:00:00Z')).toBe('2026-11-28T10:00');
    expect(campoDeData(null)).toBe('');
    expect(dataDoCampo('2026-11-28T10:00')).toBe('2026-11-28T10:00:00Z');
    expect(dataDoCampo('')).toBeNull();
    expect(descreverPeriodo(null, undefined)).toBe('até desligar');
    expect(descreverPeriodo('2026-11-28T10:00:00Z', '2026-11-29T10:00:00Z')).toBe('2026-11-28 10:00 a 2026-11-29 10:00 UTC');
    expect(descreverPeriodo('2026-11-28T10:00:00Z', null)).toBe('2026-11-28 10:00 a … UTC');
    expect(descreverPeriodo(null, '2026-11-29T10:00:00Z')).toBe('… a 2026-11-29 10:00 UTC');
    expect(periodoValido('2026-11-28T10:00', '2026-11-28T11:00')).toBe(true);
    expect(periodoValido('2026-11-28T11:00', '2026-11-28T10:00')).toBe(false);
    expect(periodoValido('', '2026-11-28T10:00')).toBe(true);
    expect(periodoValido('2026-11-28T10:00', '')).toBe(true);
  });

  it('bancos por perfil e reais', () => {
    expect(bancosPorPerfil([{ nome: 'A', perfil: 'lento' }, { nome: 'B', perfil: 'lento' }, { nome: 'C', perfil: 'estavel' }])).toEqual({ lento: ['A', 'B'], estavel: ['C'] });
    expect(reais(2000)).toBe('R$ 2.000,00');
    expect(reais(null)).toBe('—');
    expect(reais(undefined)).toBe('—');
  });
});
