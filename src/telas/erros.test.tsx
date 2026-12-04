import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../App';
import { EU_ENGENHARIA, SITUACAO, bffFalso } from '../testes/bffFalso';

const usuario = () => userEvent.setup();

const DELTA = 'dddddddd-0000-4000-8000-000000000001';
const GAMA = 'dddddddd-0000-4000-8000-000000000002';
const T = '/open-banking/accounts/v2/accounts/{accountId}/transactions';
const R = '/open-banking/resources/v3/resources';
const contagem = { total: 0, ativos: 0, desligados: 0, emQuarentena: 0, bloqueados: 0, vencidos: 0 };

const SAUDE = {
  semaforo: 'amarelo',
  atualizadoEm: '2026-12-03T22:07:00.000Z',
  transmissoras: [
    { nome: 'Banco Delta', organisationId: DELTA, cor: 'amarelo', vencidos: 0, coletasUltimaHora: 230, taxaDeErro: 0.6087 },
    { nome: 'Banco Gama', organisationId: GAMA, cor: 'amarelo', vencidos: 0, coletasUltimaHora: 200, taxaDeErro: 0.6 },
  ],
  alertasAbertos: [],
};

const RESUMO = {
  atualizadoEm: '2026-12-03T22:07:00.000Z',
  totais: { ...contagem, total: 400, ativos: 400 },
  itens: [
    { ...contagem, organisationId: DELTA, nome: 'Banco Delta', ativa: true, total: 200, ativos: 200, atrasoMinutos: 0, ultimaColetaEm: '2026-12-03T22:06:00.000Z' },
    { ...contagem, organisationId: GAMA, nome: 'Banco Gama', ativa: true, total: 200, ativos: 200, atrasoMinutos: 0, ultimaColetaEm: '2026-12-03T22:06:00.000Z' },
  ],
};

const item = (extra: Record<string, unknown>) => ({
  organisationId: DELTA,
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
  explicacao: 'O banco respondeu 500. O Coletor repetiu a mesma página até 3 vezes e reagendou com espera de 5 min, 30 min, 2 h, 6 h e 24 h.',
  regra: 'RN50',
  ...extra,
});

const O500_DELTA = item({});
const O500_GAMA = item({ organisationId: GAMA, transmissora: 'Banco Gama', ocorrencias: 120, fluxosAfetados: 130 });
const O202 = item({ familia: 'recursos', fluxo: 'recursos', endpoint: R, desfecho: 'em_preparacao', codigo: '202', contaFalha: false, ocorrencias: 30, coletasDoEndpoint: 30, fluxosAfetados: 0, aindaAcontecendo: false, ultimaEm: null, explicacao: 'O banco ainda prepara a lista.', regra: 'RN46b' });

const totais = (coletas: number, comFalha: number, semSucesso: number) => ({ coletas, comFalha, semSucesso, taxaDeErro: comFalha / coletas });
const ERROS = { atualizadoEm: '2026-12-03T22:07:00.000Z', de: '', ate: '', horas: 1, totais: totais(430, 260, 290), itens: [O500_DELTA, O500_GAMA, O202] };
const ERROS_DELTA = { ...ERROS, totais: totais(230, 140, 170), itens: [O500_DELTA, O202] };

const horas = ['2026-12-03T20:00:00.000Z', '2026-12-03T21:00:00.000Z', '2026-12-03T22:00:00.000Z'];
const EVOLUCAO = {
  de: horas[0],
  ate: '2026-12-03T22:07:00.000Z',
  horas: 24,
  itens: [
    { hora: horas[0], coletas: 200, comFalha: 0, ocorrencias: 0 },
    { hora: horas[1], coletas: 200, comFalha: 90, ocorrencias: 90 },
    { hora: horas[2], coletas: 200, comFalha: 140, ocorrencias: 140 },
  ],
  inicioDoProblema: horas[1],
  comecouAntesDaJanela: false,
  ultimaEm: '2026-12-03T22:05:00.000Z',
  aindaAcontecendo: true,
};

