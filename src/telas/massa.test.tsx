import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../App';
import { SITUACAO, bffFalso, type PedidoFeito } from '../testes/bffFalso';

const eu = (perfil: string, acoes: string[]) => ({
  usuario: { id: `${perfil}.teste`, nome: `${perfil}.teste` },
  perfis: [perfil],
  modoLocal: true,
  menus: [
    {
      codigo: 'simulador',
      nome: 'Simulador',
      telas: [
        { codigo: 'T43', nome: 'Massa de dados', acoes },
        { codigo: 'T44', nome: 'Consentimentos do Simulador', acoes },
        { codigo: 'T45', nome: 'Receptoras do Simulador', acoes },
      ],
    },
  ],
});

const MASSA = {
  resumo: { clientes: 300, consentimentos: 600, recursos: 900, lotes: 1 },
  perfis: [{ nome: 'cliente-comum' }, { nome: 'sem-movimento' }],
  distribuicoes: [{ nome: 'padrao', distribuicao: { bancos: { 'banco-alfa': 100 }, perfis: { 'cliente-comum': 100 } } }],
  mundoVirtual: null,
};

const CONSENTIMENTOS = [
  { consentId: 'urn:c1', banco: 'banco-alfa', estado: 'AUTHORISED', permissoes: ['ACCOUNTS_READ'], recursos: [{ resourceId: 'r1', estado: 'AVAILABLE' }] },
  { consentId: 'urn:c2', banco: 'banco-alfa', estado: 'AWAITING_AUTHORISATION', permissoes: ['ACCOUNTS_READ'] },
];

function simulador(extra: Record<string, unknown> = {}) {
  return bffFalso({
    'GET /v1/eu': (p: PedidoFeito) => ({ corpo: p.cabecalhos['X-Perfil-Teste'] === 'atendimento' ? eu('atendimento', ['ver']) : eu('engenharia', ['ver', 'alterar']) }),
    'GET /v1/situacao': { corpo: SITUACAO },
    'GET /v1/simulador/massa': { corpo: MASSA },
    'GET /v1/simulador/bancos': { corpo: { itens: [{ endereco: 'banco-alfa', nome: 'Banco Alfa', situacao: 'ativa' }, { endereco: 'banco-gama', nome: 'Banco Gama', situacao: 'ativa' }] } },
    'POST /v1/simulador/massa/clientes/consultas': (p: PedidoFeito) => {
      const corpo = p.corpo as { documento?: string };
      return corpo.documento
        ? {
            corpo: {
              cliente: { documento: corpo.documento },
              recursos: [{ resourceId: 'r1', banco: 'banco-alfa', tipo: 'ACCOUNT', produto: 'contas', estado: 'AVAILABLE', perfil: 'cliente-comum', saldoInicial: 5000 }],
              consentimentos: CONSENTIMENTOS,
            },
          }
        : { corpo: { clientes: [{ documento: '95000000080', tipo: 'PF', nome: '[HML] Elisa Prado', natureza: 'persistido', loteId: 'lote-0' }] } };
    },
    'POST /v1/simulador/massa/clientes': { status: 201, corpo: { cliente: { documento: '95000000999' } } },
    'POST /v1/simulador/massa/clientes/produtos': { status: 201, corpo: {} },
    'GET /v1/simulador/massa/lotes': { corpo: { itens: [{ id: 'lote-0', quantidade: 300, processados: 120, situacao: 'em_andamento', consentimentos: 240, data: '2026-11-28T10:00:00.000Z' }] } },
    'POST /v1/simulador/massa/lotes': { status: 202, corpo: { id: 'lote-1' } },
    'POST /v1/simulador/massa/lotes/lote-0/cancelamento': { status: 202, corpo: {} },
    'PUT /v1/simulador/massa/distribuicoes/nova-dist': { corpo: {} },
    'DELETE /v1/simulador/massa/distribuicoes/padrao': { corpo: {} },
    'PUT /v1/simulador/massa/mundo-virtual': { corpo: { total: 500 } },
    'GET /v1/simulador/massa/historico': { corpo: { itens: [{ data: '2026-11-28T10:00:00.000Z', autor: 'igor.teste', acao: 'ajuste-gravado', mudancas: [{ campo: 'ajuste', depois: 'r1:2026-11-01:0' }] }] } },
    'POST /v1/simulador/massa/ajustes': { status: 201, corpo: {} },
    'POST /v1/simulador/massa/limpezas': (p: PedidoFeito) => ({ corpo: { clientes: 300, consentimentos: 600, recursos: 900, lotes: 1, confirmar: (p.corpo as { confirmar: boolean }).confirmar } }),
    'POST /v1/simulador/consentimentos/urn%3Ac1/revogacao': { corpo: {} },
    'POST /v1/simulador/consentimentos/urn%3Ac2/alcada/aprovacao': { corpo: {} },
    'POST /v1/simulador/consentimentos/opcoes': {
      corpo: { grupos: [{ nome: 'contas-saldos', permissoes: ['ACCOUNTS_READ', 'ACCOUNTS_BALANCES_READ'] }], receptoras: [{ organisationId: 'hml-p-receptora-padrao', nome: 'Instituição A' }] },
    },
    'POST /v1/simulador/consentimentos': { status: 201, corpo: { consentId: 'urn:c3' } },
    'PUT /v1/simulador/recursos/r1/estado': { corpo: {} },
    'GET /v1/simulador/consentimentos/urn%3Ac1': { corpo: { ...CONSENTIMENTOS[0], recursos: [{ resourceId: 'r1', tipo: 'ACCOUNT', estado: 'AVAILABLE' }] } },
    'GET /v1/simulador/receptoras': { corpo: { itens: [{ organisationId: 'hml-p-receptora-padrao', nome: 'Instituição A' }] } },
    'POST /v1/simulador/receptoras': { status: 201, corpo: { organisationId: 'hml-p-app', nome: 'App de testes', usuario: 'teste-ab12', senha: 'teste-senha-cd34', credencialDeTeste: true } },
    ...extra,
  });
}

async function entrar(perfil: 'atendimento' | 'engenharia', tela: string) {
  window.localStorage.setItem('portal.perfil', perfil);
  render(<App />);
  await userEvent.setup().click(await screen.findByText(tela));
}

const motivo = async (u: ReturnType<typeof userEvent.setup>, painel: HTMLElement, texto = 'massa para o teste de carga') =>
  u.type(within(painel).getByLabelText('Motivo da mudança'), texto);

