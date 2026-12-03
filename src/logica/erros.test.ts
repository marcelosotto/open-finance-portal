import { describe, expect, it } from 'vitest';
import type { ItemDosErros } from '../api/tipos';
import { DESFECHOS_DO_FILTRO, SEM_FILTRO, caminhoDaAgenda, filtrosDaAgenda, parametrosDaAgenda } from './agenda';
import {
  abrirErro,
  agruparPorErro,
  barrasDaEvolucao,
  caminhoDaEvolucao,
  caminhoDaFalha,
  caminhoDaQuarentena,
  caminhoDosErros,
  caminhoDosFluxosComFalha,
  corpoLegivel,
  esperaDoBackoff,
  etapa,
  falhasPorTipo,
  fraseDaEvolucao,
  motivoSemCorpo,
  nivelDosErros,
  ondeFalhou,
  parametrosDosErros,
  parteDasColetas,
  rotuloDoErro,
  semErrosNoAmbiente,
  situacaoDoErro,
  subir,
} from './erros';

const T = '/open-banking/accounts/v2/accounts/{accountId}/transactions';

const item = (extra: Partial<ItemDosErros> = {}): ItemDosErros => ({
  organisationId: 'org-1',
  transmissora: 'Banco Delta',
  familia: 'contas',
  fluxo: 'transacoes',
  endpoint: T,
  desfecho: 'falha_transitoria',
  codigo: '500',
  contaFalha: true,
  ocorrencias: 140,
  coletasDoEndpoint: 200,
  fluxosAfetados: 150,
  ultimaEm: '2026-12-03T22:05:00.000Z',
  aindaAcontecendo: true,
  explicacao: 'O banco respondeu 500.',
  regra: 'RN50',
  ...extra,
});

