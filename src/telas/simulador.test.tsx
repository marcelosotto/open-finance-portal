import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../App';
import { SITUACAO, bffFalso, type PedidoFeito } from '../testes/bffFalso';

const MENU_SIMULADOR = (acoes: string[]) => ({
  codigo: 'simulador',
  nome: 'Simulador',
  telas: [
    { codigo: 'T40', nome: 'Bancos simulados', acoes },
    { codigo: 'T41', nome: 'Perfis', acoes },
    { codigo: 'T42', nome: 'Cenários e anomalias', acoes },
  ],
});

const eu = (perfil: string, acoes: string[]) => ({
  usuario: { id: `${perfil}.teste`, nome: `${perfil}.teste` },
  perfis: [perfil],
  modoLocal: true,
  menus: [MENU_SIMULADOR(acoes), { codigo: 'configuracao', nome: 'Configuração', telas: [{ codigo: 'T53', nome: 'Auditoria', acoes: ['ver'] }] }],
});

const BANCO = { endereco: 'banco-lento', nome: 'Banco Lento', perfil: 'lento', situacao: 'ativa', anomaliasLigadas: [] as string[], publico: 'ambos', produtos: ['contas'] };
const VALOR_DO_BANCO = { ...BANCO, limites: { qca: 0, capacidadeTps: 300, limiteOperacionalLigado: true } };
const PERFIL_PRONTO = { nome: 'cliente-comum', transacoesMin: 0, transacoesMax: 4, valorMin: 10, valorMax: 2000, saldoInicial: 5000, tiposDeLancamento: ['PIX'], produtos: ['contas'], origem: 'pronto' };
const PERFIL_CRIADO = { ...PERFIL_PRONTO, nome: 'meu-perfil', origem: 'criado' };
const REGRA = { id: 'r-1', nome: 'lento-nas-contas', instituicao: 'banco-lento', efeito: { tipo: 'latencia', latenciaMs: 3000 }, frequenciaPct: 50, ligada: true, pacote: 'pacote-a' };
const OK = { corpo: { chave: 'x', versao: '"v2"', auditoriaId: 'a1' } };
const APLICADA = 'Mudança aplicada. A coleta reage nos próximos minutos.';