describe('T43 massa de dados', () => {
  it('cliente avulso: sem a caixa, só o cliente; e as falhas do consentimento viram aviso', async () => {
    let opcoes: unknown = { status: 422, corpo: { title: 'O Simulador recusou o pedido.', status: 422, detail: 'cliente sem produto' } };
    let criar: unknown = { status: 422, corpo: { title: 'O Simulador recusou o pedido.', status: 422 } };
    const pedidos = simulador({ 'POST /v1/simulador/consentimentos/opcoes': () => opcoes, 'POST /v1/simulador/consentimentos': () => criar });
    await entrar('engenharia', 'Massa de dados');
    const u = userEvent.setup();
    const novo = async () => {
      await u.click(await screen.findByRole('button', { name: '+ Cliente avulso' }));
      return screen.getByRole('complementary', { name: 'Novo cliente avulso' });
    };
    let painel = await novo();
    await u.click(within(painel).getByLabelText(/Criar também um consentimento/));
    await u.click(within(painel).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Cliente criado: documento 95000000999.')).toBeInTheDocument();
    expect(pedidos.some((p) => p.url.startsWith('/v1/simulador/consentimentos'))).toBe(false);

    const falha = async (texto: string) => {
      painel = await novo();
      if (!within(painel).getByLabelText(/Criar também um consentimento/).matches(':checked')) await u.click(within(painel).getByLabelText(/Criar também um consentimento/));
      await u.click(within(painel).getByRole('button', { name: 'Salvar' }));
      expect(await screen.findByText(`Cliente criado: documento 95000000999. O consentimento não foi criado (${texto}); crie pela página do cliente.`)).toBeInTheDocument();
    };
    await falha('cliente sem produto');
    opcoes = { corpo: { grupos: [], receptoras: [{ organisationId: 'r', nome: 'R' }] } };
    await falha('o banco não oferece permissões para os produtos do cliente');
    opcoes = { corpo: { grupos: [{ nome: 'contas-saldos', permissoes: ['ACCOUNTS_READ'] }], receptoras: [] } };
    await falha('não há receptora cadastrada');
    opcoes = {
      corpo: {
        grupos: [
          { nome: 'contas-saldos', permissoes: ['ACCOUNTS_READ'] },
          { nome: 'cartoes-faturas', permissoes: ['CREDIT_CARDS_ACCOUNTS_READ'] },
        ],
        receptoras: [{ organisationId: 'r', nome: 'R' }],
      },
    };
    await falha('O Simulador recusou o pedido.');
    criar = { status: 201, corpo: {} };
    painel = await novo();
    await u.click(within(painel).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Cliente criado: documento 95000000999. Consentimento criado.')).toBeInTheDocument();
    // O cliente só tem conta no banco: o consentimento não pede as permissões de cartão.
    expect(pedidos.filter((p) => p.url === '/v1/simulador/consentimentos').at(-1)!.corpo).toMatchObject({ permissoes: ['ACCOUNTS_READ'] });
  });

  it('resumo, clientes e cliente avulso com motivo', async () => {
    const pedidos = simulador();
    await entrar('engenharia', 'Massa de dados');
    const u = userEvent.setup();
    expect(await screen.findByLabelText('Resumo da massa')).toHaveTextContent('300 clientes');
    expect(screen.getByLabelText('Resumo da massa')).toHaveTextContent('ainda não definido');
    expect(await screen.findByRole('table', { name: 'Clientes fictícios' })).toHaveTextContent('95000000080');

    await u.click(screen.getByRole('button', { name: '+ Cliente avulso' }));
    const painel = screen.getByRole('complementary', { name: 'Novo cliente avulso' });
    await u.selectOptions(within(painel).getByLabelText(/Tipo/), 'PJ');
    await u.selectOptions(within(painel).getByLabelText(/Perfil de dados/), 'sem-movimento');
    await motivo(u, painel);
    await u.click(within(painel).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Cliente criado: documento 95000000999. Consentimento criado: urn:c3.')).toBeInTheDocument();
    const criar = pedidos.find((p) => p.url === '/v1/simulador/massa/clientes')!;
    expect(criar.corpo).toEqual({ tipo: 'PJ', bancos: ['banco-alfa'], perfil: 'sem-movimento' });
    expect(criar.cabecalhos['X-Motivo']).toBe('massa%20para%20o%20teste%20de%20carga');
    const consentimento = pedidos.find((p) => p.url === '/v1/simulador/consentimentos')!;
    expect(consentimento.corpo).toEqual({
      cliente: '95000000999',
      banco: 'banco-alfa',
      receptora: 'hml-p-receptora-padrao',
      permissoes: ['ACCOUNTS_READ', 'ACCOUNTS_BALANCES_READ'],
      prazoMeses: 12,
    });
    expect(consentimento.cabecalhos['X-Motivo']).toBe('massa%20para%20o%20teste%20de%20carga');

    await u.click(screen.getByRole('button', { name: 'Ver 95000000080' }));
    expect(await screen.findByRole('button', { name: '+ Novo consentimento' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Adicionar produto/ })).not.toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: '‹ Voltar para a lista de clientes' }));
    await u.selectOptions(screen.getByLabelText('Banco'), 'banco-gama');
  });

  it('clientes: filtro por lote, sozinho e junto com o banco', async () => {
    const pedidos = simulador({
      'POST /v1/simulador/massa/clientes/consultas': (p: PedidoFeito) => {
        const corpo = p.corpo as { lote?: string; banco?: string };
        if (corpo.lote === 'lote-0' && corpo.banco === 'banco-gama') return { corpo: { clientes: [], temMais: false } };
        return {
          corpo: {
            clientes: [{ documento: corpo.lote ? '95000000123' : '95000000080', tipo: 'PF', nome: '[HML] Elisa Prado', natureza: 'persistido', loteId: corpo.lote ?? null }],
            temMais: false,
          },
        };
      },
    });
    await entrar('atendimento', 'Massa de dados');
    const u = userEvent.setup();
    expect(await screen.findByRole('table', { name: 'Clientes fictícios' })).toHaveTextContent('95000000080');
    const lote = screen.getByLabelText('Lote');
    expect(within(lote).getByRole('option', { name: /^lote-0 · 300 clientes/ })).toBeInTheDocument();

    await u.selectOptions(lote, 'lote-0');
    expect(await screen.findByText('95000000123')).toBeInTheDocument();
    expect(pedidos.filter((p) => p.url.endsWith('/consultas')).at(-1)!.corpo).toEqual({ lote: 'lote-0', inicio: 0, quantidade: 50 });

    await u.selectOptions(screen.getByLabelText('Banco'), 'banco-gama');
    expect(await screen.findByText('Este lote não tem clientes neste banco.')).toBeInTheDocument();
    expect(pedidos.filter((p) => p.url.endsWith('/consultas')).at(-1)!.corpo).toEqual({ banco: 'banco-gama', lote: 'lote-0', inicio: 0, quantidade: 50 });

    await u.selectOptions(screen.getByLabelText('Lote'), '');
    expect(pedidos.filter((p) => p.url.endsWith('/consultas')).at(-1)!.corpo).toEqual({ banco: 'banco-gama', inicio: 0, quantidade: 50 });
  });

  it('clientes: páginas, Ver agrupado por banco, e busca por documento', async () => {
    const pagina = (inicio: number) => ({
      clientes: [{ documento: `9500000${String(inicio).padStart(4, '0')}`, tipo: 'PF', nome: `[HML] Cliente ${inicio}`, natureza: 'persistido', loteId: 'lote-0' }],
      temMais: inicio === 0,
    });
    const pedidos = simulador({
      'POST /v1/simulador/massa/clientes/consultas': (p: PedidoFeito) => {
        const corpo = p.corpo as { documento?: string; inicio?: number };
        if (corpo.documento === '000') return { status: 404, corpo: { title: 'Não encontramos este item.', status: 404 } };
        if (corpo.documento) {
          return {
            corpo: {
              cliente: { documento: corpo.documento, tipo: 'PF', nome: '[HML] Elisa Prado', natureza: 'persistido', loteId: 'lote-0' },
              recursos: [{ resourceId: 'r1', banco: 'banco-alfa', tipo: 'ACCOUNT', produto: 'contas', estado: 'AVAILABLE', perfil: 'cliente-comum', saldoInicial: 5000 }],
              consentimentos: [CONSENTIMENTOS[0]],
            },
          };
        }
        return { corpo: pagina(corpo.inicio ?? 0) };
      },
    });
    await entrar('atendimento', 'Massa de dados');
    const u = userEvent.setup();
    expect(await screen.findByRole('table', { name: 'Clientes fictícios' })).toHaveTextContent('95000000000');
    const paginas = screen.getByRole('navigation', { name: 'Páginas de clientes' });
    expect(paginas).toHaveTextContent('1 a 1');
    expect(within(paginas).getByRole('button', { name: '‹ Anterior' })).toBeDisabled();
    await u.click(within(paginas).getByRole('button', { name: 'Próxima ›' }));
    expect(await screen.findByText('95000000050')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Páginas de clientes' })).toHaveTextContent('51 a 51');
    expect(pedidos.filter((p) => p.url.endsWith('/consultas')).at(-1)!.corpo).toEqual({ inicio: 50, quantidade: 50 });
    expect(screen.getByRole('button', { name: 'Próxima ›' })).toBeDisabled();
    await u.click(screen.getByRole('button', { name: '‹ Anterior' }));
    expect(await screen.findByText('95000000000')).toBeInTheDocument();

    expect(screen.getByRole('tab', { name: 'Clientes' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('button', { name: /Adicionar produto/ })).not.toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Ver 95000000000' }));
    const ver = await screen.findByRole('region', { name: 'Cliente 95000000000' });
    const alfa = await within(ver).findByRole('region', { name: 'No Banco Alfa' });
    expect(within(alfa).getByRole('table', { name: 'Produtos no Banco Alfa' })).toHaveTextContent('R$');
    expect(within(alfa).getByRole('list', { name: 'Consentimentos no Banco Alfa' })).toHaveTextContent('urn:c1');
    expect(within(ver).queryByRole('button', { name: /Adicionar produto|Novo consentimento/ })).not.toBeInTheDocument();
    await u.click(within(ver).getByRole('button', { name: '‹ Voltar para a lista de clientes' }));
    expect(screen.getByRole('table', { name: 'Clientes fictícios' })).toHaveTextContent('95000000000');

    await u.type(screen.getByLabelText('Documento fictício'), '000');
    await u.click(screen.getByRole('button', { name: 'Buscar cliente' }));
    expect(await screen.findByText('Não encontramos este item.')).toBeInTheDocument();
  });

  it('novo consentimento cria os produtos no banco escolhido e leva só eles', async () => {
    const recursos: { resourceId: string; banco: string; tipo: string; produto: string }[] = [
      { resourceId: 'velha', banco: 'banco-gama', tipo: 'ACCOUNT', produto: 'contas' },
    ];
    const TIPOS: Record<string, string> = { contas: 'ACCOUNT', cartoes: 'CREDIT_CARD_ACCOUNT', emprestimos: 'LOAN' };
    const pedidos = simulador({
      'POST /v1/simulador/massa/clientes/consultas': (p: PedidoFeito) => {
        const corpo = p.corpo as { documento?: string };
        return corpo.documento
          ? { corpo: { cliente: { documento: corpo.documento, natureza: 'persistido' }, recursos } }
          : { corpo: { clientes: [{ documento: '95000000080', tipo: 'PF', nome: '[HML] Elisa Prado', natureza: 'persistido' }] } };
      },
      'POST /v1/simulador/massa/clientes/produtos': (p: PedidoFeito) => {
        const { banco, produto } = p.corpo as { banco: string; produto: string };
        recursos.push({ resourceId: `nova-${produto}`, banco, tipo: TIPOS[produto]!, produto });
        return { status: 201, corpo: {} };
      },
      'POST /v1/simulador/consentimentos/opcoes': {
        corpo: {
          grupos: [
            { nome: 'cadastro-identificacao', permissoes: ['CUSTOMERS_PERSONAL_IDENTIFICATIONS_READ'] },
            { nome: 'contas-saldos', permissoes: ['ACCOUNTS_READ', 'ACCOUNTS_BALANCES_READ'] },
            { nome: 'cartoes-faturas', permissoes: ['CREDIT_CARDS_ACCOUNTS_READ', 'CREDIT_CARDS_ACCOUNTS_BILLS_READ'] },
            { nome: 'operacoes-de-credito', permissoes: ['LOANS_READ'] },
          ],
          receptoras: [{ organisationId: 'hml-p-receptora-padrao', nome: 'Instituição A' }],
        },
      },
    });
    await entrar('engenharia', 'Massa de dados');
    const u = userEvent.setup();
    await screen.findByRole('table', { name: 'Clientes fictícios' });
    await u.type(screen.getByLabelText('Documento fictício'), '95000000080');
    await u.click(screen.getByRole('button', { name: 'Buscar cliente' }));
    const ver = await screen.findByRole('region', { name: 'Cliente 95000000080' });
    await within(ver).findByRole('region', { name: 'No Banco Gama' });
    await u.click(within(ver).getByRole('button', { name: '+ Novo consentimento' }));
    const novo = screen.getByRole('complementary', { name: 'Novo consentimento' });
    await u.selectOptions(within(novo).getByLabelText(/Banco/), 'banco-gama');
    expect(await within(novo).findByLabelText('cadastro-identificacao')).toBeChecked();
    expect(within(novo).getByLabelText('contas-saldos')).not.toBeChecked();
    expect(within(novo).getByRole('button', { name: 'Criar consentimento' })).toBeDisabled();
    expect(within(novo).getByText('Marque ao menos um produto para criar o consentimento.')).toBeInTheDocument();
    await u.click(await within(novo).findByLabelText('Contas (já tem)'));
    await u.click(within(novo).getByLabelText('Cartão de crédito'));
    await u.click(within(novo).getByLabelText('Empréstimos'));
    await u.click(within(novo).getByLabelText('Empréstimos'));
    expect(within(novo).getByLabelText('contas-saldos')).toBeChecked();
    expect(within(novo).getByLabelText('cartoes-faturas')).toBeChecked();
    expect(within(novo).getByLabelText('operacoes-de-credito')).not.toBeChecked();
    await u.click(within(novo).getByRole('button', { name: 'Criar consentimento' }));
    expect(await screen.findByText('Consentimento criado: urn:c3, com 2 produtos (1 que o cliente já tinha).')).toBeInTheDocument();
    expect(pedidos.filter((p) => p.url.endsWith('/produtos')).map((p) => p.corpo)).toEqual([{ documento: '95000000080', banco: 'banco-gama', produto: 'cartoes' }]);
    const enviado = pedidos.find((p) => p.url === '/v1/simulador/consentimentos')!;
    expect(enviado.corpo).toEqual({
      cliente: '95000000080',
      banco: 'banco-gama',
      receptora: 'hml-p-receptora-padrao',
      permissoes: ['CUSTOMERS_PERSONAL_IDENTIFICATIONS_READ', 'ACCOUNTS_READ', 'ACCOUNTS_BALANCES_READ', 'CREDIT_CARDS_ACCOUNTS_READ', 'CREDIT_CARDS_ACCOUNTS_BILLS_READ'],
      contas: ['velha'],
      cartoes: ['nova-cartoes'],
      prazoMeses: 12,
    });
    expect(decodeURIComponent(enviado.cabecalhos['X-Motivo']!)).toBe('Mudança de teste feita pelo portal, sem motivo informado.');
  });

  it('novo consentimento: produto recusado, consentimento recusado e o Salvar de novo', async () => {
    let consentimento: unknown = { status: 422, corpo: { title: 'O Simulador recusou o pedido.', status: 422, detail: 'receptora inexistente' } };
    let leituraFalha = false;
    const recursos: { resourceId: string; banco: string; tipo: string; produto: string }[] = [];
    const pedidos = simulador({
      'POST /v1/simulador/massa/clientes/consultas': (p: PedidoFeito) => {
        const corpo = p.corpo as { documento?: string };
        if (corpo.documento && leituraFalha) return { status: 503, corpo: { title: 'O Simulador não respondeu.', status: 503 } };
        return corpo.documento
          ? { corpo: { cliente: { documento: corpo.documento, natureza: 'persistido' }, recursos: [...recursos] } }
          : { corpo: { clientes: [{ documento: '95000000080', tipo: 'PF', natureza: 'persistido' }] } };
      },
      'POST /v1/simulador/massa/clientes/produtos': (p: PedidoFeito) => {
        const { banco, produto } = p.corpo as { banco: string; produto: string };
        if (produto === 'cambio') return { status: 422, corpo: { title: 'O Simulador recusou o pedido.', status: 422, detail: 'o banco não oferece câmbio' } };
        recursos.push({ resourceId: `nova-${produto}`, banco, tipo: 'ACCOUNT', produto });
        return { status: 201, corpo: {} };
      },
      'POST /v1/simulador/consentimentos': () => consentimento,
    });
    await entrar('engenharia', 'Massa de dados');
    const u = userEvent.setup();
    await u.click(await screen.findByRole('button', { name: 'Ver 95000000080' }));
    await u.click(await screen.findByRole('button', { name: '+ Novo consentimento' }));
    const novo = screen.getByRole('complementary', { name: 'Novo consentimento' });
    await u.click(await within(novo).findByLabelText('Contas'));
    await u.click(within(novo).getByLabelText('Câmbio'));
    await u.click(within(novo).getByRole('button', { name: 'Criar consentimento' }));
    expect(await within(novo).findByText('o banco não oferece câmbio')).toBeInTheDocument();
    expect(within(novo).getByText(/Já separados para este consentimento: contas/)).toBeInTheDocument();
    expect(within(novo).getByLabelText('Contas')).not.toBeChecked();
    expect(within(novo).getByLabelText('Câmbio')).toBeChecked();
    expect(within(novo).getByLabelText(/Banco/)).toBeDisabled();

    await u.click(within(novo).getByLabelText('Câmbio'));
    await u.click(within(novo).getByRole('button', { name: 'Criar consentimento' }));
    expect(await within(novo).findByText('receptora inexistente')).toBeInTheDocument();
    consentimento = { status: 201, corpo: {} };
    await u.click(within(novo).getByRole('button', { name: 'Criar consentimento' }));
    expect(await screen.findByText('Consentimento criado, com 1 produto.')).toBeInTheDocument();
    expect(pedidos.filter((p) => p.url.endsWith('/produtos'))).toHaveLength(2);
    expect(pedidos.filter((p) => p.url === '/v1/simulador/consentimentos').map((p) => (p.corpo as { contas?: string[] }).contas)).toEqual([
      ['nova-contas'],
      ['nova-contas'],
    ]);

    leituraFalha = true;
    await u.click(screen.getByRole('button', { name: '+ Novo consentimento' }));
    const outro = screen.getByRole('complementary', { name: 'Novo consentimento' });
    await u.click(await within(outro).findByLabelText('Contas'));
    await u.click(within(outro).getByRole('button', { name: 'Criar consentimento' }));
    expect(await within(outro).findByText('O Simulador não respondeu.')).toBeInTheDocument();
  });

  it('lotes: divide o novo lote entre os perfis de dados, fechando 100%', async () => {
    const pedidos = simulador();
    await entrar('engenharia', 'Massa de dados');
    const u = userEvent.setup();
    await u.click(await screen.findByRole('tab', { name: 'Lotes' }));
    await u.click(await screen.findByRole('button', { name: '+ Novo lote' }));
    const painel = screen.getByRole('complementary', { name: 'Novo lote' });
    const pesos = within(painel).getByRole('group', { name: /Por perfil de dados/ });
    expect(pesos).toHaveTextContent('total 100%');
    await u.clear(within(pesos).getByLabelText('cliente-comum'));
    await u.type(within(pesos).getByLabelText('cliente-comum'), '60');
    await motivo(u, painel);
    expect(pesos).toHaveTextContent('precisa fechar 100%');
    expect(within(painel).getByRole('button', { name: 'Salvar' })).toBeDisabled();
    await u.clear(within(pesos).getByLabelText('sem-movimento'));
    await u.type(within(pesos).getByLabelText('sem-movimento'), '40');
    await u.click(within(painel).getByRole('button', { name: 'Salvar' }));
    await screen.findByText(/Lote lote-1 criado/);
    expect(pedidos.find((p) => p.url === '/v1/simulador/massa/lotes' && p.metodo === 'POST')!.corpo).toMatchObject({
      distribuicao: { perfis: { 'cliente-comum': 60, 'sem-movimento': 40 } },
    });

    await u.click(screen.getByRole('button', { name: '+ Novo lote' }));
    const outro = screen.getByRole('complementary', { name: 'Novo lote' });
    await u.selectOptions(within(outro).getByLabelText(/Distribuição/), 'padrao');
    expect(within(outro).queryByRole('group', { name: /Por perfil de dados/ })).not.toBeInTheDocument();
  });

  it('lotes: novo lote igual entre os bancos e cancelar', async () => {
    const pedidos = simulador();
    await entrar('engenharia', 'Massa de dados');
    const u = userEvent.setup();
    await u.click(await screen.findByRole('tab', { name: 'Lotes' }));
    expect(await screen.findByRole('table', { name: 'Lotes' })).toHaveTextContent('Em andamento (120/300)');
    await u.click(screen.getByRole('button', { name: '+ Novo lote' }));
    const painel = screen.getByRole('complementary', { name: 'Novo lote' });
    await u.clear(within(painel).getByLabelText(/Quantidade/));
    await u.type(within(painel).getByLabelText(/Quantidade/), '50');
    await u.type(within(painel).getByLabelText(/Semente/), '7');
    await motivo(u, painel);
    await u.click(within(painel).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText(/Lote lote-1 criado/)).toBeInTheDocument();
    expect(pedidos.find((p) => p.url === '/v1/simulador/massa/lotes' && p.metodo === 'POST')!.corpo).toEqual({
      quantidade: 50,
      consentimentosPorCliente: 1,
      semente: 7,
      distribuicao: { bancos: { 'banco-alfa': 50, 'banco-gama': 50 }, perfis: { 'cliente-comum': 100 } },
    });

    await u.click(screen.getByRole('button', { name: '+ Novo lote' }));
    const outro = screen.getByRole('complementary', { name: 'Novo lote' });
    await u.selectOptions(within(outro).getByLabelText(/Distribuição/), 'padrao');
    await motivo(u, outro);
    await u.click(within(outro).getByRole('button', { name: 'Salvar' }));
    await screen.findByText(/Lote lote-1 criado/);
    expect(pedidos.filter((p) => p.url === '/v1/simulador/massa/lotes' && p.metodo === 'POST')[1]!.corpo).toMatchObject({ distribuicaoNome: 'padrao' });

    await u.click(screen.getByRole('button', { name: 'Cancelar lote-0' }));
    const cancelar = screen.getByRole('complementary', { name: 'Cancelar lote-0' });
    await motivo(u, cancelar, 'lote grande demais');
    await u.click(within(cancelar).getByRole('button', { name: 'Cancelar o lote' }));
    expect(await screen.findByText('Lote lote-0 cancelado.')).toBeInTheDocument();
  });

  it('distribuições: nova com o total na hora e apagar', async () => {
    const pedidos = simulador();
    await entrar('engenharia', 'Massa de dados');
    const u = userEvent.setup();
    await u.click(await screen.findByRole('tab', { name: 'Distribuições' }));
    expect(screen.getByRole('table', { name: 'Distribuições' })).toHaveTextContent('banco-alfa 100%');
    await u.click(screen.getByRole('button', { name: '+ Nova distribuição' }));
    const painel = screen.getByRole('complementary', { name: 'Nova distribuição' });
    await u.type(within(painel).getByLabelText(/Nome/), 'nova-dist');
    const alfa = within(painel).getByLabelText('banco-alfa');
    await u.clear(alfa);
    await u.type(alfa, '10');
    expect(within(painel).getByText(/precisa fechar 100%/)).toBeInTheDocument();
    await u.clear(alfa);
    await u.type(alfa, '50');
    await motivo(u, painel);
    await u.click(within(painel).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Distribuição nova-dist salva.')).toBeInTheDocument();
    expect(pedidos.find((p) => p.metodo === 'PUT')!.corpo).toEqual({ bancos: { 'banco-alfa': 50, 'banco-gama': 50 }, perfis: { 'cliente-comum': 50, 'sem-movimento': 50 } });

    await u.click(await screen.findByRole('tab', { name: 'Distribuições' }));
    await u.click(screen.getByRole('button', { name: 'Editar padrao' }));
    expect(screen.getByRole('complementary', { name: 'Editar padrao' })).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Apagar padrao' }));
    const apagar = screen.getByRole('complementary', { name: 'Apagar padrao' });
    await motivo(u, apagar, 'distribuição antiga');
    await u.click(within(apagar).getByRole('button', { name: 'Apagar' }));
    expect(await screen.findByText('Distribuição padrao apagada.')).toBeInTheDocument();
  });

  it('mundo virtual, ajustes e limpeza com prévia', async () => {
    const pedidos = simulador();
    await entrar('engenharia', 'Massa de dados');
    const u = userEvent.setup();
    await u.click(await screen.findByRole('tab', { name: 'Mundo virtual' }));
    expect(screen.getByText('O mundo virtual ainda não foi definido.')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Redefinir mundo virtual' }));
    const mundo = screen.getByRole('complementary', { name: 'Redefinir mundo virtual' });
    await motivo(u, mundo);
    expect(within(mundo).getByRole('button', { name: 'Redefinir' })).toBeDisabled();
    await u.type(within(mundo).getByLabelText(/Semente/), '3');
    await u.click(within(mundo).getByLabelText(/Entendi/));
    await u.click(within(mundo).getByRole('button', { name: 'Redefinir' }));
    expect(await screen.findByText('Mundo virtual redefinido.')).toBeInTheDocument();
    expect(pedidos.find((p) => p.url.endsWith('mundo-virtual'))!.corpo).toEqual({ total: 1000, distribuicaoNome: 'padrao', semente: 3, confirmar: true });

    await u.click(await screen.findByRole('tab', { name: 'Ajustes' }));
    expect(await screen.findByRole('table', { name: 'Ajustes' })).toHaveTextContent('r1:2026-11-01:0');
    await u.click(screen.getByRole('button', { name: '+ Novo ajuste' }));
    const ajuste = screen.getByRole('complementary', { name: 'Novo ajuste' });
    await u.type(within(ajuste).getByLabelText(/resourceId/), 'r1');
    await u.type(within(ajuste).getByLabelText(/Dia/), '2026-11-01');
    await u.type(within(ajuste).getByLabelText(/Valor novo/), '12.5');
    await motivo(u, ajuste);
    await u.click(within(ajuste).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Ajuste gravado.')).toBeInTheDocument();
    expect(pedidos.find((p) => p.url.endsWith('/ajustes'))!.corpo).toEqual({ tipo: 'transacao', recursoId: 'r1', dia: '2026-11-01', posicao: 0, valor: 12.5 });

    await u.click(await screen.findByRole('tab', { name: 'Ajustes' }));
    await u.click(screen.getByRole('button', { name: '+ Novo ajuste' }));
    const doConsentimento = screen.getByRole('complementary', { name: 'Novo ajuste' });
    await u.selectOptions(within(doConsentimento).getByLabelText(/Tipo de alvo/), 'consentimento');
    await u.type(within(doConsentimento).getByLabelText(/consentId/), 'urn:c1');
    await u.selectOptions(within(doConsentimento).getByLabelText(/Estado novo/), 'AUTHORISED');
    await motivo(u, doConsentimento);
    await u.click(within(doConsentimento).getByRole('button', { name: 'Salvar' }));
    await screen.findByText('Ajuste gravado.');

    await u.click(await screen.findByRole('tab', { name: 'Limpeza' }));
    await u.type(screen.getByLabelText('Lote'), 'lote-0');
    await u.click(screen.getByRole('button', { name: 'Ver o que será apagado' }));
    const limpeza = await screen.findByRole('complementary', { name: 'Apagar a massa' });
    expect(within(limpeza).getByLabelText('Prévia da limpeza')).toHaveTextContent('300 clientes');
    await motivo(u, limpeza, 'limpar o lote de teste');
    expect(within(limpeza).getByRole('button', { name: 'Apagar' })).toBeDisabled();
    await u.click(within(limpeza).getByLabelText(/não pode ser desfeito/));
    await u.click(within(limpeza).getByRole('button', { name: 'Apagar' }));
    expect(await screen.findByText('Massa apagada.')).toBeInTheDocument();
    const limpezas = pedidos.filter((p) => p.url.endsWith('/limpezas'));
    expect(limpezas.map((p) => p.corpo)).toEqual([
      { alvo: 'lote', id: 'lote-0', confirmar: false },
      { alvo: 'lote', id: 'lote-0', confirmar: true },
    ]);
    expect(limpezas[0]!.cabecalhos['X-Motivo']).toBeUndefined();
  });

  it('limpeza de um banco e erro na prévia', async () => {
    simulador({ 'POST /v1/simulador/massa/limpezas': { status: 409, corpo: { title: 'O Simulador não deixou: o item já existe ou o estado não permite.', status: 409, detail: 'há lote em andamento' } } });
    await entrar('engenharia', 'Massa de dados');
    const u = userEvent.setup();
    await u.click(await screen.findByRole('tab', { name: 'Limpeza' }));
    await u.selectOptions(screen.getByLabelText('O que apagar'), 'instituicao');
    await u.selectOptions(screen.getByLabelText('Banco'), 'banco-gama');
    await u.click(screen.getByRole('button', { name: 'Ver o que será apagado' }));
    expect(await screen.findByText('há lote em andamento')).toBeInTheDocument();
    await u.selectOptions(screen.getByLabelText('O que apagar'), 'tudo');
  });

  it('só com ver (Atendimento), vê sem os botões de mudar', async () => {
    simulador();
    await entrar('atendimento', 'Massa de dados');
    const u = userEvent.setup();
    expect(await screen.findByRole('table', { name: 'Clientes fictícios' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '+ Cliente avulso' })).not.toBeInTheDocument();
    await u.click(screen.getByRole('tab', { name: 'Lotes' }));
    expect(await screen.findByRole('table', { name: 'Lotes' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '+ Novo lote' })).not.toBeInTheDocument();
    await u.click(screen.getByRole('tab', { name: 'Limpeza' }));
    expect(screen.getByText('Só a Engenharia limpa a massa.')).toBeInTheDocument();
  });

  it('vazios e erro', async () => {
    const pedidos = simulador({
      'POST /v1/simulador/massa/clientes/consultas': { corpo: { clientes: [] } },
      'GET /v1/simulador/massa/lotes': { corpo: { itens: [] } },
      'GET /v1/simulador/massa': { corpo: { ...MASSA, distribuicoes: [], mundoVirtual: { total: 10, semente: 1 } } },
      'GET /v1/simulador/massa/historico': { corpo: { itens: [] } },
    });
    await entrar('engenharia', 'Massa de dados');
    const u = userEvent.setup();
    expect(await screen.findByText('Ainda não há massa. Crie um lote ou um cliente avulso.')).toBeInTheDocument();
    await u.selectOptions(screen.getByLabelText('Banco'), 'banco-gama');
    expect(await screen.findByText('Ainda não há massa neste banco. Crie um lote ou um cliente avulso.')).toBeInTheDocument();
    expect(pedidos.filter((p) => p.url.endsWith('/consultas')).map((p) => p.corpo)).toEqual([
      { inicio: 0, quantidade: 50 },
      { banco: 'banco-gama', inicio: 0, quantidade: 50 },
    ]);
    await u.click(screen.getByRole('tab', { name: 'Lotes' }));
    expect(await screen.findByText('Nenhum lote ainda.')).toBeInTheDocument();
    await u.click(screen.getByRole('tab', { name: 'Distribuições' }));
    expect(screen.getByText('Nenhuma distribuição salva.')).toBeInTheDocument();
    await u.click(screen.getByRole('tab', { name: 'Mundo virtual' }));
    expect(screen.getByText('10 itens, semente 1.')).toBeInTheDocument();
    await u.click(screen.getByRole('tab', { name: 'Ajustes' }));
    expect(await screen.findByText('Nenhum ajuste feito.')).toBeInTheDocument();
  });

  it('mostra a recusa do Simulador com o painel aberto', async () => {
    simulador({ 'POST /v1/simulador/massa/lotes': { status: 422, corpo: { title: 'O Simulador recusou o pedido.', status: 422, detail: 'quantidade acima do limite' } } });
    await entrar('engenharia', 'Massa de dados');
    const u = userEvent.setup();
    await u.click(await screen.findByRole('tab', { name: 'Lotes' }));
    await u.click(await screen.findByRole('button', { name: '+ Novo lote' }));
    const painel = screen.getByRole('complementary', { name: 'Novo lote' });
    await motivo(u, painel);
    await u.click(within(painel).getByRole('button', { name: 'Salvar' }));
    expect(await within(painel).findByText('quantidade acima do limite')).toBeInTheDocument();
    await u.click(within(painel).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });

  it('erro ao carregar a massa e a lista', async () => {
    simulador({ 'GET /v1/simulador/massa': { status: 503, corpo: { title: 'O Simulador não respondeu.', status: 503 } } });
    await entrar('engenharia', 'Massa de dados');
    expect(await screen.findByText('O Simulador não respondeu.')).toBeInTheDocument();
  });

  it('erro na lista de clientes', async () => {
    simulador({ 'POST /v1/simulador/massa/clientes/consultas': { status: 503, corpo: { title: 'O Simulador não respondeu.', status: 503 } } });
    await entrar('engenharia', 'Massa de dados');
    expect(await screen.findByText('O Simulador não respondeu.')).toBeInTheDocument();
  });
});

describe('página do consentimento (antiga T44)', () => {
  const C2 = { ...CONSENTIMENTOS[1], recursos: [] };
  const extras = {
    'GET /v1/simulador/consentimentos/urn%3Ac1': {
      corpo: { ...CONSENTIMENTOS[0], cliente: '95000000080', criadoEm: '2026-11-28T10:00:00.000Z', expiraEm: null, recursos: [{ resourceId: 'r1', tipo: 'ACCOUNT', estado: 'AVAILABLE' }] },
    },
    'GET /v1/simulador/consentimentos/urn%3Ac2': { corpo: C2 },
  };

  /** Abre a Massa de dados, o "Ver" do cliente e devolve a gaveta. */
  async function abrirCliente(perfil: 'atendimento' | 'engenharia', u: ReturnType<typeof userEvent.setup>) {
    await entrar(perfil, 'Massa de dados');
    await u.click(await screen.findByRole('button', { name: 'Ver 95000000080' }));
    return screen.findByRole('region', { name: 'Cliente 95000000080' });
  }

  it('o menu não tem mais Consentimentos do Simulador', async () => {
    simulador();
    await entrar('engenharia', 'Massa de dados');
    expect(await screen.findByRole('table', { name: 'Clientes fictícios' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Consentimentos do Simulador' })).not.toBeInTheDocument();
  });

  it('abre a página, mostra o detalhe, revoga pelo banco e volta ao cliente', async () => {
    const pedidos = simulador(extras);
    const u = userEvent.setup();
    const ver = await abrirCliente('engenharia', u);
    await u.click(await within(ver).findByRole('button', { name: 'Abrir urn:c1' }));
    expect(await screen.findByRole('heading', { name: 'Consentimento urn:c1' })).toBeInTheDocument();
    expect(screen.getByLabelText('Resumo do consentimento')).toHaveTextContent('Sem prazo');
    expect(screen.getByRole('list', { name: 'Permissões do consentimento' })).toHaveTextContent('ACCOUNTS_READ');
    expect(screen.getByRole('table', { name: 'Recursos do consentimento' })).toHaveTextContent('r1');
    expect(screen.queryByRole('table', { name: 'Clientes fictícios' })).toBeNull();

    await u.click(screen.getByRole('button', { name: 'Revogar' }));
    const revogar = screen.getByRole('complementary', { name: 'Revogar urn:c1' });
    await u.selectOptions(within(revogar).getByLabelText('Quem revoga'), 'banco');
    await u.click(within(revogar).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Consentimento mudado.')).toBeInTheDocument();
    expect(pedidos.find((p) => p.url.endsWith('/revogacao'))!.corpo).toEqual({ motivo: 'fraude' });

    await u.click(screen.getByRole('button', { name: /Voltar para o cliente 95000000080/ }));
    expect(screen.queryByRole('heading', { name: 'Consentimento urn:c1' })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Cliente 95000000080' })).toBeVisible();
  });

  it('aprova e recusa a alçada de um consentimento aguardando', async () => {
    const pedidos = simulador(extras);
    const u = userEvent.setup();
    const ver = await abrirCliente('engenharia', u);
    await u.click(await within(ver).findByRole('button', { name: 'Abrir urn:c2' }));
    expect(await screen.findByText('Sem recursos neste consentimento.')).toBeInTheDocument();
    expect(screen.getByLabelText('Resumo do consentimento')).toHaveTextContent('Sem receptora fixa');
    await u.click(screen.getByRole('button', { name: 'Aprovar alçada' }));
    const aprovar = screen.getByRole('complementary', { name: 'Aprovar alçada de urn:c2' });
    await motivo(u, aprovar, 'titular aprovou no teste');
    await u.click(within(aprovar).getByRole('button', { name: 'Salvar' }));
    await screen.findByText('Consentimento mudado.');
    expect(pedidos.some((p) => p.url.endsWith('/alcada/aprovacao'))).toBe(true);
    await u.click(screen.getByRole('button', { name: 'Recusar alçada' }));
    const recusar = screen.getByRole('complementary', { name: 'Recusar alçada de urn:c2' });
    await u.keyboard('{Escape}');
    expect(recusar).not.toBeInTheDocument();
  });

  it('novo consentimento no banco da gaveta e estado dos recursos na página', async () => {
    const pedidos = simulador(extras);
    const u = userEvent.setup();
    const ver = await abrirCliente('engenharia', u);
    await u.click(await within(ver).findByRole('button', { name: 'Novo consentimento no Banco Alfa' }));
    const novo = screen.getByRole('complementary', { name: 'Novo consentimento' });
    expect(await within(novo).findByLabelText('contas-saldos')).not.toBeChecked();
    await u.click(await within(novo).findByLabelText('Contas (já tem)'));
    expect(within(novo).getByLabelText('contas-saldos')).toBeChecked();
    await u.click(within(novo).getAllByRole('button', { name: 'Limpar' })[1]!);
    expect(within(novo).getByRole('button', { name: 'Criar consentimento' })).toBeDisabled();
    expect(within(novo).getByText('Marque ao menos uma permissão para criar o consentimento.')).toBeInTheDocument();
    await u.click(within(novo).getByLabelText('contas-saldos'));
    await u.selectOptions(within(novo).getByLabelText('Prazo'), '6');
    await u.click(within(novo).getByRole('button', { name: 'Criar consentimento' }));
    expect(await screen.findByText('Consentimento criado: urn:c3, com 1 produto (1 que o cliente já tinha).')).toBeInTheDocument();
    expect(pedidos.some((p) => p.url.endsWith('/produtos'))).toBe(false);
    expect(pedidos.find((p) => p.url === '/v1/simulador/consentimentos')!.corpo).toEqual({
      cliente: '95000000080',
      banco: 'banco-alfa',
      receptora: 'hml-p-receptora-padrao',
      permissoes: ['ACCOUNTS_READ', 'ACCOUNTS_BALANCES_READ'],
      contas: ['r1'],
      prazoMeses: 6,
    });

    await u.click(within(ver).getByRole('button', { name: 'Abrir urn:c1' }));
    await u.selectOptions(await screen.findByLabelText('Estado de r1'), 'UNAVAILABLE');
    const mudar = screen.getByRole('group', { name: 'Mudar o estado dos recursos' });
    await motivo(u, mudar, 'recurso fora do ar no teste');
    await u.click(within(mudar).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Estado dos recursos mudado.')).toBeInTheDocument();
    expect(pedidos.find((p) => p.url === '/v1/simulador/recursos/r1/estado')!.corpo).toEqual({ estado: 'UNAVAILABLE' });
  });

  it('só com ver (Atendimento), abre a página só para ver', async () => {
    simulador(extras);
    const u = userEvent.setup();
    const ver = await abrirCliente('atendimento', u);
    expect(within(ver).queryByRole('button', { name: '+ Novo consentimento' })).not.toBeInTheDocument();
    await u.click(await within(ver).findByRole('button', { name: 'Abrir urn:c1' }));
    expect(await screen.findByLabelText('Estado de r1')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Revogar' })).not.toBeInTheDocument();
  });

  it('erro ao ler o consentimento e erro ao mudar o recurso', async () => {
    simulador({
      ...extras,
      'GET /v1/simulador/consentimentos/urn%3Ac2': { status: 503, corpo: { title: 'O Simulador não respondeu.', status: 503 } },
      'PUT /v1/simulador/recursos/r1/estado': { status: 422, corpo: { title: 'O Simulador recusou o pedido.', status: 422 } },
    });
    const u = userEvent.setup();
    const ver = await abrirCliente('engenharia', u);
    await u.click(await within(ver).findByRole('button', { name: 'Abrir urn:c2' }));
    expect(await screen.findByText('O Simulador não respondeu.')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: /Voltar para o cliente/ }));
    await u.click(within(ver).getByRole('button', { name: 'Abrir urn:c1' }));
    await u.selectOptions(await screen.findByLabelText('Estado de r1'), 'UNAVAILABLE');
    const mudar = screen.getByRole('group', { name: 'Mudar o estado dos recursos' });
    await u.click(within(mudar).getByRole('button', { name: 'Salvar' }));
    expect(await within(mudar).findByText('O Simulador recusou o pedido.')).toBeInTheDocument();
  });
});

describe('T45 receptoras do Simulador', () => {
  it('cadastra e mostra as credenciais uma vez, até "Já copiei"', async () => {
    const pedidos = simulador();
    await entrar('engenharia', 'Receptoras do Simulador');
    const u = userEvent.setup();
    const tabela = await screen.findByRole('table', { name: 'Receptoras' });
    expect(within(tabela).getByText('✓ padrão')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: '+ Nova receptora' }));
    const painel = screen.getByRole('complementary', { name: 'Nova receptora' });
    await u.type(within(painel).getByLabelText(/Nome/), 'App de testes');
    await motivo(u, painel, 'app novo de homologação');
    await u.click(within(painel).getByRole('button', { name: 'Salvar' }));
    const faixa = await screen.findByRole('alert', { name: 'Credenciais de teste' });
    expect(faixa).toHaveTextContent('Usuário teste-ab12 · Senha teste-senha-cd34');
    expect(pedidos.find((p) => p.metodo === 'POST')!.corpo).toEqual({ nome: 'App de testes' });
    await u.click(within(faixa).getByRole('button', { name: 'Já copiei' }));
    expect(screen.queryByRole('alert', { name: 'Credenciais de teste' })).not.toBeInTheDocument();
  });

  it('erro e recusa ao cadastrar', async () => {
    simulador({
      'POST /v1/simulador/receptoras': { status: 409, corpo: { title: 'O Simulador não deixou: o item já existe ou o estado não permite.', status: 409 } },
    });
    await entrar('engenharia', 'Receptoras do Simulador');
    const u = userEvent.setup();
    await u.click(await screen.findByRole('button', { name: '+ Nova receptora' }));
    const painel = screen.getByRole('complementary', { name: 'Nova receptora' });
    await u.type(within(painel).getByLabelText(/Nome/), 'Repetida');
    await motivo(u, painel, 'teste de receptora repetida');
    await u.click(within(painel).getByRole('button', { name: 'Salvar' }));
    expect(await within(painel).findByText(/O Simulador não deixou/)).toBeInTheDocument();
  });

  it('só com ver (Atendimento), vê a lista sem o botão e erro ao carregar', async () => {
    simulador({ 'GET /v1/simulador/receptoras': { status: 503, corpo: { title: 'O Simulador não respondeu.', status: 503 } } });
    await entrar('atendimento', 'Receptoras do Simulador');
    expect(await screen.findByText('O Simulador não respondeu.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '+ Nova receptora' })).not.toBeInTheDocument();
  });
});
