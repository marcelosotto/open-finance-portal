import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../App';
import { SITUACAO, bffFalso, type PedidoFeito } from '../testes/bffFalso';

const ALFA = '5a17c312-66de-4249-a161-e8939fa6b129';

const eu = (perfil: string, acoes: string[]) => ({
  usuario: { id: `${perfil}.teste`, nome: `${perfil}.teste` },
  perfis: [perfil],
  modoLocal: true,
  menus: [
    {
      codigo: 'coletor',
      nome: 'Coletor',
      telas: [
        { codigo: 'T32', nome: 'Configuração do Coletor', acoes },
        { codigo: 'T33', nome: 'Instituições e endpoints', acoes },
      ],
    },
  ],
});

function coletor(extra: Record<string, unknown> = {}) {
  let teto = 20;
  let ativa = true;
  return bffFalso({
    'GET /v1/eu': (p: PedidoFeito) => ({ corpo: p.cabecalhos['X-Perfil-Teste'] === 'atendimento' ? eu('atendimento', ['ver']) : eu('engenharia', ['ver', 'alterar']) }),
    'GET /v1/situacao': { corpo: SITUACAO },
    'GET /v1/configuracao/itens?modulo=coletor': () => ({
      corpo: {
        itens: [
          {
            chave: 'coletor.cota',
            nome: 'Cota da coleta',
            versao: `"${teto === 20 ? 1 : 2}"`,
            valor: { tetoDaColetaPct: teto, paradaPeloTotalPct: 70 },
            ultimaMudanca: teto === 20 ? null : { usuario: 'igor.teste', motivo: 'mais folga para a coleta', em: '2026-11-28T13:00:00.000Z' },
          },
          {
            chave: 'coletor.filtro-mqd',
            nome: 'Filtro do MQD na biblioteca',
            versao: '"1"',
            valor: { metodos: ['GET'], statusDe: 200, corpoNaoVazio: true },
          },
          {
            chave: 'coletor.fluxos',
            nome: 'Fluxos da coleta',
            versao: '"1"',
            valor: {
              ligados: [
                { familia: 'contas', fluxo: 'transacoes', periodicidade: 'P1D' },
                { familia: 'cartao', fluxo: 'faturas', periodicidade: 'P1M' },
              ],
              versoesDesligadas: [],
            },
          },
          { chave: `coletor.transmissoras.${ALFA}`, nome: 'Banco Alfa', versao: null, valor: { organisationId: ALFA, nome: 'Banco Alfa', ativa } },
        ],
      },
    }),
    'PUT /v1/configuracao/itens/coletor.cota': (p: PedidoFeito) => {
      teto = (p.corpo as { valor: { tetoDaColetaPct: number } }).valor.tetoDaColetaPct;
      return { corpo: { chave: 'coletor.cota', versao: '"2"', auditoriaId: 'a1' } };
    },
    'PUT /v1/configuracao/itens/coletor.fluxos': { corpo: { chave: 'coletor.fluxos', versao: '"2"', auditoriaId: 'a2' } },
    [`GET /v1/configuracao/itens/coletor.transmissoras.${ALFA}`]: () => ({
      corpo: { chave: `coletor.transmissoras.${ALFA}`, nome: 'Banco Alfa', versao: '"1"', valor: { organisationId: ALFA, nome: 'Banco Alfa', ativa } },
    }),
    [`PUT /v1/configuracao/itens/coletor.transmissoras.${ALFA}`]: (p: PedidoFeito) => {
      if (p.cabecalhos['If-Match'] !== '"1"') {
        return { status: 428, corpo: { title: 'Recarregue o item para ver o valor atual antes de mudar.', status: 428 } };
      }
      const valor = (p.corpo as { valor: { ativa?: boolean } }).valor;
      ativa = valor.ativa ?? ativa;
      return { corpo: { chave: `coletor.transmissoras.${ALFA}`, versao: '"2"', auditoriaId: 'a3' } };
    },
    'GET /v1/configuracao/auditoria?chave=coletor.cota&limite=20': {
      corpo: { itens: [{ id: 'h1', em: '2026-11-28T13:00:00.000Z', usuario: 'igor.teste', motivo: 'mais folga para a coleta', resultado: 'aplicada' }, { id: 'h2', em: '2026-11-28T12:00:00.000Z', usuario: 'livia.teste', motivo: 'teste recusado', resultado: 'recusada_pelo_modulo' }] },
    },
    'GET /v1/configuracao/auditoria?chave=coletor.filtro-mqd&limite=20': { corpo: { itens: [] } },
    'GET /v1/configuracao/auditoria?chave=coletor.fluxos&limite=20': { status: 503, corpo: { title: 'A auditoria não respondeu.', status: 503 } },
    'POST /v1/configuracao/colecoes/coletor.transmissoras': { status: 201, corpo: { chave: 'coletor.transmissoras.x', versao: '"1"', auditoriaId: 'a4' } },
    ...extra,
  });
}