describe('zoom dos erros da coleta (T30)', () => {
  it('lê o nível do endereço e volta ao mesmo endereço', () => {
    expect(nivelDosErros({})).toBeNull();
    expect(nivelDosErros({ erros: '1' })).toEqual({ horas: 1 });
    expect(nivelDosErros({ banco: 'org-1', horas: '24', codigo: '500', desfecho: 'falha_transitoria', evolucao: '6' })).toEqual({
      banco: 'org-1',
      horas: 24,
      codigo: '500',
      desfecho: 'falha_transitoria',
      evolucao: 6,
    });
    expect(nivelDosErros({ fluxoId: 'f-1', horas: '99', evolucao: 'x' })).toEqual({ fluxoId: 'f-1', horas: 1, evolucao: 24 });

    expect(parametrosDosErros({ horas: 1 })).toEqual({ erros: '1' });
    expect(parametrosDosErros({ banco: 'org-1', horas: 6, desfecho: 'timeout', evolucao: 48 })).toEqual({ banco: 'org-1', horas: '6', desfecho: 'timeout', evolucao: '48' });
  });

  it('sabe o nível, sobe pela trilha e abre o erro sem perder o banco', () => {
    const erro = { banco: 'org-1', horas: 6, familia: 'contas', fluxo: 'transacoes', endpoint: T, desfecho: 'falha_transitoria', codigo: '500', evolucao: 48 };
    expect(etapa({ horas: 1 })).toBe('erros');
    expect(etapa(erro)).toBe('erro');
    expect(etapa({ ...erro, fluxoId: 'f-1' })).toBe('chamada');
    expect(subir({ ...erro, fluxoId: 'f-1' }, 'erro')).toEqual(erro);
    expect(subir({ ...erro, fluxoId: 'f-1' }, 'erros')).toEqual({ banco: 'org-1', horas: 6 });
    expect(abrirErro({ banco: 'org-1', horas: 6, fluxoId: 'x' }, item())).toEqual({ ...erro, evolucao: undefined });
    expect(abrirErro({ horas: 1 }, item({ endpoint: null, codigo: null, desfecho: 'sem_cota' }))).toEqual({ horas: 1, familia: 'contas', fluxo: 'transacoes', desfecho: 'sem_cota' });
  });

  it('monta os caminhos do BFF', () => {
    expect(caminhoDosErros({ horas: 1 })).toBe('/v1/coletor/erros');
    expect(caminhoDosErros({ banco: 'org-1', horas: 24 })).toBe('/v1/coletor/erros?transmissora=org-1&horas=24');
    expect(caminhoDaEvolucao({ banco: 'org-1', horas: 1, familia: 'contas', fluxo: 'transacoes', endpoint: T, desfecho: 'falha_transitoria', codigo: '500' })).toBe(
      `/v1/coletor/erros/evolucao?transmissora=org-1&familia=contas&fluxo=transacoes&endpoint=${encodeURIComponent(T)}&desfecho=falha_transitoria&codigo=500&horas=24`,
    );
    expect(caminhoDaEvolucao({ horas: 1, desfecho: 'timeout', evolucao: 6 })).toBe('/v1/coletor/erros/evolucao?desfecho=timeout&horas=6');
    expect(caminhoDosFluxosComFalha({ banco: 'org-1', horas: 1, familia: 'contas', fluxo: 'transacoes', desfecho: 'falha_transitoria', codigo: '500' })).toBe(
      '/v1/coletor/fluxos?transmissora=org-1&familia=contas&fluxo=transacoes&desfecho=falha_transitoria&codigo=500&ordem=ultimaFalha',
    );
    expect(caminhoDosFluxosComFalha({ horas: 1, desfecho: 'timeout' }, 'c2')).toBe('/v1/coletor/fluxos?desfecho=timeout&ordem=ultimaFalha&cursor=c2');
    expect(caminhoDosFluxosComFalha({ horas: 1, desfecho: 'timeout' }, null)).toBe('/v1/coletor/fluxos?desfecho=timeout&ordem=ultimaFalha');
    expect(caminhoDaFalha('org:contas:urn:x:transacoes')).toBe('/v1/coletor/fluxos/falha?fluxoId=org%3Acontas%3Aurn%3Ax%3Atransacoes');
  });

  it('diz o erro em poucas palavras', () => {
    expect(rotuloDoErro('falha_transitoria', '500')).toBe('500 · falha passageira');
    expect(rotuloDoErro('em_preparacao', '202')).toBe('202 · lista em preparação');
    expect(rotuloDoErro('timeout', 'timeout')).toBe('O banco não respondeu');
    expect(rotuloDoErro('recurso_indisponivel_temporario', 'STATUS_RESOURCE_TEMPORARILY_UNAVAILABLE')).toBe('Recurso indisponível por enquanto');
    expect(rotuloDoErro('falha_transitoria', 'resposta_sem_dados')).toBe('Falha passageira (resposta_sem_dados)');
    expect(rotuloDoErro('sem_cota', null)).toBe('Sem cota');
    expect(ondeFalhou(item())).toEqual({ nome: 'Transações da conta', endpoint: T });
    expect(ondeFalhou(item({ endpoint: null }))).toEqual({ nome: 'Transações da conta', endpoint: '—' });
  });

  it('junta o mesmo erro de bancos diferentes e conta as falhas por tipo de coleta', () => {
    const itens = [
      item(),
      item({ organisationId: 'org-2', transmissora: 'Banco Gama', ocorrencias: 120, coletasDoEndpoint: 130, fluxosAfetados: 130, aindaAcontecendo: false, ultimaEm: '2026-12-03T22:06:00.000Z' }),
      item({ organisationId: 'org-3', ultimaEm: null }),
      item({ familia: 'recursos', fluxo: 'recursos', endpoint: '/r', desfecho: 'em_preparacao', codigo: '202', contaFalha: false, ocorrencias: 400, ultimaEm: null }),
      item({ familia: 'cartao', fluxo: 'faturas', endpoint: '/f', codigo: '503', ocorrencias: 3 }),
    ];
    const grupos = agruparPorErro(itens);
    expect(grupos.map((g) => g.ocorrencias)).toEqual([400, 400, 3]);
    const o500 = grupos.find((g) => g.codigo === '500')!;
    expect(o500.bancos).toEqual(['Banco Delta', 'Banco Gama', 'Banco Delta']);
    expect(o500.organisationIds).toEqual(['org-1', 'org-2', 'org-3']);
    expect(o500.coletasDoEndpoint).toBe(530);
    expect(o500.fluxosAfetados).toBe(430);
    expect(o500.aindaAcontecendo).toBe(true);
    expect(o500.ultimaEm).toBe('2026-12-03T22:06:00.000Z');
    expect(agruparPorErro([item({ ultimaEm: null }), item({ ultimaEm: '2026-12-03T22:00:00.000Z' })])[0]!.ultimaEm).toBe('2026-12-03T22:00:00.000Z');
    const parado = agruparPorErro([item({ aindaAcontecendo: false }), item({ ultimaEm: '2026-12-03T21:00:00.000Z', aindaAcontecendo: true })])[0]!;
    expect(parado.ultimaEm).toBe('2026-12-03T22:05:00.000Z');
    expect(parado.aindaAcontecendo).toBe(true);

    expect(falhasPorTipo(itens)).toEqual([
      { nome: 'Transações da conta', familia: 'contas', fluxo: 'transacoes', falhas: 400 },
      { nome: 'Faturas do cartão', familia: 'cartao', fluxo: 'faturas', falhas: 3 },
    ]);
  });

  it('conta a parte das coletas e diz se ainda acontece', () => {
    expect(parteDasColetas(140, 200)).toBe('140 de 200 coletas (70%)');
    expect(parteDasColetas(5, 0)).toBe('5');
    expect(situacaoDoErro(true, '2026-12-03T22:05:00.000Z')).toEqual({ texto: 'Ainda acontecendo (última vez 03/12 às 19:05)', cor: 'vermelho' });
    expect(situacaoDoErro(true, null)).toEqual({ texto: 'Ainda acontecendo', cor: 'vermelho' });
    expect(situacaoDoErro(false, '2026-12-03T21:00:00.000Z')).toEqual({ texto: 'Parou: última vez 03/12 às 18:00', cor: 'verde' });
    expect(situacaoDoErro(false, undefined)).toEqual({ texto: 'Sem ocorrência nas últimas 2 horas', cor: 'cinza' });
  });

  it('marca o começo do problema na evolução', () => {
    const base = { horas: 24, ultimaEm: '2026-12-03T22:05:00.000Z' };
    expect(fraseDaEvolucao({ ...base, inicioDoProblema: null, comecouAntesDaJanela: false, aindaAcontecendo: false })).toEqual({ texto: 'Nenhuma ocorrência nas últimas 24 horas.', cor: 'verde' });
    expect(fraseDaEvolucao({ ...base, inicioDoProblema: '2026-12-03T21:00:00.000Z', comecouAntesDaJanela: false, aindaAcontecendo: true })).toEqual({
      texto: 'Começou em 03/12 às 18:00. Ainda acontecendo (última vez 03/12 às 19:05).',
      cor: 'vermelho',
    });
    expect(fraseDaEvolucao({ ...base, inicioDoProblema: '2026-12-02T23:00:00.000Z', comecouAntesDaJanela: true, aindaAcontecendo: false })).toEqual({
      texto: 'Começou antes das últimas 24 horas. Parou: última vez 03/12 às 19:05.',
      cor: 'amarelo',
    });

    const barras = barrasDaEvolucao([
      { hora: 'h0', coletas: 100, comFalha: 3, ocorrencias: 3 },
      { hora: 'h1', coletas: 0, comFalha: 0, ocorrencias: 0 },
      { hora: 'h2', coletas: 200, comFalha: 140, ocorrencias: 140 },
      { hora: 'h3', coletas: 0, comFalha: 0, ocorrencias: 4 },
    ]);
    expect(barras.map((b) => [b.altura, b.parteDoErro, b.comeco])).toEqual([
      [50, 3, true],
      [0, 0, false],
      [100, 70, true],
      [2, 100, false],
    ]);
    expect(barrasDaEvolucao([])).toEqual([]);
  });

  it('diz a espera do backoff, o caminho até a quarentena e o corpo', () => {
    expect(esperaDoBackoff(0)).toBeNull();
    expect(esperaDoBackoff(1)).toBe('5 min');
    expect(esperaDoBackoff(2)).toBe('30 min');
    expect(esperaDoBackoff(9)).toBe('24 h');
    expect(caminhoDaQuarentena(3)).toEqual({ texto: 'faltam 3 falhas para a quarentena', cor: 'amarelo' });
    expect(caminhoDaQuarentena(1, 'ativo')).toEqual({ texto: 'a próxima falha leva à quarentena', cor: 'vermelho' });
    expect(caminhoDaQuarentena(null, 'em_quarentena')).toEqual({ texto: 'em quarentena: só volta por reativação', cor: 'vermelho' });
    expect(caminhoDaQuarentena(undefined)).toBeNull();
    expect(motivoSemCorpo('vazio')).toBe('O banco respondeu sem corpo.');
    expect(motivoSemCorpo('outro')).toBe('outro');
    expect(motivoSemCorpo(null)).toBe('O corpo não foi guardado.');
    expect(corpoLegivel('{"errors":[{"code":"X"}]}')).toBe('{\n  "errors": [\n    {\n      "code": "X"\n    }\n  ]\n}');
    expect(corpoLegivel('não é json')).toBe('não é json');
  });

  it('reconhece os erros indisponíveis neste ambiente', () => {
    expect(semErrosNoAmbiente({ status: 503, type: 'urn:backoffice:sem-erros-da-coleta' })).toBe(true);
    expect(semErrosNoAmbiente({ status: 503, type: 'urn:backoffice:modulo-indisponivel' })).toBe(false);
    expect(semErrosNoAmbiente({ status: 404, type: 'urn:backoffice:sem-erros-da-coleta' })).toBe(false);
  });

  it('a agenda guarda os filtros no endereço e filtra pelo último desfecho', () => {
    expect(filtrosDaAgenda({})).toEqual(SEM_FILTRO);
    const filtros = filtrosDaAgenda({ transmissora: 'org-1', tipo: 'contas:transacoes', estado: 'ativo', atrasados: '1', busca: 'conta-1', desfecho: 'com_falha' });
    expect(parametrosDaAgenda(filtros)).toEqual({ transmissora: 'org-1', tipo: 'contas:transacoes', estado: 'ativo', desfecho: 'com_falha', atrasados: '1', busca: 'conta-1' });
    expect(parametrosDaAgenda({ ...SEM_FILTRO, busca: '  ' })).toEqual({});
    expect(caminhoDaAgenda({ ...SEM_FILTRO, desfecho: 'com_falha' })).toBe('/v1/coletor/fluxos?ordem=proximaColeta&comFalha=true');
    expect(caminhoDaAgenda({ ...SEM_FILTRO, desfecho: 'timeout' })).toBe('/v1/coletor/fluxos?ordem=proximaColeta&desfecho=timeout');
    expect(DESFECHOS_DO_FILTRO[0]).toEqual({ valor: 'com_falha', rotulo: 'Com falha (qualquer um sem sucesso)' });
    expect(DESFECHOS_DO_FILTRO).toContainEqual({ valor: 'em_preparacao', rotulo: 'Lista em preparação' });
  });
});