function simulador(extra: Record<string, unknown> = {}) {
  return bffFalso({
    'GET /v1/eu': (p: PedidoFeito) => ({ corpo: p.cabecalhos['X-Perfil-Teste'] === 'atendimento' ? eu('atendimento', ['ver']) : eu('engenharia', ['ver', 'alterar']) }),
    'GET /v1/situacao': { corpo: SITUACAO },
    'GET /v1/simulador/bancos': { corpo: { itens: [BANCO, { ...BANCO, endereco: 'banco-gama', nome: 'Banco Gama', situacao: 'inativa', anomaliasLigadas: ['revogado-com-403'], publico: null, produtos: null }] } },
    'GET /v1/simulador/perfis': {
      corpo: { comportamento: [{ nome: 'lento', comportamento: { taxaDeErroPct: 0.5 } }, { nome: 'instavel' }], massa: [PERFIL_PRONTO, PERFIL_CRIADO] },
    },
    'GET /v1/simulador/cenarios': {
      corpo: {
        regras: [REGRA],
        pacotes: [{ nome: 'pacote-a' }],
        anomalias: [{ banco: 'banco-lento', nome: 'Banco Lento', anomaliasLigadas: [] }],
        catalogoDeAnomalias: [{ nome: 'revogado-com-403', descricao: 'Troca 401 por 403' }],
        catalogoDeDefeitos: [{ nome: 'enum-invalido', descricao: 'Troca um enum' }],
        endpoints: [{ operationId: 'accountsGetAccounts', metodo: 'GET', caminho: '/{banco}/open-banking/accounts/v2/accounts' }],
      },
    },
    'GET /v1/configuracao/itens/simulador.instituicoes.banco-lento': { corpo: { versao: '"v1"', valor: VALOR_DO_BANCO } },
    'GET /v1/configuracao/itens/simulador.instituicoes.banco-gama': { corpo: { versao: '"g1"', valor: { ...VALOR_DO_BANCO, situacao: 'inativa' } } },
    'PUT /v1/configuracao/itens/simulador.instituicoes.banco-lento': OK,
    'PUT /v1/configuracao/itens/simulador.instituicoes.banco-gama': OK,
    'POST /v1/configuracao/colecoes/simulador.instituicoes': { status: 201, corpo: { chave: 'simulador.instituicoes.banco-novo', versao: '"n1"', auditoriaId: 'a1' } },
    'DELETE /v1/configuracao/itens/simulador.instituicoes.banco-lento': { corpo: { chave: 'x', versao: null, resultado: { resultado: 'apagada' }, auditoriaId: 'a1' } },
    'GET /v1/configuracao/itens/simulador.massa-perfis.meu-perfil': { corpo: { versao: '"p1"', valor: PERFIL_CRIADO } },
    'PUT /v1/configuracao/itens/simulador.massa-perfis.meu-perfil': OK,
    'DELETE /v1/configuracao/itens/simulador.massa-perfis.meu-perfil': OK,
    'POST /v1/configuracao/colecoes/simulador.massa-perfis': { status: 201, corpo: OK.corpo },
    'GET /v1/configuracao/itens/simulador.cenarios-regras.r-1': { corpo: { versao: '"r1"', valor: REGRA } },
    'PUT /v1/configuracao/itens/simulador.cenarios-regras.r-1': OK,
    'DELETE /v1/configuracao/itens/simulador.cenarios-regras.r-1': OK,
    'POST /v1/configuracao/colecoes/simulador.cenarios-regras': { status: 201, corpo: OK.corpo },
    'GET /v1/configuracao/auditoria?limite=100': {
      corpo: { itens: [{ id: 'a1', em: '2026-11-27T13:00:00.000Z', usuario: 'igor.teste', chave: 'simulador.instituicoes.banco-lento', antes: { perfil: 'lento' }, depois: { perfil: 'instavel' }, motivo: 'teste de instabilidade', resultado: 'aplicada' }] },
    },
    ...extra,
  });
}

async function entrar(perfil: 'atendimento' | 'engenharia', tela: string) {
  window.localStorage.setItem('portal.perfil', perfil);
  render(<App />);
  const u = userEvent.setup();
  await u.click(await screen.findByText(tela));
  return u;
}

const ultimo = (pedidos: PedidoFeito[], metodo: string) => pedidos.filter((p) => p.metodo === metodo).at(-1)!;

