import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../App';
import { SITUACAO, bffFalso, type PedidoFeito } from '../testes/bffFalso';

const MENU_SIMULADOR = (acoes: string[]) => ({
  codigo: 'simulador',
  nome: 'Simulador',
  telas: [
    { codigo: 'T40', nome: 'Bancos simulados', acoes },
    { codigo: 'T41', nome: 'Perfis', acoes: ['ver'] },
    { codigo: 'T42', nome: 'Cenários e anomalias', acoes },
  ],
});

const eu = (perfil: string, acoes: string[]) => ({
  usuario: { id: `${perfil}.teste`, nome: `${perfil}.teste` },
  perfis: [perfil],
  modoLocal: true,
  menus: [MENU_SIMULADOR(acoes), { codigo: 'configuracao', nome: 'Configuração', telas: [{ codigo: 'T53', nome: 'Auditoria', acoes: ['ver'] }] }],
});

const BANCO = { endereco: 'banco-lento', nome: 'Banco Lento', perfil: 'lento', situacao: 'ativa', anomaliasLigadas: [] as string[] };

function simulador(extra: Record<string, unknown> = {}) {
  let perfilAtual = 'lento';
  return bffFalso({
    'GET /v1/eu': (p: PedidoFeito) => ({ corpo: p.cabecalhos['X-Perfil-Teste'] === 'engenharia' ? eu('engenharia', ['ver']) : eu('configuracao', ['ver', 'alterar']) }),
    'GET /v1/situacao': { corpo: SITUACAO },
    'GET /v1/simulador/bancos': () => ({ corpo: { itens: [{ ...BANCO, perfil: perfilAtual }] } }),
    'GET /v1/simulador/perfis': { corpo: { comportamento: [{ nome: 'lento' }, { nome: 'instavel' }], massa: [{ nome: 'cliente-comum' }] } },
    'GET /v1/simulador/cenarios': {
      corpo: {
        regras: [{}],
        pacotes: [],
        anomalias: [{ banco: 'banco-lento', nome: 'Banco Lento', anomaliasLigadas: [] }],
        catalogoDeAnomalias: [{ nome: 'revogado-com-403', descricao: 'Troca 401 por 403' }],
      },
    },
    'GET /v1/configuracao/itens/simulador.instituicoes.banco-lento': { corpo: { versao: '"v1"', valor: { ...BANCO, perfil: perfilAtual } } },
    'PUT /v1/configuracao/itens/simulador.instituicoes.banco-lento': (p: PedidoFeito) => {
      const valor = (p.corpo as { valor: { perfil?: string } }).valor;
      perfilAtual = valor.perfil ?? perfilAtual;
      return { corpo: { chave: 'simulador.instituicoes.banco-lento', versao: '"v2"', auditoriaId: 'a1' } };
    },
    'GET /v1/configuracao/auditoria?limite=100': {
      corpo: { itens: [{ id: 'a1', em: '2026-11-27T13:00:00.000Z', usuario: 'caio.teste', chave: 'simulador.instituicoes.banco-lento', antes: { perfil: 'lento' }, depois: { perfil: 'instavel' }, motivo: 'teste de instabilidade', resultado: 'aplicada' }] },
    },
    ...extra,
  });
}

async function entrar(perfil: 'configuracao' | 'engenharia') {
  window.localStorage.setItem('portal.perfil', perfil);
  render(<App />);
  await screen.findByText('Bancos simulados');
}

