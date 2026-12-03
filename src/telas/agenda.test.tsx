import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../App';
import { EU_ENGENHARIA, SITUACAO, bffFalso } from '../testes/bffFalso';

const usuario = () => userEvent.setup();

const ALFA = 'aaaaaaaa-0000-4000-8000-000000000001';
const BETA = 'aaaaaaaa-0000-4000-8000-000000000002';
const GAMA = 'aaaaaaaa-0000-4000-8000-000000000003';

const contagem = { total: 0, ativos: 0, desligados: 0, emQuarentena: 0, bloqueados: 0, vencidos: 0 };

const SAUDE = {
  semaforo: 'amarelo',
  motivo: 'Banco Alfa com atraso',
  atualizadoEm: '2026-11-30T13:00:00.000Z',
  transmissoras: [
    { nome: 'Banco Alfa', organisationId: ALFA, cor: 'amarelo', vencidos: 42, atrasoMinutos: 12, coletasUltimaHora: 311, taxaDeErro: 0.0032, respostas429: 7 },
    { nome: 'Banco Beta', organisationId: BETA, cor: 'verde', vencidos: 0, coletasUltimaHora: 500, taxaDeErro: 0 },
  ],
  releitura: {
    ultima: { tipo: 'mudancas', inicio: '2026-11-30T12:58:00.000Z', fim: '2026-11-30T12:58:04.000Z', resultado: 'ok', lidos: 30, gravados: 3 },
    ultimaComSucessoEm: '2026-11-30T12:58:00.000Z',
  },
  alertasAbertos: [],
};

const RESUMO = {
  atualizadoEm: '2026-11-30T13:00:00.000Z',
  totais: { ...contagem, total: 1300, ativos: 1240, vencidos: 42 },
  itens: [
    { ...contagem, organisationId: ALFA, nome: 'Banco Alfa', ativa: true, total: 650, ativos: 600, vencidos: 42, atrasoMinutos: 12, ultimaColetaEm: '2026-11-30T12:59:00.000Z' },
    { ...contagem, organisationId: BETA, nome: 'Banco Beta', ativa: true, total: 650, ativos: 640, vencidos: 0, atrasoMinutos: null, ultimaColetaEm: '2026-11-30T12:50:00.000Z' },
  ],
};

const FATURA = {
  fluxoId: 'f1',
  transmissora: 'Banco Alfa',
  organisationId: ALFA,
  consentId: 'urn:c:1',
  resourceId: 'cartao-1',
  familia: 'cartao',
  fluxo: 'faturas',
  estado: 'ativo',
  motivo: null,
  periodicidade: 'P1M',
  dataCoberta: '2026-11-29',
  ultimaColetaEm: '2026-11-30T12:00:00.000Z',
  ultimoDesfecho: 'timeout',
  ultimoCodigoDeErro: null,
  falhasSeguidas: 2,
  proximoVencimento: '2026-11-30T12:50:00.000Z',
  atrasoMinutos: 10,
};

const TRANSACOES = {
  ...FATURA,
  fluxoId: 'f2',
  consentId: 'urn:c:2',
  resourceId: 'cartao-2',
  fluxo: 'transacoes',
  estado: 'em_quarentena',
  periodicidade: 'P6D',
  dataCoberta: null,
  ultimaColetaEm: null,
  ultimoDesfecho: 'sucesso',
  falhasSeguidas: 0,
  proximoVencimento: null,
  atrasoMinutos: null,
};

const AGENDA = '/v1/coletor/fluxos?ordem=proximaColeta';

const rotas = {
  'GET /v1/eu': { corpo: EU_ENGENHARIA },
  'GET /v1/situacao': { corpo: SITUACAO },
  'GET /v1/coletor/saude': { corpo: SAUDE },
  'GET /v1/coletor/fluxos/resumo': { corpo: RESUMO },
  [`GET ${AGENDA}`]: { corpo: { itens: [FATURA, TRANSACOES], proximoCursor: null } },
  [`GET ${AGENDA}&transmissora=${ALFA}`]: { corpo: { itens: [FATURA], proximoCursor: null } },
};