describe('T40 bancos simulados', () => {
  it('cria um banco só com o nome, com motivo', async () => {
    const pedidos = simulador();
    const u = await entrar('engenharia', 'Bancos simulados');
    await u.click(await screen.findByRole('button', { name: '+ Novo banco' }));
    const painel = screen.getByRole('complementary', { name: 'Novo banco' });
    const salvar = within(painel).getByRole('button', { name: 'Salvar' });
    await u.type(within(painel).getByLabelText('Motivo da mudança'), 'banco para teste novo');
    expect(salvar).toBeDisabled();
    await u.type(within(painel).getByLabelText(/^Nome/), 'Banco Novo');
    expect(within(painel).queryByText('Avançado')).toBeNull();
    await u.click(within(painel).getByLabelText('Cartão de crédito'));
    await u.click(salvar);
    expect(await screen.findByText(/Banco criado/)).toBeInTheDocument();
    const post = ultimo(pedidos, 'POST');
    expect(post.corpo).toEqual({ valor: { nome: 'Banco Novo', perfil: 'estavel', publico: 'ambos', produtos: ['contas', 'cartoes'] } });
    expect(decodeURIComponent(post.cabecalhos['X-Motivo']!)).toBe('banco para teste novo');
  });

  it('edita público, produtos e a seção avançado, com If-Match', async () => {
    const pedidos = simulador();
    const u = await entrar('engenharia', 'Bancos simulados');
    await u.click(await screen.findByRole('button', { name: 'Editar Banco Lento' }));
    const painel = await screen.findByRole('complementary', { name: 'Editar Banco Lento' });
    expect(within(painel).getByText('banco-lento')).toBeInTheDocument();
    await u.click(within(painel).getByLabelText('Pessoa física'));
    await u.click(within(painel).getByRole('button', { name: 'Marcar todos' }));
    await u.click(within(painel).getByText('Avançado'));
    const capacidade = within(painel).getByLabelText(/Capacidade/);
    await u.clear(capacidade);
    await u.type(capacidade, '200');
    await u.type(within(painel).getByLabelText('Motivo da mudança'), 'ajuste do banco lento');
    expect(within(painel).getByRole('button', { name: 'Salvar' })).toBeDisabled();
    await u.clear(capacidade);
    await u.type(capacidade, '500');
    await u.click(within(painel).getByLabelText('Limite operacional ligado'));
    await u.selectOptions(within(painel).getByLabelText('Perfil de comportamento'), 'instavel');
    await u.click(within(painel).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText(APLICADA)).toBeInTheDocument();
    const put = ultimo(pedidos, 'PUT');
    expect(put.cabecalhos['If-Match']).toBe('"v1"');
    expect(put.corpo).toMatchObject({ valor: { publico: 'PF', perfil: 'instavel', limites: { qca: 0, capacidadeTps: 500, limiteOperacionalLigado: false } } });
    expect((put.corpo as { valor: { produtos: string[] } }).valor.produtos).toHaveLength(12);
  });

  it('inativa com o aviso de que banco sem clientes é apagado', async () => {
    const pedidos = simulador();
    const u = await entrar('engenharia', 'Bancos simulados');
    await u.click(await screen.findByRole('button', { name: 'Inativar Banco Lento' }));
    const painel = screen.getByRole('complementary', { name: 'Inativar Banco Lento' });
    expect(within(painel).getByText(/Banco sem clientes é apagado/)).toBeInTheDocument();
    await u.type(within(painel).getByLabelText('Motivo da mudança'), 'pausa no banco lento');
    await u.click(within(painel).getByRole('button', { name: 'Inativar' }));
    expect(await screen.findByText('Banco Lento não tinha clientes e foi apagado.')).toBeInTheDocument();
    expect(ultimo(pedidos, 'DELETE').url).toBe('/v1/configuracao/itens/simulador.instituicoes.banco-lento');
  });

  it('inativa um banco com clientes', async () => {
    simulador({ 'DELETE /v1/configuracao/itens/simulador.instituicoes.banco-lento': { corpo: { resultado: { resultado: 'inativada' } } } });
    const u = await entrar('engenharia', 'Bancos simulados');
    await u.click(await screen.findByRole('button', { name: 'Inativar Banco Lento' }));
    await u.type(screen.getByLabelText('Motivo da mudança'), 'pausa no banco lento');
    await u.click(screen.getByRole('button', { name: 'Inativar' }));
    expect(await screen.findByText('Banco Lento ficou inativo e responde 503.')).toBeInTheDocument();
  });

  it('reativa e mostra a etiqueta de anomalia', async () => {
    const pedidos = simulador();
    const u = await entrar('engenharia', 'Bancos simulados');
    const tabela = await screen.findByRole('table', { name: 'Bancos simulados' });
    expect(within(tabela).getByText('anomalia')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Reativar Banco Gama' }));
    await u.type(screen.getByLabelText('Motivo da mudança'), 'volta do banco gama');
    await u.click(screen.getByRole('button', { name: 'Reativar' }));
    expect(await screen.findByText(APLICADA)).toBeInTheDocument();
    const put = ultimo(pedidos, 'PUT');
    expect(put.cabecalhos['If-Match']).toBe('"g1"');
    expect(put.corpo).toEqual({ valor: { situacao: 'ativa' } });
  });

  it('mostra a recusa e cancela; a leitura que falha aparece na tela', async () => {
    simulador({
      'POST /v1/configuracao/colecoes/simulador.instituicoes': { status: 409, corpo: { type: 'urn:backoffice:conflito', title: 'O Simulador não deixou: o item já existe ou está em uso.', status: 409, detail: 'nome já usado' } },
      'GET /v1/configuracao/itens/simulador.instituicoes.banco-lento': { status: 503, corpo: { type: 'urn:backoffice:modulo-indisponivel', title: 'Simulador fora do ar agora.', status: 503 } },
    });
    const u = await entrar('engenharia', 'Bancos simulados');
    await u.click(await screen.findByRole('button', { name: '+ Novo banco' }));
    await u.type(screen.getByLabelText(/^Nome/), 'Banco Lento');
    await u.type(screen.getByLabelText('Motivo da mudança'), 'banco repetido de teste');
    await u.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('nome já usado')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('complementary')).toBeNull();
    await u.click(screen.getByRole('button', { name: 'Editar Banco Lento' }));
    expect(await screen.findByText('Simulador fora do ar agora.')).toBeInTheDocument();
  });

  it('só com ver (Atendimento), vê com o painel em leitura, sem criar', async () => {
    simulador();
    const u = await entrar('atendimento', 'Bancos simulados');
    await u.click(await screen.findByRole('button', { name: 'Ver Banco Lento' }));
    const painel = await screen.findByRole('complementary', { name: 'Ver Banco Lento' });
    expect(within(painel).getByLabelText(/^Nome/)).toBeDisabled();
    expect(within(painel).queryByLabelText('Motivo da mudança')).toBeNull();
    expect(screen.queryByRole('button', { name: '+ Novo banco' })).toBeNull();
    await u.click(within(painel).getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('complementary')).toBeNull();
  });
});

