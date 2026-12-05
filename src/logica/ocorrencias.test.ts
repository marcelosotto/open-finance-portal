import { describe, expect, it } from 'vitest';
import { corDoNivel, nomeDaSeveridade, nomeDaValidacao, nomeDoEstado, nomeDosDestinos, ondeAconteceu, transicoesDe } from './ocorrencias';

describe('ocorrências do PCM (T22)', () => {
  it('nomeia validação, estado, severidade e nível', () => {
    expect(nomeDaValidacao('VAL-65')).toBe('VAL-65 · Dia não conforme no tempo de resposta');
    expect(nomeDaValidacao('VAL-06')).toBe('VAL-06');
    expect(nomeDoEstado('ACEITA')).toBe('Risco aceito');
    expect(nomeDoEstado('X')).toBe('X');
    expect(nomeDaSeveridade('critica')).toBe('Crítica');
    expect(nomeDaSeveridade('x')).toBe('x');
    expect(corDoNivel('vermelho')).toBe('vermelho');
    expect(corDoNivel('amarelo')).toBe('amarelo');
    expect(corDoNivel(undefined)).toBe('cinza');
  });

  it('dá as transições de cada estado (RN72 do PCM)', () => {
    expect(transicoesDe('ABERTA').map((t) => t.rotulo)).toEqual(['Assumir', 'Resolvida', 'Risco aceito', 'Falso positivo']);
    expect(transicoesDe('EM_TRATAMENTO').map((t) => t.codigo)).toEqual(['RESOLVIDA', 'ACEITA', 'FALSO_POSITIVO', 'ABERTA']);
    expect(transicoesDe('EM_TRATAMENTO')[3]!.rotulo).toBe('Devolver para aberta');
    expect(transicoesDe('RESOLVIDA')).toEqual([]);
  });

  it('diz onde aconteceu e para onde foi o alerta', () => {
    const base = { organizacao: 'org', organizacaoNome: 'Banco Alfa', endpoint: '/x', httpMethod: 'GET', apiVersion: 'v2' };
    expect(ondeAconteceu(base)).toBe('Banco Alfa · GET /x (v2)');
    expect(ondeAconteceu({ ...base, organizacaoNome: null, endpoint: '', apiVersion: '' })).toBe('org · GET endpoint desconhecido');
    expect(ondeAconteceu({ ...base, endpoint: '', httpMethod: '' })).toBe('Banco Alfa · todos os endpoints');
    expect(nomeDosDestinos(['painel'])).toBe('painel');
    expect(nomeDosDestinos([])).toBe('—');
    expect(nomeDosDestinos(['painel', 'chat', 'incidentes', 'conformidade', 'outro'])).toBe('painel, chat do time, ferramenta de incidentes, conformidade e outro');
  });
});