describe('T40 bancos simulados', () => {
  it('Configuração muda o perfil com motivo, If-Match e X-Motivo', async () => {
    const pedidos = simulador();
    await entrar('configuracao');
    const u = userEvent.setup();
    await u.click(screen.getByText('Bancos simulados'));
    await u.click(await screen.findByRole('button', { name: 'Mudar Banco Lento' }));
    const painel = screen.getByRole('complementary', { name: 'Mudar Banco Lento' });
    const salvar = within(painel).getByRole('button', { name: 'Salvar' });
    expect(salvar).toBeDisabled();
    await u.type(within(painel).getByLabelText('Motivo da mudança'), 'curto');
    expect(within(painel).getByText('Escreva o motivo da mudança')).toBeInTheDocument();
    await u.type(within(painel).getByLabelText('Motivo da mudança'), ' mas agora com acentuação');
    await u.selectOptions(within(painel).getByLabelText('Perfil de comportamento'), 'instavel');
    await u.click(salvar);

    expect(await screen.findByText('Mudança aplicada. A coleta reage nos próximos minutos.')).toBeInTheDocument();
    const put = pedidos.find((p) => p.metodo === 'PUT')!;
    expect(put.cabecalhos['If-Match']).toBe('"v1"');
    expect(decodeURIComponent(put.cabecalhos['X-Motivo']!)).toBe('curto mas agora com acentuação');
    expect(put.corpo).toEqual({ valor: { perfil: 'instavel' } });
    expect(await within(screen.getByRole('table', { name: 'Bancos simulados' })).findByText('instavel')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Ver a saúde do Coletor' }));
    expect(window.location.hash).toBe('#T30');
  });

  it('mostra a recusa do BFF com o detalhe do Simulador e cancela', async () => {
    simulador({
      'PUT /v1/configuracao/itens/simulador.instituicoes.banco-lento': {
        status: 422,
        corpo: { type: 'urn:backoffice:recusada-pelo-modulo', title: 'O Simulador recusou a mudança.', status: 422, detail: 'perfil desconhecido' },
      },
    });
    await entrar('configuracao');
    const u = userEvent.setup();
    await u.click(screen.getByText('Bancos simulados'));
    await u.click(await screen.findByRole('button', { name: 'Mudar Banco Lento' }));
    await u.type(screen.getByLabelText('Motivo da mudança'), 'teste de perfil errado');
    await u.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('O Simulador recusou a mudança.')).toBeInTheDocument();
    expect(screen.getByText('perfil desconhecido')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('complementary')).toBeNull();
  });

  it('a leitura do item falha antes de mudar', async () => {
    simulador({
      'GET /v1/configuracao/itens/simulador.instituicoes.banco-lento': {
        status: 503,
        corpo: { type: 'urn:backoffice:modulo-indisponivel', title: 'Não conseguimos carregar esta tela agora. Tente de novo em alguns minutos.', status: 503 },
      },
    });
    await entrar('configuracao');
    const u = userEvent.setup();
    await u.click(screen.getByText('Bancos simulados'));
    await u.click(await screen.findByRole('button', { name: 'Mudar Banco Lento' }));
    await u.type(screen.getByLabelText('Motivo da mudança'), 'teste de instabilidade');
    await u.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Não conseguimos carregar esta tela agora. Tente de novo em alguns minutos.')).toBeInTheDocument();
  });

  it('Engenharia vê sem o botão de mudar', async () => {
    simulador();
    await entrar('engenharia');
    await userEvent.setup().click(screen.getByText('Bancos simulados'));
    expect(await screen.findByRole('table', { name: 'Bancos simulados' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mudar Banco Lento' })).toBeNull();
  });
});

describe('T41, T42 e T53', () => {
  it('perfis de comportamento e de massa', async () => {
    simulador();
    await entrar('configuracao');
    await userEvent.setup().click(screen.getByText('Perfis'));
    expect(await screen.findByText('cliente-comum')).toBeInTheDocument();
  });

  it('liga uma anomalia com motivo', async () => {
    const pedidos = simulador();
    await entrar('configuracao');
    const u = userEvent.setup();
    await u.click(screen.getByText('Cenários e anomalias'));
    expect(await screen.findByText('1 regras de cenário e 0 pacotes.')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Anomalias de Banco Lento' }));
    await u.click(screen.getByLabelText('revogado-com-403'));
    await u.type(screen.getByLabelText('Motivo da mudança'), 'testar consentimento revogado');
    await u.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Mudança aplicada. A coleta reage nos próximos minutos.')).toBeInTheDocument();
    expect(pedidos.find((p) => p.metodo === 'PUT')!.corpo).toEqual({ valor: { anomaliasLigadas: ['revogado-com-403'] } });
    await u.click(screen.getByRole('button', { name: 'Ver a situação da plataforma' }));
    expect(window.location.hash).toBe('#T00');
  });

  it('desmarca, cancela e mostra a recusa', async () => {
    simulador({
      'GET /v1/simulador/cenarios': {
        corpo: { regras: [], pacotes: [], anomalias: [{ banco: 'banco-lento', nome: 'Banco Lento', anomaliasLigadas: ['revogado-com-403'] }], catalogoDeAnomalias: [{ nome: 'revogado-com-403' }] },
      },
      'PUT /v1/configuracao/itens/simulador.instituicoes.banco-lento': {
        status: 412,
        corpo: { type: 'urn:backoffice:versao-mudou', title: 'Alguém mudou este item antes de você. Recarregue para ver o valor atual.', status: 412 },
      },
    });
    await entrar('configuracao');
    const u = userEvent.setup();
    await u.click(screen.getByText('Cenários e anomalias'));
    expect(await screen.findByText('revogado-com-403')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Anomalias de Banco Lento' }));
    await u.click(screen.getByLabelText('revogado-com-403'));
    await u.type(screen.getByLabelText('Motivo da mudança'), 'desligar a anomalia agora');
    await u.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Alguém mudou este item antes de você. Recarregue para ver o valor atual.')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('complementary')).toBeNull();
  });

  it('auditoria', async () => {
    simulador();
    await entrar('configuracao');
    await userEvent.setup().click(screen.getByText('Auditoria'));
    const tabela = await screen.findByRole('table', { name: 'Auditoria' });
    expect(within(tabela).getByText('teste de instabilidade')).toBeInTheDocument();
    expect(within(tabela).getByText('Aplicada')).toBeInTheDocument();
  });

  it('auditoria vazia e Simulador ausente', async () => {
    simulador({
      'GET /v1/configuracao/auditoria?limite=100': { corpo: { itens: [] } },
      'GET /v1/simulador/bancos': { status: 404, corpo: { type: 'urn:backoffice:simulador-ausente', title: 'O Simulador não existe neste ambiente.', status: 404 } },
    });
    await entrar('configuracao');
    const u = userEvent.setup();
    await u.click(screen.getByText('Auditoria'));
    expect(await screen.findByText('Nenhuma mudança registrada.')).toBeInTheDocument();
    await u.click(screen.getByText('Bancos simulados'));
    expect(await screen.findByText('O Simulador não existe neste ambiente.')).toBeInTheDocument();
  });
});