describe('T41 perfis', () => {
  it('mostra os perfis de comportamento com os bancos e copia um perfil pronto', async () => {
    const pedidos = simulador();
    const u = await entrar('engenharia', 'Perfis');
    const comportamento = await screen.findByRole('table', { name: 'Perfis de comportamento' });
    expect(within(comportamento).getByText('Banco Lento, Banco Gama')).toBeInTheDocument();
    expect(within(comportamento).getByText(/erro 0,5%/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar cliente-comum' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Apagar cliente-comum' })).toBeNull();
    await u.click(screen.getByRole('button', { name: 'Copiar cliente-comum' }));
    const painel = screen.getByRole('complementary', { name: 'Copiar perfil de dados' });
    expect(within(painel).getByLabelText(/^Nome/)).toHaveValue('cliente-comum-copia');
    await u.click(within(painel).getByLabelText('Depósito'));
    await u.type(within(painel).getByLabelText('Motivo da mudança'), 'perfil para teste leve');
    await u.click(within(painel).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText(/Perfil de dados salvo/)).toBeInTheDocument();
    expect(ultimo(pedidos, 'POST').corpo).toMatchObject({ valor: { nome: 'cliente-comum-copia', tiposDeLancamento: ['PIX', 'DEPOSITO'], transacoesMax: 4 } });
  });

  it('novo perfil confere o nome; edita e apaga o criado', async () => {
    const pedidos = simulador();
    const u = await entrar('engenharia', 'Perfis');
    await u.click(await screen.findByRole('button', { name: '+ Novo perfil de dados' }));
    let painel = screen.getByRole('complementary', { name: 'Novo perfil de dados' });
    await u.type(within(painel).getByLabelText(/^Nome/), 'Perfil Ruim');
    await u.type(within(painel).getByLabelText('Motivo da mudança'), 'perfil para teste leve');
    expect(within(painel).getByRole('button', { name: 'Salvar' })).toBeDisabled();
    await u.click(within(painel).getByRole('button', { name: 'Cancelar' }));

    await u.click(screen.getByRole('button', { name: 'Editar meu-perfil' }));
    painel = await screen.findByRole('complementary', { name: 'Editar meu-perfil' });
    expect(within(painel).getByLabelText(/^Nome/)).toHaveAttribute('readonly');
    const maximo = within(painel).getByLabelText('Transações por dia, máximo');
    await u.clear(maximo);
    await u.type(maximo, '9');
    await u.type(within(painel).getByLabelText('Motivo da mudança'), 'mais transações no perfil');
    await u.click(within(painel).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText(/Perfil de dados salvo/)).toBeInTheDocument();
    const put = ultimo(pedidos, 'PUT');
    expect(put.cabecalhos['If-Match']).toBe('"p1"');
    expect(put.corpo).toMatchObject({ valor: { transacoesMax: 9 } });

    await u.click(screen.getByRole('button', { name: 'Apagar meu-perfil' }));
    await u.type(screen.getByLabelText('Motivo da mudança'), 'perfil não serve mais');
    await u.click(screen.getByRole('button', { name: 'Apagar' }));
    expect(await screen.findByText('Perfil meu-perfil apagado.')).toBeInTheDocument();
    expect(ultimo(pedidos, 'DELETE').url).toBe('/v1/configuracao/itens/simulador.massa-perfis.meu-perfil');
  });

  it('só com ver (Atendimento), só vê', async () => {
    simulador();
    const u = await entrar('atendimento', 'Perfis');
    await u.click(await screen.findByRole('button', { name: 'Ver meu-perfil' }));
    expect(screen.getByRole('complementary', { name: 'Ver meu-perfil' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Copiar meu-perfil' })).toBeNull();
    expect(screen.queryByRole('button', { name: '+ Novo perfil de dados' })).toBeNull();
  });

  it('erro ao abrir o perfil para editar', async () => {
    simulador({ 'GET /v1/configuracao/itens/simulador.massa-perfis.meu-perfil': { status: 404, corpo: { type: 'urn:backoffice:nao-encontrado', title: 'Não achamos este item.', status: 404 } } });
    const u = await entrar('engenharia', 'Perfis');
    await u.click(await screen.findByRole('button', { name: 'Editar meu-perfil' }));
    expect(await screen.findByText('Não achamos este item.')).toBeInTheDocument();
  });
});

describe('T42 cenários e anomalias', () => {
  it('cria uma regra com alcance, efeito e período', async () => {
    const pedidos = simulador();
    const u = await entrar('engenharia', 'Cenários e anomalias');
    const tabela = await screen.findByRole('table', { name: 'Regras de cenário' });
    expect(within(tabela).getByText('Atraso de 3000 ms em 50%')).toBeInTheDocument();
    expect(within(tabela).getByText('até desligar')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: '+ Nova regra' }));
    const painel = screen.getByRole('complementary', { name: 'Nova regra' });
    await u.type(within(painel).getByLabelText(/^Nome/), 'erro-nas-contas');
    await u.type(within(painel).getByLabelText('Motivo da mudança'), 'testar erro nas contas');
    expect(within(painel).getByRole('button', { name: 'Salvar' })).toBeDisabled();
    await u.selectOptions(within(painel).getByLabelText('Banco'), 'banco-lento');
    await u.selectOptions(within(painel).getByLabelText('Endpoint'), 'accountsGetAccounts');
    await u.selectOptions(within(painel).getByLabelText('Tipo de efeito'), 'status');
    await u.type(within(painel).getByLabelText(/Status HTTP/), '500');
    await u.selectOptions(within(painel).getByLabelText('Pacote'), 'pacote-a');
    await u.type(within(painel).getByLabelText('Início (UTC)'), '2026-11-28T11:00');
    await u.type(within(painel).getByLabelText(/Fim \(UTC\)/), '2026-11-28T10:00');
    expect(within(painel).getByText('O fim precisa vir depois do início.')).toBeInTheDocument();
    await u.clear(within(painel).getByLabelText(/Fim \(UTC\)/));
    await u.type(within(painel).getByLabelText(/Fim \(UTC\)/), '2026-11-28T12:00');
    await u.click(within(painel).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText(APLICADA)).toBeInTheDocument();
    expect(ultimo(pedidos, 'POST').corpo).toEqual({
      valor: {
        nome: 'erro-nas-contas',
        instituicao: 'banco-lento',
        endpoint: 'accountsGetAccounts',
        cliente: null,
        efeito: { tipo: 'status', status: 500 },
        frequenciaPct: 100,
        inicio: '2026-11-28T11:00:00Z',
        fim: '2026-11-28T12:00:00Z',
        pacote: 'pacote-a',
        ligada: true,
      },
    });
  });

  it('os campos do efeito mudam conforme o tipo', async () => {
    simulador();
    const u = await entrar('engenharia', 'Cenários e anomalias');
    await u.click(await screen.findByRole('button', { name: '+ Nova regra' }));
    const painel = screen.getByRole('complementary', { name: 'Nova regra' });
    const tipo = within(painel).getByLabelText('Tipo de efeito');
    expect(within(painel).getByLabelText(/Atraso \(ms\)/)).toBeInTheDocument();
    await u.selectOptions(tipo, 'indisponibilidade');
    await u.selectOptions(within(painel).getByLabelText('Forma da indisponibilidade'), 'corte');
    await u.selectOptions(tipo, 'defeito');
    await u.selectOptions(within(painel).getByLabelText('Defeito de dado'), 'enum-invalido');
    await u.selectOptions(tipo, 'transporte');
    await u.selectOptions(within(painel).getByLabelText('Falha de transporte'), 'json-invalido');
    await u.type(within(painel).getByLabelText('Cliente fictício'), '12345678900');
    const frequencia = within(painel).getByLabelText('Frequência (%)');
    await u.clear(frequencia);
    await u.type(frequencia, '25');
    expect(within(painel).getByLabelText('Falha de transporte')).toHaveValue('json-invalido');
  });

  it('desliga pelo interruptor, edita e apaga a regra', async () => {
    const pedidos = simulador();
    const u = await entrar('engenharia', 'Cenários e anomalias');
    await u.click(await screen.findByRole('switch', { name: 'Ligada lento-nas-contas' }));
    await u.type(screen.getByLabelText('Motivo da mudança'), 'pausa na regra de teste');
    await u.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(await screen.findByText(APLICADA)).toBeInTheDocument();
    expect(ultimo(pedidos, 'PUT').corpo).toEqual({ valor: { ligada: false } });

    await u.click(screen.getByRole('button', { name: 'Editar lento-nas-contas' }));
    const painel = await screen.findByRole('complementary', { name: 'Editar lento-nas-contas' });
    const atraso = within(painel).getByLabelText(/Atraso \(ms\)/);
    await u.clear(atraso);
    await u.type(atraso, '16000');
    await u.type(within(painel).getByLabelText('Motivo da mudança'), 'mais atraso na regra');
    await u.click(within(painel).getByRole('button', { name: 'Salvar' }));
    await screen.findByText(APLICADA);
    const put = ultimo(pedidos, 'PUT');
    expect(put.cabecalhos['If-Match']).toBe('"r1"');
    expect(put.corpo).toMatchObject({ valor: { efeito: { tipo: 'latencia', latenciaMs: 16000 }, frequenciaPct: 50, inicio: null } });

    await u.click(screen.getByRole('button', { name: 'Apagar lento-nas-contas' }));
    await u.type(screen.getByLabelText('Motivo da mudança'), 'regra não serve mais');
    await u.click(screen.getByRole('button', { name: 'Apagar' }));
    await screen.findByText(APLICADA);
    expect(ultimo(pedidos, 'DELETE').url).toBe('/v1/configuracao/itens/simulador.cenarios-regras.r-1');
  });

  it('liga uma anomalia no quadro, com motivo', async () => {
    const pedidos = simulador();
    const u = await entrar('engenharia', 'Cenários e anomalias');
    await u.click(await screen.findByRole('switch', { name: 'Revogado com 403 em Banco Lento' }));
    expect(screen.getByRole('complementary', { name: 'Ligar Revogado com 403 em Banco Lento' })).toBeInTheDocument();
    await u.type(screen.getByLabelText('Motivo da mudança'), 'testar consentimento revogado');
    await u.click(screen.getByRole('button', { name: 'Confirmar' }));
    await screen.findByText(APLICADA);
    const put = ultimo(pedidos, 'PUT');
    expect(put.url).toBe('/v1/configuracao/itens/simulador.instituicoes.banco-lento');
    expect(put.corpo).toEqual({ valor: { anomaliasLigadas: ['revogado-com-403'] } });
  });

  it('desliga uma anomalia e mostra a recusa', async () => {
    simulador({
      'GET /v1/simulador/cenarios': {
        corpo: { regras: [], pacotes: [], anomalias: [{ banco: 'banco-lento', nome: 'Banco Lento', anomaliasLigadas: ['revogado-com-403'] }], catalogoDeAnomalias: [{ nome: 'revogado-com-403' }] },
      },
      'PUT /v1/configuracao/itens/simulador.instituicoes.banco-lento': {
        status: 412,
        corpo: { type: 'urn:backoffice:versao-mudou', title: 'Alguém mudou este item antes de você. Recarregue para ver o valor atual.', status: 412 },
      },
    });
    const u = await entrar('engenharia', 'Cenários e anomalias');
    expect(await screen.findByText('Nenhuma regra de cenário.')).toBeInTheDocument();
    await u.click(screen.getByRole('switch', { name: 'Revogado com 403 em Banco Lento' }));
    expect(screen.getByRole('complementary', { name: 'Desligar Revogado com 403 em Banco Lento' })).toBeInTheDocument();
    await u.type(screen.getByLabelText('Motivo da mudança'), 'desligar a anomalia agora');
    await u.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(await screen.findByText('Alguém mudou este item antes de você. Recarregue para ver o valor atual.')).toBeInTheDocument();
  });

  it('só com ver (Atendimento), vê a regra em leitura, sem interruptor ativo', async () => {
    simulador();
    const u = await entrar('atendimento', 'Cenários e anomalias');
    expect(await screen.findByRole('switch', { name: 'Ligada lento-nas-contas' })).toBeDisabled();
    await u.click(screen.getByRole('button', { name: 'Ver lento-nas-contas' }));
    const painel = screen.getByRole('complementary', { name: 'Ver lento-nas-contas' });
    expect(within(painel).getByLabelText(/^Nome/)).toBeDisabled();
    expect(screen.queryByRole('button', { name: '+ Nova regra' })).toBeNull();
  });

  it('erro ao abrir a regra para editar', async () => {
    simulador({ 'GET /v1/configuracao/itens/simulador.cenarios-regras.r-1': { status: 404, corpo: { type: 'urn:backoffice:nao-encontrado', title: 'Não achamos este item.', status: 404 } } });
    const u = await entrar('engenharia', 'Cenários e anomalias');
    await u.click(await screen.findByRole('button', { name: 'Editar lento-nas-contas' }));
    expect(await screen.findByText('Não achamos este item.')).toBeInTheDocument();
  });
});

describe('T53', () => {
  it('auditoria', async () => {
    simulador();
    await entrar('engenharia', 'Auditoria');
    const tabela = await screen.findByRole('table', { name: 'Auditoria' });
    expect(within(tabela).getByText('teste de instabilidade')).toBeInTheDocument();
    expect(within(tabela).getByText('Aplicada')).toBeInTheDocument();
  });

  it('auditoria vazia e Simulador ausente', async () => {
    simulador({
      'GET /v1/configuracao/auditoria?limite=100': { corpo: { itens: [] } },
      'GET /v1/simulador/bancos': { status: 404, corpo: { type: 'urn:backoffice:simulador-ausente', title: 'O Simulador não existe neste ambiente.', status: 404 } },
    });
    const u = await entrar('engenharia', 'Auditoria');
    expect(await screen.findByText('Nenhuma mudança registrada.')).toBeInTheDocument();
    await u.click(screen.getByText('Bancos simulados'));
    expect(await screen.findByText('O Simulador não existe neste ambiente.')).toBeInTheDocument();
  });
});