const FLUXO = {
  fluxoId: `${DELTA}:contas:conta-1:transacoes`,
  transmissora: 'Banco Delta',
  organisationId: DELTA,
  consentId: 'urn:c:1',
  resourceId: 'conta-1',
  familia: 'contas',
  fluxo: 'transacoes',
  estado: 'ativo',
  falhasSeguidas: 2,
  ultimoDesfecho: 'falha_transitoria',
  ultimoCodigoDeErro: '500',
  ultimaColetaEm: '2026-12-03T22:05:00.000Z',
  proximoVencimento: '2026-12-03T22:35:00.000Z',
  ultimoCorrelationId: 'corr-1',
  ultimaFalhaEm: '2026-12-03T22:05:00.000Z',
  faltamParaQuarentena: 3,
};

const ENVELOPE = '{"errors":[{"code":"INTERNAL_ERROR","title":"Erro interno","detail":"Falha simulada"}]}';
const FALHA = {
  ...FLUXO,
  ultimaFalha: {
    em: '2026-12-03T22:05:00.000Z',
    desfecho: 'falha_transitoria',
    codigo: '500',
    explicacao: O500_DELTA.explicacao,
    regra: 'RN50',
    chamada: {
      metodo: 'GET',
      url: '/open-banking/accounts/v2/accounts/conta-1/transactions-current?fromBookingDate=2026-12-02&toBookingDate=2026-12-03&page-size=1000',
      endpoint: T,
      status: 500,
      timeout: false,
      fapiInteractionId: 'fapi-1',
      fapiRecebido: 'fapi-1',
      correlationId: 'corr-1',
      repeticoes: 3,
      inicioEm: '2026-12-03T22:05:00.000Z',
      duracaoMs: 120,
      errosOficiais: ['INTERNAL_ERROR'],
      corpo: ENVELOPE,
      corpoTruncado: false,
      motivoSemCorpo: null,
    },
  },
};

const FILTRO_DO_ERRO = `familia=contas&fluxo=transacoes&endpoint=${encodeURIComponent(T)}&desfecho=falha_transitoria&codigo=500`;

const rotas = {
  'GET /v1/eu': { corpo: EU_ENGENHARIA },
  'GET /v1/situacao': { corpo: SITUACAO },
  'GET /v1/coletor/saude': { corpo: SAUDE },
  'GET /v1/coletor/fluxos/resumo': { corpo: RESUMO },
  'GET /v1/coletor/erros': { corpo: ERROS },
  'GET /v1/coletor/erros?horas=24': { corpo: { ...ERROS, horas: 24 } },
  [`GET /v1/coletor/erros?transmissora=${DELTA}`]: { corpo: ERROS_DELTA },
  [`GET /v1/coletor/erros/evolucao?transmissora=${DELTA}&${FILTRO_DO_ERRO}&horas=24`]: { corpo: EVOLUCAO },
  [`GET /v1/coletor/erros/evolucao?transmissora=${DELTA}&${FILTRO_DO_ERRO}&horas=6`]: { corpo: { ...EVOLUCAO, horas: 6 } },
  [`GET /v1/coletor/erros/evolucao?${FILTRO_DO_ERRO}&horas=24`]: { corpo: EVOLUCAO },
  [`GET /v1/coletor/fluxos?transmissora=${DELTA}&familia=contas&fluxo=transacoes&desfecho=falha_transitoria&codigo=500&ordem=ultimaFalha`]: { corpo: { itens: [FLUXO], proximoCursor: 'c2' } },
  [`GET /v1/coletor/fluxos?transmissora=${DELTA}&familia=contas&fluxo=transacoes&desfecho=falha_transitoria&codigo=500&ordem=ultimaFalha&cursor=c2`]: {
    corpo: { itens: [{ ...FLUXO, fluxoId: 'f-2', resourceId: 'conta-2', falhasSeguidas: 4, faltamParaQuarentena: 1 }, { ...FLUXO, fluxoId: 'f-3', resourceId: 'conta-3', ultimaFalhaEm: null }], proximoCursor: null },
  },
  [`GET /v1/coletor/fluxos?familia=contas&fluxo=transacoes&desfecho=falha_transitoria&codigo=500&ordem=ultimaFalha`]: { corpo: { itens: [], proximoCursor: null } },
  [`GET /v1/coletor/fluxos/falha?fluxoId=${encodeURIComponent(FLUXO.fluxoId)}`]: { corpo: FALHA },
};