const linhaDe = (tabela: HTMLElement, nome: string) => within(tabela).getByRole('rowheader', { name: nome }).closest('tr')!;

describe('T30 saúde do Coletor com o resumo dos fluxos', () => {
  it('mostra a frase do topo, os cartões e a tabela por transmissora', async () => {
    bffFalso(rotas);
    render(<App />);
    await usuario().click(await screen.findByText('Saúde'));
    const tabela = await screen.findByRole('table', { name: 'Transmissoras' });
    expect(screen.getByText('atualizado às 10:00:00 · a cada 30 s')).toBeInTheDocument();
    const faixa = screen.getByRole('status', { name: 'Resumo da coleta' });
    expect(faixa).toHaveTextContent('1.240 fluxos ativos: 1.198 em dia, 42 atrasados. O mais atrasado está há 12 min, no Banco Alfa. Taxa de erro de 0,3% no Banco Alfa.');
    expect(faixa).toHaveClass('cor-fundo-amarelo');

    expect(screen.getByRole('article', { name: 'Em dia' })).toHaveTextContent('1.198de 1.240 fluxos ativos');
    expect(screen.getByRole('article', { name: 'Atrasados' })).toHaveTextContent('42');
    expect(screen.getByRole('article', { name: 'Coletas na última hora' })).toHaveTextContent('811810 deram certo · 1 com erro');
    expect(screen.getByRole('article', { name: 'Lista de consentimentos' })).toHaveTextContent('relida há 2 min3 novos');

    const titulos = within(tabela).getAllByRole('columnheader');
    expect(titulos.map((t) => t.textContent)).toEqual(['Transmissora', 'Situação', 'Fluxos ativos', 'Em dia', 'Atrasados', 'Última coleta', 'Na última hora']);
    expect(titulos.every((t) => (t.getAttribute('title') ?? '').length > 10)).toBe(true);
    const alfa = linhaDe(tabela, 'Banco Alfa');
    expect(within(alfa).getAllByRole('cell').map((c) => c.textContent)).toEqual(['!Atenção', '600', '558', '42 · 12 min', 'há 1 min', '310 ok · 1 erro']);
    const beta = linhaDe(tabela, 'Banco Beta');
    expect(within(beta).getAllByRole('cell').map((c) => c.textContent)).toEqual(['✓Em dia', '640', '640', '0', 'há 10 min', '500 ok · 0 erros']);
    expect(tabela.textContent).not.toMatch(/undefined|NaN/);

    await usuario().click(screen.getByText('Detalhes técnicos'));
    const detalhes = screen.getByRole('table', { name: 'Detalhes por transmissora' });
    expect(within(linhaDe(detalhes, 'Banco Alfa')).getAllByRole('cell')[4]).toHaveTextContent('7');
    expect(screen.getByText('Nenhum alerta aberto.')).toBeInTheDocument();
  });

  it('transmissora parada deixa a faixa vermelha', async () => {
    bffFalso({
      ...rotas,
      'GET /v1/coletor/saude': { corpo: { ...SAUDE, semaforo: 'vermelho', transmissoras: [{ nome: 'Banco Gama', organisationId: GAMA, cor: 'vermelho', vencidos: 4, atrasoMinutos: 90 }] } },
      'GET /v1/coletor/fluxos/resumo': {
        corpo: { ...RESUMO, totais: { ...contagem, total: 4, ativos: 4, vencidos: 4 }, itens: [{ ...contagem, organisationId: GAMA, nome: 'Banco Gama', total: 4, ativos: 4, vencidos: 4, atrasoMinutos: 90, ultimaColetaEm: null }] },
      },
    });
    render(<App />);
    await usuario().click(await screen.findByText('Saúde'));
    const tabela = await screen.findByRole('table', { name: 'Transmissoras' });
    const faixa = screen.getByRole('status', { name: 'Resumo da coleta' });
    expect(faixa).toHaveClass('cor-fundo-vermelho');
    expect(faixa).toHaveTextContent('4 fluxos ativos: 0 em dia, 4 atrasados. O mais atrasado está há 1 h 30 min, no Banco Gama. Parado: Banco Gama.');
    expect(within(linhaDe(tabela, 'Banco Gama')).getAllByRole('cell').map((c) => c.textContent)).toEqual(['✕Parado', '4', '0', '4 · 1 h 30 min', '—', '—']);
  });

  it('sem o resumo dos fluxos, mostra o que a saúde manda e esconde as colunas do resumo', async () => {
    bffFalso({
      ...rotas,
      'GET /v1/coletor/saude': { corpo: { ...SAUDE, releitura: { ...SAUDE.releitura, ultima: { ...SAUDE.releitura.ultima, resultado: 'falha', falha: 'a lista não respondeu' }, ultimaComSucessoEm: null } } },
      'GET /v1/coletor/fluxos/resumo': { status: 403, corpo: { type: 'urn:bff:sem-permissao', title: 'Seu perfil não pode ver isto.', status: 403 } },
    });
    render(<App />);
    await usuario().click(await screen.findByText('Saúde'));
    const tabela = await screen.findByRole('table', { name: 'Transmissoras' });
    expect(await screen.findByText(/O resumo dos fluxos não veio/)).toBeInTheDocument();
    expect(within(tabela).getAllByRole('columnheader').map((t) => t.textContent)).toEqual(['Transmissora', 'Situação', 'Atrasados', 'Na última hora']);
    expect(within(linhaDe(tabela, 'Banco Alfa')).getAllByRole('cell').map((c) => c.textContent)).toEqual(['!Atenção', '42 · 12 min', '310 ok · 1 erro']);
    expect(screen.getByRole('article', { name: 'Em dia' })).toHaveTextContent('—sem o resumo dos fluxos');
    expect(screen.getByRole('status', { name: 'Resumo da coleta' })).toHaveTextContent('42 fluxos atrasados. O mais atrasado está há 12 min, no Banco Alfa.');
    const lista = screen.getByRole('article', { name: 'Lista de consentimentos' });
    expect(lista).toHaveTextContent('falhou há 2 minNenhuma deu certo ainda.');
    expect(lista).toHaveClass('cor-fundo-vermelho');
    expect(document.body.textContent).not.toMatch(/undefined|NaN/);
  });

  it('os atrasados abrem a agenda filtrada pela transmissora e pelos atrasados', async () => {
    const pedidos = bffFalso({ ...rotas, [`GET ${AGENDA}&transmissora=${ALFA}&atrasados=true`]: { corpo: { itens: [FATURA], proximoCursor: null } } });
    render(<App />);
    const u = usuario();
    await u.click(await screen.findByText('Saúde'));
    await u.click(await screen.findByRole('button', { name: 'Agenda dos atrasados do Banco Alfa' }));
    expect(await screen.findByRole('heading', { name: 'Coletor › Agenda da coleta' })).toBeInTheDocument();
    expect(await screen.findByText('urn:c:1')).toBeInTheDocument();
    expect(screen.queryByText('urn:c:2')).toBeNull();
    expect(pedidos.some((p) => p.url === `${AGENDA}&transmissora=${ALFA}&atrasados=true`)).toBe(true);
    expect(window.location.hash).toBe(`#T34?transmissora=${ALFA}&atrasados=1`);
    expect(screen.getByLabelText('Transmissora')).toHaveValue(ALFA);
    expect(screen.getByRole('button', { name: 'Só atrasados' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('sem a T34 no menu, o nome da transmissora abre os erros e o atraso não é link', async () => {
    const eu = { ...EU_ENGENHARIA, menus: [{ codigo: 'coletor', nome: 'Coletor', telas: [{ codigo: 'T30', nome: 'Saúde', acoes: ['ver'] }] }] };
    bffFalso({ ...rotas, 'GET /v1/eu': { corpo: eu } });
    render(<App />);
    await usuario().click(await screen.findByText('Saúde'));
    const tabela = await screen.findByRole('table', { name: 'Transmissoras' });
    expect(within(tabela).getByRole('button', { name: 'Banco Alfa' })).toBeInTheDocument();
    expect(within(tabela).queryByRole('button', { name: /Agenda dos atrasados/ })).toBeNull();
  });
});

describe('T34 agenda da coleta', () => {
  it('mostra cada fluxo em palavras, ordenado pela próxima coleta', async () => {
    const pedidos = bffFalso(rotas);
    render(<App />);
    await usuario().click(await screen.findByText('Agenda da coleta'));
    expect(screen.getByText('O que o Coletor coleta de cada consentimento, quando coletou e quando coleta de novo.')).toBeInTheDocument();
    const tabela = await screen.findByRole('table', { name: 'Agenda da coleta' });
    const [, fatura, transacoes] = within(tabela).getAllByRole('row');
    expect(within(fatura!).getAllByRole('cell').map((c) => c.textContent)).toEqual([
      'Banco Alfaurn:c:1',
      'Faturas do cartãocartao-1',
      'todo mês',
      '30/11 às 09:00o banco não respondeu2ª falha seguida',
      '30/11 às 09:50atrasado 10 minnova tentativa',
      '29/11/2026',
    ]);
    expect(within(transacoes!).getAllByRole('cell').map((c) => c.textContent)).toEqual([
      'Banco Alfaurn:c:2',
      'Transações do cartãocartao-2',
      'a cada 6 dias',
      '—deu certo',
      '—parado até reativar',
      'nunca coletado',
    ]);
    expect(within(fatura!).getByText('atrasado 10 min')).toHaveClass('cor-vermelho');
    expect(within(fatura!).getByText('o banco não respondeu')).toHaveClass('cor-amarelo');
    expect(screen.getByText('Mostrando 2 fluxos · ordenados pela próxima coleta')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Carregar mais' })).toBeNull();
    expect(tabela.textContent).not.toMatch(/undefined|NaN/);
    expect(pedidos.filter((p) => p.url.startsWith('/v1/coletor/fluxos?')).every((p) => p.url.startsWith(AGENDA))).toBe(true);
  });

  it('os filtros montam o caminho certo', async () => {
    const pedidos = bffFalso({
      ...rotas,
      [`GET ${AGENDA}&familia=cartao`]: { corpo: { itens: [FATURA, TRANSACOES] } },
      [`GET ${AGENDA}&estado=ativo&familia=cartao`]: { corpo: { itens: [FATURA] } },
      [`GET ${AGENDA}&estado=ativo&familia=cartao&atrasados=true`]: { corpo: { itens: [] } },
      [`GET ${AGENDA}&estado=ativo&familia=cartao&atrasados=true&consentId=urn%3Ac%3A1`]: { corpo: { itens: [FATURA] } },
      [`GET ${AGENDA}&estado=ativo&familia=cartao&atrasados=true&resourceId=cartao-1`]: { corpo: { itens: [FATURA] } },
      [`GET ${AGENDA}&estado=ativo&transmissora=${BETA}&familia=cartao&atrasados=true&resourceId=cartao-1`]: { corpo: { itens: [] } },
    });
    render(<App />);
    const u = usuario();
    await u.click(await screen.findByText('Agenda da coleta'));
    await screen.findByText('urn:c:2');

    await u.selectOptions(screen.getByLabelText('Tipo de coleta'), 'Faturas do cartão');
    expect(await screen.findByText('Mostrando 1 fluxo · ordenados pela próxima coleta')).toBeInTheDocument();
    expect(screen.queryByText('urn:c:2')).toBeNull();

    await u.selectOptions(screen.getByLabelText('Situação'), 'ativo');
    await u.click(screen.getByRole('button', { name: 'Só atrasados' }));
    expect(screen.getByRole('button', { name: 'Só atrasados' })).toHaveAttribute('aria-pressed', 'true');
    expect(await screen.findByText('Nenhum fluxo com esses filtros.')).toBeInTheDocument();

    await u.type(screen.getByLabelText('Consentimento ou recurso'), 'urn:c:1');
    await u.click(screen.getByRole('button', { name: 'Buscar' }));
    expect(await screen.findByText('urn:c:1')).toBeInTheDocument();

    await u.clear(screen.getByLabelText('Consentimento ou recurso'));
    await u.type(screen.getByLabelText('Consentimento ou recurso'), 'cartao-1{Enter}');
    await u.selectOptions(screen.getByLabelText('Transmissora'), 'Banco Beta');
    expect(await screen.findByText('Nenhum fluxo com esses filtros.')).toBeInTheDocument();

    expect(pedidos.map((p) => p.url).filter((url) => url.startsWith('/v1/coletor/fluxos?'))).toEqual([
      AGENDA,
      `${AGENDA}&familia=cartao`,
      `${AGENDA}&estado=ativo&familia=cartao`,
      `${AGENDA}&estado=ativo&familia=cartao&atrasados=true`,
      `${AGENDA}&estado=ativo&familia=cartao&atrasados=true&consentId=urn%3Ac%3A1`,
      `${AGENDA}&estado=ativo&familia=cartao&atrasados=true&resourceId=cartao-1`,
      `${AGENDA}&estado=ativo&transmissora=${BETA}&familia=cartao&atrasados=true&resourceId=cartao-1`,
    ]);
  });

  it('carrega mais pelo cursor e mostra o erro da página seguinte', async () => {
    bffFalso({
      ...rotas,
      [`GET ${AGENDA}`]: { corpo: { itens: [FATURA], proximoCursor: 'c2' } },
      [`GET ${AGENDA}&cursor=c2`]: { corpo: { itens: [TRANSACOES], proximoCursor: 'c3' } },
      [`GET ${AGENDA}&cursor=c3`]: { status: 503, corpo: { title: 'O Coletor não respondeu.', status: 503 } },
    });
    render(<App />);
    const u = usuario();
    await u.click(await screen.findByText('Agenda da coleta'));
    expect(await screen.findByText('Mostrando 1 fluxo · ordenados pela próxima coleta')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Carregar mais' }));
    expect(await screen.findByText('Mostrando 2 fluxos · ordenados pela próxima coleta')).toBeInTheDocument();
    expect(screen.getByText('urn:c:1')).toBeInTheDocument();
    expect(screen.getByText('urn:c:2')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Carregar mais' }));
    expect(await screen.findByText('O Coletor não respondeu.')).toBeInTheDocument();
    expect(screen.getByText('urn:c:2')).toBeInTheDocument();
  });

  it('abre filtrada pelo endereço ao recarregar, mesmo sem o resumo', async () => {
    window.location.hash = `#T34?transmissora=${ALFA}`;
    const pedidos = bffFalso({ ...rotas, 'GET /v1/coletor/fluxos/resumo': { status: 503, corpo: { title: 'O Coletor não respondeu.', status: 503 } } });
    render(<App />);
    expect(await screen.findByText('urn:c:1')).toBeInTheDocument();
    expect(pedidos.some((p) => p.url === `${AGENDA}&transmissora=${ALFA}`)).toBe(true);
    expect(screen.getByLabelText('Transmissora')).toHaveValue(ALFA);
  });

  it('mostra o erro da lista', async () => {
    bffFalso({ ...rotas, [`GET ${AGENDA}`]: { status: 503, corpo: { title: 'O Coletor não respondeu.', status: 503 } } });
    render(<App />);
    await usuario().click(await screen.findByText('Agenda da coleta'));
    expect(await screen.findByText('O Coletor não respondeu.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument();
  });
});