async function entrar(perfil: 'atendimento' | 'engenharia', tela: string) {
  window.localStorage.setItem('portal.perfil', perfil);
  render(<App />);
  await userEvent.setup().click(await screen.findByText(tela));
}

describe('T32 configuração do Coletor', () => {
  it('abre em leitura e Engenharia muda a cota com If-Match e X-Motivo', async () => {
    const pedidos = coletor();
    await entrar('engenharia', 'Configuração do Coletor');
    const u = userEvent.setup();
    const cota = await screen.findByRole('table', { name: 'Valores de Cota da coleta' });
    expect(within(cota).getByText('20')).toBeInTheDocument();
    expect(screen.getAllByText(/sem mudança pelo portal/)).toHaveLength(3);

    await u.click(screen.getByRole('button', { name: 'Editar Cota da coleta' }));
    const form = screen.getByRole('form', { name: 'Editar Cota da coleta' });
    const teto = within(form).getByLabelText(/Teto da coleta/);
    await u.clear(teto);
    await u.type(teto, '25');
    expect(within(form).getByRole('button', { name: 'Salvar' })).toBeEnabled();
    await u.type(within(form).getByLabelText('Motivo da mudança'), 'mais folga para a coleta');
    await u.click(within(form).getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText(/última mudança: igor.teste/)).toBeInTheDocument();
    const put = pedidos.find((p) => p.metodo === 'PUT')!;
    expect(put.cabecalhos['If-Match']).toBe('"1"');
    expect(put.cabecalhos['X-Motivo']).toBe('mais%20folga%20para%20a%20coleta');
    expect(put.corpo).toEqual({ valor: { tetoDaColetaPct: 25, paradaPeloTotalPct: 70 } });
  });

  it('mostra o 412 e os campos do 422 com o formulário aberto', async () => {
    coletor({
      'PUT /v1/configuracao/itens/coletor.cota': {
        status: 422,
        corpo: {
          title: 'O Coletor recusou a mudança.',
          status: 422,
          detail: 'tetoDaColetaPct: o teto não pode passar da parada.',
          errors: [{ campo: 'valor.tetoDaColetaPct', mensagem: 'o teto não pode passar da parada.' }],
        },
      },
    });
    await entrar('engenharia', 'Configuração do Coletor');
    const u = userEvent.setup();
    await u.click(await screen.findByRole('button', { name: 'Editar Cota da coleta' }));
    const form = screen.getByRole('form', { name: 'Editar Cota da coleta' });
    await u.type(within(form).getByLabelText('Motivo da mudança'), 'teste de limite da tela');
    await u.click(within(form).getByRole('button', { name: 'Salvar' }));
    expect(await within(form).findByText('O Coletor recusou a mudança.')).toBeInTheDocument();
    expect(within(form).getByText('o teto não pode passar da parada.')).toBeInTheDocument();
    await u.click(within(form).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
  });

  it('caixas de marcar nos métodos e nos fluxos; o desmarcado sai', async () => {
    const pedidos = coletor();
    await entrar('engenharia', 'Configuração do Coletor');
    const u = userEvent.setup();
    await u.click(await screen.findByRole('button', { name: 'Editar Filtro do MQD na biblioteca' }));
    const filtro = screen.getByRole('form', { name: 'Editar Filtro do MQD na biblioteca' });
    await u.click(within(filtro).getByLabelText('POST'));
    await u.click(within(filtro).getByLabelText('GET'));
    await u.click(within(filtro).getByLabelText(/Só com corpo/));
    expect(within(filtro).getByLabelText('POST')).toBeChecked();
    expect(within(filtro).getByLabelText('GET')).not.toBeChecked();
    await u.click(within(filtro).getByRole('button', { name: 'Cancelar' }));

    await u.click(screen.getByRole('button', { name: 'Editar Fluxos da coleta' }));
    const fluxos = screen.getByRole('form', { name: 'Editar Fluxos da coleta' });
    await u.click(within(fluxos).getByLabelText('cartao · faturas (P1M)'));
    await u.type(within(fluxos).getByLabelText(/Versões desligadas/), 'contas:v1');
    await u.type(within(fluxos).getByLabelText('Motivo da mudança'), 'sem a coleta de faturas por enquanto');
    await u.click(within(fluxos).getByRole('button', { name: 'Salvar' }));
    await screen.findByRole('table', { name: 'Valores de Fluxos da coleta' });
    const put = pedidos.find((p) => p.url.endsWith('coletor.fluxos'))!;
    expect(put.corpo).toEqual({ valor: { ligados: [{ familia: 'contas', fluxo: 'transacoes', periodicidade: 'P1D' }], versoesDesligadas: ['contas:v1'] } });
  });

  it('só com ver (Atendimento), vê sem o Editar', async () => {
    coletor();
    await entrar('atendimento', 'Configuração do Coletor');
    expect(await screen.findByRole('table', { name: 'Valores de Cota da coleta' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Editar/ })).not.toBeInTheDocument();
  });

  it('erro ao carregar', async () => {
    coletor({ 'GET /v1/configuracao/itens?modulo=coletor': { status: 503, corpo: { title: 'O Coletor não respondeu.', status: 503 } } });
    await entrar('engenharia', 'Configuração do Coletor');
    expect(await screen.findByText('O Coletor não respondeu.')).toBeInTheDocument();
  });
});

describe('T32 histórico e antes e depois', () => {
  it('abre o histórico de cada seção', async () => {
    coletor();
    await entrar('atendimento', 'Configuração do Coletor');
    const u = userEvent.setup();
    await u.click(await screen.findByRole('button', { name: 'Histórico de Cota da coleta' }));
    const historico = await screen.findByRole('list', { name: 'Histórico de coletor.cota' });
    expect(within(historico).getByText(/igor.teste · mais folga para a coleta · aplicada/)).toBeInTheDocument();
    expect(within(historico).getByText(/livia.teste · teste recusado · recusada pelo módulo/)).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Histórico de Filtro do MQD na biblioteca' }));
    expect(await screen.findByText('Nenhuma mudança pelo portal.')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Histórico de Fluxos da coleta' }));
    expect(await screen.findByText('A auditoria não respondeu.')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Histórico de Cota da coleta' }));
    expect(screen.queryByRole('list', { name: 'Histórico de coletor.cota' })).toBeNull();
  });

  it('mostra o antes e o depois antes de salvar', async () => {
    coletor();
    await entrar('engenharia', 'Configuração do Coletor');
    const u = userEvent.setup();
    await u.click(await screen.findByRole('button', { name: 'Editar Cota da coleta' }));
    const formulario = screen.getByRole('form', { name: 'Editar Cota da coleta' });
    await u.click(within(formulario).getByRole('button', { name: 'Ver antes e depois' }));
    expect(within(formulario).getByText('Nada mudou ainda.')).toBeInTheDocument();
    const teto = within(formulario).getAllByRole('spinbutton')[0]!;
    await u.clear(teto);
    await u.type(teto, '25');
    const tabela = within(formulario).getByRole('table', { name: 'Antes e depois' });
    expect(within(tabela).getByText('20')).toBeInTheDocument();
    expect(within(tabela).getByText('25')).toBeInTheDocument();
  });
});

describe('T33 transmissoras', () => {
  it('lista, inativa e reativa com motivo', async () => {
    const pedidos = coletor();
    await entrar('engenharia', 'Instituições e endpoints');
    const u = userEvent.setup();
    const tabela = await screen.findByRole('table', { name: 'Transmissoras' });
    expect(within(tabela).getByText('5a17c312…b129')).toBeInTheDocument();
    expect(within(tabela).getByText('✓ ativa')).toBeInTheDocument();

    await u.click(screen.getByRole('button', { name: 'Inativar Banco Alfa' }));
    const painel = screen.getByRole('complementary', { name: 'Inativar Banco Alfa' });
    await u.type(within(painel).getByLabelText('Motivo da mudança'), 'instituição fora do ar');
    await u.click(within(painel).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText(/Mudança aplicada/)).toBeInTheDocument();
    expect(await within(tabela).findByText('? inativa')).toBeInTheDocument();
    const put = pedidos.find((p) => p.metodo === 'PUT')!;
    expect(put.corpo).toEqual({ valor: { ativa: false } });
    expect(put.cabecalhos['If-Match']).toBe('"1"');

    await u.click(screen.getByRole('button', { name: 'Reativar Banco Alfa' }));
    expect(screen.getByRole('complementary', { name: 'Reativar Banco Alfa' })).toBeInTheDocument();
  });

  it('edita o nome e cadastra uma nova', async () => {
    const pedidos = coletor();
    await entrar('engenharia', 'Instituições e endpoints');
    const u = userEvent.setup();
    await u.click(await screen.findByRole('button', { name: 'Editar Banco Alfa' }));
    const editar = screen.getByRole('complementary', { name: 'Editar Banco Alfa' });
    expect(within(editar).getByLabelText(/Nome/)).toHaveValue('Banco Alfa');
    await u.click(within(editar).getByRole('button', { name: 'Cancelar' }));

    await u.click(screen.getByRole('button', { name: '+ Nova transmissora' }));
    const nova = screen.getByRole('complementary', { name: 'Nova transmissora' });
    await u.type(within(nova).getByLabelText(/organisationId/), 'curto');
    await u.type(within(nova).getByLabelText(/Nome/), 'Banco Novo');
    await u.type(within(nova).getByLabelText('Motivo da mudança'), 'nova instituição na coleta');
    expect(within(nova).getByRole('button', { name: 'Salvar' })).toBeDisabled();
    await u.clear(within(nova).getByLabelText(/organisationId/));
    await u.type(within(nova).getByLabelText(/organisationId/), '0b1c2d3e-4f50-4617-8899-aabbccddeeff');
    await u.click(within(nova).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText(/Mudança aplicada/)).toBeInTheDocument();
    const post = pedidos.find((p) => p.metodo === 'POST')!;
    expect(post.corpo).toEqual({ valor: { organisationId: '0b1c2d3e-4f50-4617-8899-aabbccddeeff', nome: 'Banco Novo', ativa: true } });
  });

  it('mostra o 409 do Coletor', async () => {
    coletor({
      'POST /v1/configuracao/colecoes/coletor.transmissoras': { status: 409, corpo: { title: 'Já existe uma transmissora com esse organisationId.', status: 409 } },
    });
    await entrar('engenharia', 'Instituições e endpoints');
    const u = userEvent.setup();
    await u.click(await screen.findByRole('button', { name: '+ Nova transmissora' }));
    const nova = screen.getByRole('complementary', { name: 'Nova transmissora' });
    await u.type(within(nova).getByLabelText(/organisationId/), ALFA);
    await u.type(within(nova).getByLabelText(/Nome/), 'Banco Alfa');
    await u.type(within(nova).getByLabelText('Motivo da mudança'), 'cadastro repetido de teste');
    await u.click(within(nova).getByRole('button', { name: 'Salvar' }));
    expect(await within(nova).findByText('Já existe uma transmissora com esse organisationId.')).toBeInTheDocument();
  });

  it('só com ver (Atendimento), vê a lista sem ações', async () => {
    coletor();
    await entrar('atendimento', 'Instituições e endpoints');
    expect(await screen.findByRole('table', { name: 'Transmissoras' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Nova transmissora|Inativar/ })).not.toBeInTheDocument();
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'Ver Banco Alfa' }));
    const painel = screen.getByRole('complementary', { name: 'Ver Banco Alfa' });
    expect(within(painel).getByText(ALFA)).toBeInTheDocument();
    expect(within(painel).getByText('ativa')).toBeInTheDocument();
    await u.click(within(painel).getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('complementary')).toBeNull();
  });

  it('o painel lateral recebe o foco ao abrir e fecha com Esc', async () => {
    coletor();
    await entrar('atendimento', 'Instituições e endpoints');
    await screen.findByRole('table', { name: 'Transmissoras' });
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'Ver Banco Alfa' }));
    expect(screen.getByRole('complementary', { name: 'Ver Banco Alfa' })).toHaveFocus();
    await u.keyboard('{Escape}');
    expect(screen.queryByRole('complementary')).toBeNull();
  });

  it('erro ao carregar', async () => {
    coletor({ 'GET /v1/configuracao/itens?modulo=coletor': { status: 503, corpo: { title: 'O Coletor não respondeu.', status: 503 } } });
    await entrar('engenharia', 'Instituições e endpoints');
    expect(await screen.findByText('O Coletor não respondeu.')).toBeInTheDocument();
  });
});