describe('zoom dos erros da coleta na Saúde (T30)', () => {
  it('do cartão até o 500 das transações da conta e a chamada que falhou, voltando pela trilha', async () => {
    const pedidos = bffFalso(rotas);
    render(<App />);
    const u = usuario();
    await u.click(await screen.findByText('Saúde'));
    const cartao = await screen.findByRole('article', { name: 'Coletas na última hora' });
    await u.click(within(cartao).getByRole('button', { name: 'Ver os erros' }));

    expect(await screen.findByRole('heading', { name: 'Coletor › Erros da coleta' })).toBeInTheDocument();
    expect(window.location.hash).toBe('#T30?erros=1');
    expect(within(screen.getByRole('navigation', { name: 'Trilha' })).getByText('Erros · todos os bancos')).toBeInTheDocument();
    const tabela = await screen.findByRole('table', { name: 'Erros da coleta' });
    const [, primeira, segunda] = within(tabela).getAllByRole('row');
    expect(within(primeira!).getAllByRole('cell').map((c) => c.textContent)).toEqual([
      `500 · falha passageira${O500_DELTA.explicacao} (RN50)`,
      `Transações da conta${T}`,
      '2',
      '260 de 400 coletas (65%)',
      '280',
      'Ainda acontecendo (última vez 03/12 às 19:05)',
      'Investigar',
    ]);
    expect(within(segunda!).getByText('não conta falha')).toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Com erro' })).toHaveTextContent('260');
    expect(screen.getByLabelText('Onde mais falha')).toHaveTextContent('Onde mais falha: Transações da conta (260)');

    await u.click(within(screen.getByRole('group', { name: 'Janela dos erros' })).getByRole('button', { name: '24 h' }));
    expect(window.location.hash).toBe('#T30?erros=1&horas=24');
    await u.click(within(screen.getByRole('navigation', { name: 'Trilha' })).getByRole('button', { name: 'Saúde' }));
    expect(await screen.findByRole('table', { name: 'Transmissoras' })).toBeInTheDocument();

    await u.click(screen.getByRole('button', { name: 'Banco Delta' }));
    expect(await screen.findByRole('heading', { name: 'Coletor › Erros da coleta › Banco Delta' })).toBeInTheDocument();
    expect(window.location.hash).toBe(`#T30?banco=${DELTA}`);
    await u.click(await screen.findByRole('button', { name: 'Investigar 500 · falha passageira em Transações da conta no Banco Delta' }));

    expect(await screen.findByRole('heading', { name: 'Coletor › 500 · falha passageira em Transações da conta' })).toBeInTheDocument();
    expect(window.location.hash).toBe(`#T30?banco=${DELTA}&${FILTRO_DO_ERRO}`);
    expect(await screen.findByRole('status', { name: 'Por que acontece' })).toHaveTextContent('Regra RN50 · 140 de 200 coletas (70%) na última hora');
    expect(await screen.findByRole('status', { name: 'Quando começou' })).toHaveTextContent('Começou em 03/12 às 18:00. Ainda acontecendo (última vez 03/12 às 19:05).');
    const barras = within(screen.getByRole('list', { name: 'Coletas e erros por hora' })).getAllByRole('listitem');
    expect(barras).toHaveLength(3);
    expect(barras[1]).toHaveClass('comeco');
    expect(barras[1]).toHaveTextContent('03/12 às 18:00: 90 de 200 (começo)');

    const fluxos = await screen.findByRole('table', { name: 'Fluxos com esse erro' });
    expect(within(within(fluxos).getAllByRole('row')[1]!).getAllByRole('cell').map((c) => c.textContent)).toEqual([
      'Banco Delta',
      'urn:c:1conta-1',
      '2ª falha seguida',
      '500',
      '03/12 às 19:35espera de 30 min pelo backoff',
      'faltam 3 falhas para a quarentena',
      'Ver a chamada',
    ]);
    await u.click(screen.getByRole('button', { name: 'Carregar mais' }));
    expect(await screen.findByText('a próxima falha leva à quarentena')).toBeInTheDocument();
    expect(screen.getByText('sem chamada guardada')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ver a chamada de conta-3' })).toBeNull();

    await u.click(within(screen.getByRole('group', { name: 'Janela da evolução' })).getByRole('button', { name: '6 h' }));
    expect(window.location.hash).toBe(`#T30?banco=${DELTA}&${FILTRO_DO_ERRO}&evolucao=6`);

    await u.click(screen.getByRole('button', { name: 'Ver a chamada de conta-1' }));
    expect(await screen.findByRole('heading', { name: 'Coletor › A chamada que falhou' })).toBeInTheDocument();
    expect(window.location.hash).toContain(`fluxoId=${encodeURIComponent(FLUXO.fluxoId)}`);
    const ficha = screen.getByLabelText('A chamada');
    expect(ficha).toHaveTextContent(`GET ${FALHA.ultimaFalha.chamada.url}`);
    expect(ficha).toHaveTextContent('Status500');
    expect(ficha).toHaveTextContent('3 na mesma URL antes de desistir (RN44)');
    expect(ficha).toHaveTextContent('corr-1');
    expect(ficha).toHaveTextContent('INTERNAL_ERROR');
    expect(screen.getByLabelText('Corpo da resposta')).toHaveTextContent('"detail": "Falha simulada"');
    expect(screen.getByLabelText('O fluxo')).toHaveTextContent('faltam 3 falhas para a quarentena');

    const trilha = screen.getByRole('navigation', { name: 'Trilha' });
    expect(trilha).toHaveTextContent('Saúde › Erros · Banco Delta › 500 · falha passageira em Transações da conta › A chamada que falhou');
    await u.click(within(trilha).getByRole('button', { name: '500 · falha passageira em Transações da conta' }));
    expect(window.location.hash).toBe(`#T30?banco=${DELTA}&${FILTRO_DO_ERRO}&evolucao=6`);
    expect(await screen.findByRole('table', { name: 'Fluxos com esse erro' })).toBeInTheDocument();
    await u.click(within(screen.getByRole('navigation', { name: 'Trilha' })).getByRole('button', { name: 'Erros · Banco Delta' }));
    expect(window.location.hash).toBe(`#T30?banco=${DELTA}`);
    expect(document.body.textContent).not.toMatch(/undefined|NaN/);
    expect(pedidos.some((p) => p.url.startsWith('/v1/coletor/erros/evolucao?') && p.url.endsWith('horas=6'))).toBe(true);
  }, 15_000);

  it('abre pelo link colado e, sem a agenda no menu, não mostra os fluxos', async () => {
    window.location.hash = `#T30?erros=1&${FILTRO_DO_ERRO}`;
    const eu = { ...EU_ENGENHARIA, menus: [{ codigo: 'coletor', nome: 'Coletor', telas: [{ codigo: 'T30', nome: 'Saúde', acoes: ['ver'] }] }] };
    bffFalso({ ...rotas, 'GET /v1/eu': { corpo: eu } });
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Coletor › 500 · falha passageira em Transações da conta' })).toBeInTheDocument();
    expect(await screen.findByText('A lista de fluxos é da Engenharia.')).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Fluxos com esse erro' })).toBeNull();
  });

  it('a coluna da última hora abre os erros do banco e o erro só de um banco abre já filtrado', async () => {
    bffFalso({ ...rotas, 'GET /v1/coletor/erros': { corpo: { ...ERROS, itens: [O500_DELTA] } } });
    render(<App />);
    const u = usuario();
    await u.click(await screen.findByText('Saúde'));
    await u.click(await screen.findByRole('button', { name: 'Erros da última hora no Banco Gama' }));
    expect(window.location.hash).toBe(`#T30?banco=${GAMA}`);
    await u.click(within(screen.getByRole('navigation', { name: 'Trilha' })).getByRole('button', { name: 'Saúde' }));
    await u.click(within(await screen.findByRole('article', { name: 'Coletas na última hora' })).getByRole('button', { name: 'Ver os erros' }));
    await u.click(await screen.findByRole('button', { name: 'Investigar 500 · falha passageira em Transações da conta' }));
    expect(window.location.hash).toBe(`#T30?banco=${DELTA}&${FILTRO_DO_ERRO}`);
  });

  it('mostra a chamada sem corpo, o fluxo sem falha e o erro do BFF', async () => {
    const semCorpo = { ...FALHA, ultimaFalha: { ...FALHA.ultimaFalha, chamada: { ...FALHA.ultimaFalha.chamada, status: null, timeout: true, corpo: null, motivoSemCorpo: 'sem_resposta', repeticoes: 0, duracaoMs: null, fapiRecebido: 'outro' } } };
    const id = encodeURIComponent(FLUXO.fluxoId);
    window.location.hash = `#T30?banco=${DELTA}&fluxoId=${id}`;
    bffFalso({ ...rotas, [`GET /v1/coletor/fluxos/falha?fluxoId=${id}`]: { corpo: semCorpo } });
    const { unmount } = render(<App />);
    const ficha = await screen.findByLabelText('A chamada');
    expect(ficha).toHaveTextContent('sem resposta em 15 s (timeout, 408 na PCM)');
    expect(ficha).toHaveTextContent('nenhuma');
    expect(ficha).toHaveTextContent('o banco devolveu outro');
    expect(screen.getByText('Não houve resposta do banco (timeout ou rede).')).toBeInTheDocument();
    unmount();

    window.location.hash = `#T30?banco=${DELTA}&fluxoId=${id}`;
    bffFalso({ ...rotas, [`GET /v1/coletor/fluxos/falha?fluxoId=${id}`]: { corpo: { ...FALHA, estado: 'em_quarentena', faltamParaQuarentena: null, ultimaFalha: null } } });
    const segunda = render(<App />);
    expect(await screen.findByText(/Este fluxo não tem falha guardada/)).toBeInTheDocument();
    expect(screen.getByLabelText('O fluxo')).toHaveTextContent('em quarentena: só volta por reativação');
    segunda.unmount();

    window.location.hash = `#T30?banco=${DELTA}&fluxoId=${id}`;
    bffFalso({ ...rotas, [`GET /v1/coletor/fluxos/falha?fluxoId=${id}`]: { corpo: { ...FALHA, ultimaFalha: { ...FALHA.ultimaFalha, chamada: null } } } });
    const terceira = render(<App />);
    expect(await screen.findByText(/terminou antes de chamar o banco/)).toBeInTheDocument();
    terceira.unmount();

    window.location.hash = `#T30?banco=${DELTA}&fluxoId=${id}`;
    bffFalso({ ...rotas, [`GET /v1/coletor/fluxos/falha?fluxoId=${id}`]: { status: 404, corpo: { title: 'O fluxo não existe.', status: 404 } } });
    render(<App />);
    expect(await screen.findByText('O fluxo não existe.')).toBeInTheDocument();
  });

  it('onde a base de transações do Coletor está desligada, diz que os erros não estão disponíveis', async () => {
    window.location.hash = '#T30?erros=1';
    const sem = { type: 'urn:backoffice:sem-erros-da-coleta', title: 'Os erros da coleta não estão disponíveis neste ambiente.', status: 503 };
    bffFalso({ ...rotas, 'GET /v1/coletor/erros': { status: 503, corpo: sem } });
    render(<App />);
    const aviso = await screen.findByRole('status', { name: 'Erros indisponíveis' });
    expect(aviso).toHaveTextContent('Os erros da coleta não estão disponíveis neste ambiente.');
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull();
  });

  it('o Coletor fora do ar ainda oferece tentar de novo', async () => {
    window.location.hash = '#T30?erros=1';
    bffFalso({ ...rotas, 'GET /v1/coletor/erros': { status: 503, corpo: { type: 'urn:backoffice:modulo-indisponivel', title: 'Não conseguimos carregar esta tela agora.', status: 503 } } });
    render(<App />);
    expect(await screen.findByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument();
  });

  it('sem erro na janela, diz que não houve', async () => {
    window.location.hash = '#T30?erros=1';
    bffFalso({ ...rotas, 'GET /v1/coletor/erros': { corpo: { ...ERROS, totais: totais(10, 0, 0), itens: [] } } });
    render(<App />);
    expect(await screen.findByText('Nenhuma coleta sem sucesso na última hora.')).toBeInTheDocument();
  });
});

const SERIE = { ...EVOLUCAO, itens: [
  { hora: horas[0], coletas: 5000, comFalha: 10, ocorrencias: 30 },
  { hora: horas[1], coletas: 5875, comFalha: 161, ocorrencias: 267 },
  { hora: horas[2], coletas: 1200, comFalha: 40, ocorrencias: 45 },
] };

describe('gráfico das coletas e dos erros por hora', () => {
  it('na Saúde, mostra as últimas 24 horas de todos os bancos em dois gráficos explicados, com a hora sob o ponteiro e a tabela', async () => {
    bffFalso({ ...rotas, 'GET /v1/coletor/erros/evolucao?horas=24': { corpo: SERIE } });
    window.location.hash = '#T30';
    render(<App />);
    const u = usuario();
    const grafico = await screen.findByRole('region', { name: 'Gráfico da coleta' });
    expect(within(grafico).getByRole('heading', { name: 'Coletas e erros por hora · últimas 24 horas' })).toBeInTheDocument();
    const volume = await within(grafico).findByRole('figure', { name: 'Quantas coletas o Coletor fez' });
    const problemas = within(grafico).getByRole('figure', { name: 'Quantas não trouxeram dado' });
    expect(within(volume).getByRole('img', { name: /Quantas coletas o Coletor fez, por hora, de 03\/12 às 17:00 a 03\/12 às 19:00/ })).toBeInTheDocument();
    expect(within(within(volume).getByRole('list')).getAllByRole('listitem').map((l) => l.textContent)).toEqual(['Coletas: todas as idas do Coletor aos bancos. Agora: 1.200']);
    const legenda = within(within(problemas).getByRole('list')).getAllByRole('listitem').map((l) => l.textContent);
    expect(legenda[0]).toMatch(/^Com erro: deram errado e contam para a quarentena .* Agora: 40$/);
    expect(legenda[1]).toMatch(/^Sem contar falha: não trouxeram dado, mas não é falha .* Agora: 5$/);
    expect(grafico).toHaveTextContent('19h (agora)');

    const linhas = within(within(grafico).getByRole('table', { name: 'Coletas e erros por hora, em tabela' })).getAllByRole('row');
    expect(within(linhas[2]!).getAllByRole('cell').map((c) => c.textContent)).toEqual(['03/12 às 18:00', '5.875', '161', '106']);

    within(problemas).getByRole('img').focus();
    await u.keyboard('{ArrowLeft}');
    expect(within(problemas).getByRole('status')).toHaveTextContent('03/12 às 19:00');
    await u.keyboard('{ArrowLeft}');
    expect(within(problemas).getByRole('status')).toHaveTextContent('03/12 às 18:00 161 com erro 106 sem contar falha');
    expect(within(problemas).getByRole('status')).toHaveTextContent('de 5.875 coletas');
    expect(within(volume).queryByRole('status')).not.toBeInTheDocument();
    await u.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}');
    expect(within(problemas).getByRole('status')).toHaveTextContent('03/12 às 19:00');
    await u.tab();
    expect(within(grafico).queryByRole('status')).not.toBeInTheDocument();
    within(volume).getByRole('img').focus();
    await u.keyboard('{ArrowRight}');
    expect(within(volume).getByRole('status')).toHaveTextContent('03/12 às 19:00 1.200 coletas');
  });

  it('no zoom de um banco, segue a janela dos erros e mostra 24 horas quando a janela é a última hora', async () => {
    const pedidos = bffFalso({
      ...rotas,
      [`GET /v1/coletor/erros/evolucao?transmissora=${DELTA}&horas=24`]: { corpo: SERIE },
      [`GET /v1/coletor/erros/evolucao?transmissora=${DELTA}&horas=6`]: { corpo: { ...SERIE, horas: 6 } },
      [`GET /v1/coletor/erros?transmissora=${DELTA}&horas=6`]: { corpo: ERROS_DELTA },
    });
    window.location.hash = `#T30?banco=${DELTA}`;
    render(<App />);
    const u = usuario();
    expect(await screen.findByRole('heading', { name: 'Coletas e erros por hora · últimas 24 horas' })).toBeInTheDocument();
    await u.click(within(screen.getByRole('group', { name: 'Janela dos erros' })).getByRole('button', { name: '6 h' }));
    expect(await screen.findByRole('heading', { name: 'Coletas e erros por hora · últimas 6 horas' })).toBeInTheDocument();
    expect(pedidos.some((p) => p.url === `/v1/coletor/erros/evolucao?transmissora=${DELTA}&horas=6`)).toBe(true);
  });

  it('em todos os bancos, o zoom não repete o gráfico da Saúde', async () => {
    bffFalso(rotas);
    window.location.hash = '#T30?erros=1';
    render(<App />);
    expect(await screen.findByRole('table', { name: 'Erros da coleta' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Gráfico da coleta' })).not.toBeInTheDocument();
  });

  it('sem coleta no período, diz que não houve, e com a base desligada, que os erros não estão disponíveis', async () => {
    bffFalso({ ...rotas, 'GET /v1/coletor/erros/evolucao?horas=24': { corpo: { ...SERIE, itens: [] } } });
    window.location.hash = '#T30';
    const { unmount } = render(<App />);
    expect(await screen.findByText('Nenhuma coleta no período.')).toBeInTheDocument();
    unmount();
    bffFalso({ ...rotas, 'GET /v1/coletor/erros/evolucao?horas=24': { status: 503, corpo: { type: 'urn:backoffice:sem-erros-da-coleta', title: 'Os erros da coleta não estão disponíveis neste ambiente.', status: 503 } } });
    render(<App />);
    expect(await screen.findByRole('status', { name: 'Erros indisponíveis' })).toBeInTheDocument();
  });
});

describe('gráficos da coleta recolhidos', () => {
  it('ficam depois da tabela, recolhem com o botão, não pedem a evolução recolhidos e lembram a escolha', async () => {
    window.localStorage.removeItem('portal.graficosDaColeta');
    const pedidos = bffFalso({ ...rotas, 'GET /v1/coletor/erros/evolucao?horas=24': { corpo: SERIE } });
    window.location.hash = '#T30';
    const { unmount } = render(<App />);
    const u = usuario();
    const tabela = await screen.findByRole('table', { name: 'Transmissoras' });
    const grafico = screen.getByRole('region', { name: 'Gráfico da coleta' });
    expect(tabela.compareDocumentPosition(grafico) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(await within(grafico).findByRole('figure', { name: 'Quantas coletas o Coletor fez' })).toBeInTheDocument();

    await u.click(within(grafico).getByRole('button', { name: 'Esconder os gráficos' }));
    expect(within(grafico).queryByRole('figure')).not.toBeInTheDocument();
    expect(within(grafico).getByRole('button', { name: 'Mostrar os gráficos' })).toHaveAttribute('aria-expanded', 'false');
    unmount();

    pedidos.length = 0;
    render(<App />);
    const recolhido = await screen.findByRole('region', { name: 'Gráfico da coleta' });
    expect(within(recolhido).getByRole('button', { name: 'Mostrar os gráficos' })).toBeInTheDocument();
    expect(pedidos.some((p) => p.url.startsWith('/v1/coletor/erros/evolucao'))).toBe(false);
    await u.click(within(recolhido).getByRole('button', { name: 'Mostrar os gráficos' }));
    expect(await within(recolhido).findByRole('figure', { name: 'Quantas não trouxeram dado' })).toBeInTheDocument();
    expect(window.localStorage.getItem('portal.graficosDaColeta')).toBe('abertos');
  });
});
