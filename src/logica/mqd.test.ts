import { describe, expect, it } from 'vitest';
import {
  ARQUIVO_MAXIMO,
  MOTIVO_LONGO_DO_MQD,
  classificacao,
  conferirArquivo,
  conferirMotivoDoMqd,
  consulta,
  contraparte,
  corDoMqd,
  corDoNivel,
  indice,
  mesCorrente,
  nomeDaFamilia,
  nomeDaOrigem,
  nomeDoGatilho,
  nomeDoMes,
  nomeDoPapel,
  indicePercentual,
  periodoDoReprocessamento,
  situacaoDoReprocessamento,
} from './mqd';

describe('lógica do menu MQD', () => {
  it('mostra a família pelo nome e as desconhecidas pelo código', () => {
    expect(nomeDaFamilia('accounts')).toBe('Contas');
    expect(nomeDaFamilia('nova-familia')).toBe('nova-familia');
    expect(nomeDaFamilia(null)).toBe('Todas');
  });

  it('formata percentuais e índices em português', () => {
    expect(indicePercentual(0.9782)).toBe('97,8%');
    expect(indicePercentual(null)).toBe('—');
    expect(indicePercentual(undefined)).toBe('—');
    expect(indice(0.962)).toBe('0,962');
    expect(indice(null)).toBe('—');
    expect(indice(undefined)).toBe('—');
  });

  it('traduz o semáforo, a classificação e o nível', () => {
    expect(corDoMqd('vermelho')).toBe('vermelho');
    expect(corDoMqd('verde')).toBe('verde');
    expect(corDoMqd('amarelo')).toBe('amarelo');
    expect(corDoMqd('cinza')).toBe('cinza');
    expect(corDoMqd(undefined)).toBe('cinza');
    expect(classificacao('CONFORME')).toEqual({ texto: 'Conforme', cor: 'verde' });
    expect(classificacao('NAO_CONFORME')).toEqual({ texto: 'Não conforme', cor: 'vermelho' });
    expect(classificacao(null).cor).toBe('cinza');
    expect(corDoNivel('vermelho')).toBe('vermelho');
    expect(corDoNivel('amarelo')).toBe('amarelo');
    expect(corDoNivel('informativo')).toBe('cinza');
  });

  it('explica os gatilhos, os papéis e as origens', () => {
    expect(nomeDoGatilho('A4')).toContain('receptora');
    expect(nomeDoGatilho('A9')).toBe('A9');
    expect(nomeDoGatilho(null)).toBe('—');
    expect(nomeDoPapel('CLIENT')).toBe('Receptora (CLIENT)');
    expect(nomeDoPapel('SERVER')).toBe('Transmissora (SERVER)');
    expect(nomeDaOrigem('schema')).toBe('Schema oficial');
    expect(nomeDaOrigem('header')).toBe('Cabeçalho');
    expect(nomeDaOrigem('business')).toBe('Regra de negócio');
    expect(nomeDaOrigem('outra')).toBe('outra');
    expect(nomeDaOrigem(undefined)).toBe('—');
  });

  it('mostra a contraparte pelo nome, pelo organisationId ou como todas', () => {
    expect(contraparte({ contraparte: 'org-1', contraparteNome: 'Banco Alfa' })).toBe('Banco Alfa');
    expect(contraparte({ contraparte: 'org-1', contraparteNome: null })).toBe('org-1');
    expect(contraparte({})).toBe('Todas');
  });

  it('dá o mês corrente e o nome do mês', () => {
    expect(mesCorrente(new Date('2026-12-03T12:00:00Z'))).toBe('2026-12');
    expect(mesCorrente()).toMatch(/^\d{4}-\d{2}$/);
    expect(nomeDoMes('2026-12')).toBe('dezembro/2026');
    expect(nomeDoMes('2026-13')).toBe('13/2026');
  });

  it('monta a consulta só com os filtros preenchidos', () => {
    expect(consulta('/v1/mqd/erros', { estado: 'novo', role: '', endpoint: null })).toBe('/v1/mqd/erros?estado=novo');
    expect(consulta('/v1/mqd/erros', { estado: undefined })).toBe('/v1/mqd/erros');
  });

  it('confere o motivo e o arquivo nos limites do MQD', () => {
    expect(conferirMotivoDoMqd('curto')).toBeNull();
    expect(conferirMotivoDoMqd('a'.repeat(501))).toBe(MOTIVO_LONGO_DO_MQD);
    expect(conferirArquivo(null)).toBe('Escolha o arquivo do retorno oficial.');
    expect(conferirArquivo({ size: 0 })).toBe('Escolha o arquivo do retorno oficial.');
    expect(conferirArquivo({ size: ARQUIVO_MAXIMO + 1 })).toBe('O arquivo passa de 5 MB.');
    expect(conferirArquivo({ size: 10 })).toBeNull();
  });

  it('confere o período do reprocessamento', () => {
    expect(periodoDoReprocessamento('2026-12-01', '2026-12-02')).toEqual({ de: '2026-12-01T00:00:00.000Z', ate: '2026-12-02T00:00:00.000Z' });
    expect(periodoDoReprocessamento('2026-12-02', '2026-12-01')).toBeNull();
    expect(periodoDoReprocessamento('', '2026-12-01')).toBeNull();
    expect(periodoDoReprocessamento('2026-12-01', '2026-13-45')).toBeNull();
  });

  it('diz a situação do reprocessamento', () => {
    expect(situacaoDoReprocessamento('concluido')).toEqual({ texto: 'Concluído', cor: 'verde', terminou: true });
    expect(situacaoDoReprocessamento('falhou').terminou).toBe(true);
    expect(situacaoDoReprocessamento('em_andamento').cor).toBe('amarelo');
    expect(situacaoDoReprocessamento('pendente')).toEqual({ texto: 'Na fila', cor: 'cinza', terminou: false });
  });
});
