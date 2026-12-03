import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../App';
import { EU_ATENDIMENTO, EU_ENGENHARIA, RESULTADO, SITUACAO, bffFalso } from '../testes/bffFalso';

const usuario = () => userEvent.setup();

describe('casca e perfil (história 1)', () => {
  it('mostra só o que o BFF liberou e manda o perfil de teste', async () => {
    const pedidos = bffFalso({ 'GET /v1/eu': { corpo: EU_ATENDIMENTO }, 'GET /v1/situacao': { corpo: SITUACAO } });
    render(<App />);
    const menu = await screen.findByRole('navigation', { name: 'Menu principal' });
    await within(menu).findByText('Busca do cliente');
    expect(within(menu).getByText('Situação da plataforma')).toBeInTheDocument();
    expect(within(menu).queryByText('Resultado do cliente')).toBeNull();
    expect(within(menu).queryByText('Escalar para Engenharia')).toBeNull();
    expect(within(menu).queryByText('Coletor')).toBeNull();
    expect(pedidos[0]!.cabecalhos).toMatchObject({ 'X-Perfil-Teste': 'atendimento', 'X-Usuario-Teste': 'bruna.teste' });
  });

  it('troca o perfil, guarda só o código e abre e fecha o menu', async () => {
    const pedidos = bffFalso({
      'GET /v1/eu': (p) => ({ corpo: p.cabecalhos['X-Perfil-Teste'] === 'engenharia' ? EU_ENGENHARIA : EU_ATENDIMENTO }),
      'GET /v1/situacao': { corpo: SITUACAO },
    });
    render(<App />);
    const u = usuario();
    await screen.findByText('Busca do cliente');
    await u.selectOptions(screen.getByLabelText('Perfil de teste'), 'engenharia');
    expect(await screen.findByText('Fluxos com atenção')).toBeInTheDocument();
    expect(window.localStorage.getItem('portal.perfil')).toBe('engenharia');
    expect(pedidos.some((p) => p.cabecalhos['X-Usuario-Teste'] === 'igor.teste')).toBe(true);

    await u.click(screen.getByRole('button', { name: 'Fechar o menu' }));
    expect(screen.queryByText('Fluxos com atenção')).toBeNull();
    await u.click(screen.getByRole('button', { name: 'Abrir o menu' }));
    expect(screen.getByText('Fluxos com atenção')).toBeInTheDocument();
  });

  it('tela que o portal ainda não desenha', async () => {
    bffFalso({ 'GET /v1/eu': { corpo: EU_ENGENHARIA }, 'GET /v1/situacao': { corpo: SITUACAO } });
    render(<App />);
    await usuario().click(await screen.findByText('Configuração do MQD'));
    expect(screen.getByText('Esta tela ainda não está disponível.')).toBeInTheDocument();
    expect(window.location.hash).toBe('#T17');
  });

  it('BFF fora do ar vira o estado comum com "Tentar de novo"', async () => {
    bffFalso({});
    render(<App />);
    expect(await screen.findByText('Não conseguimos carregar esta tela agora. Tente de novo em alguns minutos.')).toBeInTheDocument();
    bffFalso({ 'GET /v1/eu': { corpo: EU_ATENDIMENTO }, 'GET /v1/situacao': { corpo: SITUACAO } });
    await usuario().click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('Busca do cliente')).toBeInTheDocument();
  });
});

describe('T00 situação da plataforma (história 2)', () => {
  it('blocos e bancos com ícone e palavra, o que dizer e copiar o resumo', async () => {
    bffFalso({ 'GET /v1/eu': { corpo: EU_ATENDIMENTO }, 'GET /v1/situacao': { corpo: SITUACAO } });
    const u = usuario();
    const copiado = vi.spyOn(navigator.clipboard, 'writeText');
    render(<App />);
    const coleta = await screen.findByRole('article', { name: 'Coleta' });
    expect(within(coleta).getByText('Atenção')).toBeInTheDocument();
    expect(within(coleta).getByText('desde 08:15')).toBeInTheDocument();
    expect(within(screen.getByRole('article', { name: 'Qualidade (MQD)' })).getByText('Sem informação')).toBeInTheDocument();
    expect(screen.getByText('atualizado às 10:42:30')).toBeInTheDocument();
    expect(within(screen.getByRole('table', { name: 'Bancos' })).getByText('Os dados chegam com atraso.')).toBeInTheDocument();
    expect(screen.getByText(SITUACAO.oQueDizer.texto)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ver detalhe técnico' })).toBeNull();
    await u.click(screen.getByRole('button', { name: 'Copiar resumo para a engenharia' }));
    expect(copiado).toHaveBeenCalledWith(SITUACAO.resumoParaCopiar);
    expect(await screen.findByText('Copiado.')).toBeInTheDocument();
  });

  it('a Engenharia abre o detalhe técnico', async () => {
    bffFalso({
      'GET /v1/eu': { corpo: EU_ENGENHARIA },
      'GET /v1/situacao': { corpo: { ...SITUACAO, cor: 'verde', bancos: [] } },
      'GET /v1/coletor/saude': { corpo: { semaforo: 'verde', transmissoras: [], alertasAbertos: [] } },
    });
    render(<App />);
    expect(await screen.findByText('Tudo certo, com informação faltando')).toBeInTheDocument();
    await usuario().click(screen.getByRole('button', { name: 'Ver detalhe técnico' }));
    expect(await screen.findByText('Nenhum alerta aberto.')).toBeInTheDocument();
  });

  it('erro da situação mostra a frase do BFF', async () => {
    bffFalso({
      'GET /v1/eu': { corpo: EU_ATENDIMENTO },
      'GET /v1/situacao': { status: 403, corpo: { type: 'urn:backoffice:sem-permissao', title: 'Seu perfil não tem acesso a esta tela.', status: 403 } },
    });
    render(<App />);
    expect(await screen.findByText('Seu perfil não tem acesso a esta tela.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull();
  });
});

async function abrirBusca() {
  render(<App />);
  await usuario().click(await screen.findByText('Busca do cliente'));
}

describe('T01 e T02 busca e resultado (história 3)', () => {
  it('só busca com CPF válido, manda o valor no corpo e limpa o campo', async () => {
    const pedidos = bffFalso({
      'GET /v1/eu': { corpo: EU_ATENDIMENTO },
      'GET /v1/situacao': { corpo: SITUACAO },
      'POST /v1/atendimento/buscas': { corpo: RESULTADO },
    });
    await abrirBusca();
    const u = usuario();
    const campo = screen.getByLabelText('CPF ou CNPJ', { selector: 'input[type="password"]' });
    expect(campo).toHaveAttribute('type', 'password');
    expect(campo).toHaveAttribute('autocomplete', 'off');
    await u.type(campo, '12345678900');
    expect(campo).toHaveValue('123.456.789-00');
    expect(screen.getByText('Confira o número digitado')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Buscar' })).toBeDisabled();
    await u.clear(campo);
    await u.type(campo, '12345678909');
    await u.selectOptions(screen.getByLabelText('Período'), '7');
    await u.click(screen.getByRole('button', { name: 'Buscar' }));

    expect(await screen.findByText('Cliente ***.456.789-**')).toBeInTheDocument();
    const busca = pedidos.find((p) => p.url === '/v1/atendimento/buscas')!;
    expect(busca.metodo).toBe('POST');
    expect(busca.corpo).toEqual({ tipo: 'cpf', valor: '123.456.789-09', periodoDias: 7 });
    expect(pedidos.every((p) => !p.url.includes('12345678909'))).toBe(true);
    expect(window.localStorage.getItem('portal.perfil') ?? '').not.toContain('123');
  });

  it('mostra as duas seções, o que dizer e a linha do tempo com "Ver mais"', async () => {
    bffFalso({ 'GET /v1/eu': { corpo: EU_ATENDIMENTO }, 'GET /v1/situacao': { corpo: SITUACAO }, 'POST /v1/atendimento/buscas': { corpo: RESULTADO } });
    await abrirBusca();
    const u = usuario();
    await u.click(screen.getByLabelText('Protocolo'));
    await u.type(screen.getByLabelText('Protocolo', { selector: 'input[type="text"]' }), '8f2b6d1e-4c3a-4b8e-9f5d-2a1c7e9b0d34');
    await u.click(screen.getByRole('button', { name: 'Buscar' }));

    expect(await screen.findByText('Dados que o cliente trouxe de outros bancos')).toBeInTheDocument();
    expect(screen.getByText('Dados que o cliente levou para outros bancos')).toBeInTheDocument();
    const alfa = within(screen.getByRole('article', { name: 'Banco Alfa' }));
    expect(alfa.getByText('O Banco Alfa pediu para esperarmos um pouco.')).toBeInTheDocument();
    const cartao = alfa.getByRole('row', { name: /^Cartão de crédito/ });
    expect(within(cartao).getByText('20/11 às 10:15')).toBeInTheDocument();
    expect(within(cartao).getByText('18/11/2026')).toBeInTheDocument();
    expect(within(cartao).getByText('Falhou 3 vezes seguidas')).toBeInTheDocument();
    expect(within(alfa.getByRole('row', { name: /^Conta/ })).getByText('Sem informação')).toBeInTheDocument();
    // No verde, só a tabela: sem a frase longa nem o "Tudo certo" repetido; o produto sem coleta fica no fim, em cinza.
    const delta = within(screen.getByRole('article', { name: 'Banco Delta' }));
    expect(within(delta.getByRole('row', { name: /^Conta/ })).getByText('Em dia')).toBeInTheDocument();
    expect(delta.queryByText(/deu tudo certo/)).toBeNull();
    const linhas = delta.getAllByRole('row').slice(1);
    expect(linhas.map((l) => within(l).getAllByRole('cell')[0]!.textContent)).toEqual(['Conta', 'Câmbio']);
    const cambio = linhas[1]!;
    expect(within(cambio).getAllByText('—')).toHaveLength(2);
    expect(within(cambio).getByText('Sem coleta')).toHaveClass('sem-coleta');
    expect(delta.getAllByText('Tudo certo')).toHaveLength(1);
    // Sem nenhum produto coletado, o selo do banco diz isso no lugar de "Tudo certo".
    const epsilon = within(screen.getByRole('article', { name: 'Banco Épsilon' }));
    expect(epsilon.queryByText('Tudo certo')).toBeNull();
    expect(epsilon.getAllByText('Sem coleta')).toHaveLength(2);
    const resumo = within(screen.getByLabelText('Resumo'));
    expect(resumo.getByText('18/11/2026')).toBeInTheDocument();
    expect(resumo.getByText('4')).toBeInTheDocument();
    expect(resumo.getByText('trouxe de 3 · levou para 1')).toBeInTheDocument();
    // Na seção "levou" não há coleta: a tabela só tem produto e situação.
    const gama = within(screen.getByRole('article', { name: 'Banco Gama' }));
    expect(gama.queryByText('Última coleta')).toBeNull();
    expect(screen.getByText(RESULTADO.oQueDizer.texto)).toBeInTheDocument();
    expect(screen.queryByText('Frase 12 da linha do tempo.')).toBeNull();
    await u.click(screen.getByRole('button', { name: 'Ver mais' }));
    expect(screen.getByText('Frase 12 da linha do tempo.')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Nova busca' }));
    expect(screen.getByRole('button', { name: 'Buscar' })).toBeDisabled();
  });

  it('nada encontrado, aviso parcial e autorização', async () => {
    bffFalso({
      'GET /v1/eu': { corpo: EU_ATENDIMENTO },
      'GET /v1/situacao': { corpo: SITUACAO },
      'POST /v1/atendimento/buscas': {
        corpo: { ...RESULTADO, secoes: [], linhaDoTempo: [], avisos: [{ modulo: 'mqd', texto: 'Parte das informações está indisponível agora.' }] },
      },
    });
    await abrirBusca();
    const u = usuario();
    await u.click(screen.getByLabelText('Autorização'));
    const campo = screen.getByLabelText('Código da autorização');
    await u.type(campo, 'nao-e-urn');
    expect(screen.getByText('Confira o código da autorização')).toBeInTheDocument();
    await u.clear(campo);
    await u.type(campo, 'urn:bancoalfa:C1DD33123');
    await u.click(screen.getByRole('button', { name: 'Buscar' }));
    expect(await screen.findByText('Não encontramos nada do Open Finance para este cliente nos últimos 30 dias.')).toBeInTheDocument();
    expect(screen.getByText('Parte das informações está indisponível agora. O que aparece abaixo pode estar incompleto.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Buscar por outro dado' })).toBeInTheDocument();
  });

  it('422 e 429 mostram a frase do BFF; a conta fica desligada', async () => {
    let vez = 0;
    bffFalso({
      'GET /v1/eu': { corpo: EU_ATENDIMENTO },
      'GET /v1/situacao': { corpo: SITUACAO },
      'POST /v1/atendimento/buscas': () =>
        ++vez === 1
          ? { status: 422, corpo: { type: 'urn:backoffice:invalido', title: 'Confira o número digitado', status: 422, errors: [{ campo: 'valor', mensagem: 'Confira o número digitado' }] } }
          : { status: 429, corpo: { type: 'urn:backoffice:muitas-buscas', title: 'Muitas buscas seguidas. Aguarde alguns minutos.', status: 429 } },
    });
    await abrirBusca();
    const u = usuario();
    expect(screen.getByLabelText('Conta')).toBeDisabled();
    await u.type(screen.getByLabelText('CPF ou CNPJ', { selector: 'input[type="password"]' }), '11222333000181');
    await u.click(screen.getByRole('button', { name: 'Buscar' }));
    expect(await screen.findAllByText('Confira o número digitado')).toHaveLength(2);
    expect(screen.getByLabelText('CPF ou CNPJ', { selector: 'input[type="password"]' })).toHaveValue('');
    await u.type(screen.getByLabelText('CPF ou CNPJ', { selector: 'input[type="password"]' }), '12345678909');
    await u.click(screen.getByRole('button', { name: 'Buscar' }));
    expect(await screen.findByText('Muitas buscas seguidas. Aguarde alguns minutos.')).toBeInTheDocument();
  });
});

describe('telas da coleta (história 4)', () => {
  const rotas = {
    'GET /v1/eu': { corpo: EU_ENGENHARIA },
    'GET /v1/situacao': { corpo: SITUACAO },
    'GET /v1/coletor/saude': {
      corpo: {
        semaforo: 'amarelo',
        motivo: 'Banco Lento com 2h de atraso',
        atualizadoEm: '2026-11-27T13:42:30.000Z',
        transmissoras: [{ nome: 'Banco Lento', cor: 'amarelo', vencidos: 840, atrasoMinutos: 120, coletasUltimaHora: 210, respostas529: 12, taxaDeErro: 0.079 }],
        captura: { chamadasPorResultado: { sucesso: 120, erro: 4 } },
        envio: { aceitesPorDestino: { mqd: 50 }, recusasPorDestino: {}, descartesPorMotivo: { duplicado: 2 }, bufferTamanho: 3, bufferIdadeMaisAntigoSegundos: 9 },
        baseDeTransacoes: { gravadosUltimaHora: 10, falhasUltimaHora: 0 },
        instancias: { ativas: 3, paradas: 0 },
        releitura: {
          ultima: { tipo: 'mudancas', inicio: '2026-11-27T13:41:00.000Z', fim: '2026-11-27T13:41:09.000Z', resultado: 'falha', lidos: 0, gravados: 0, falha: 'a página 1 da lista não respondeu (NameResolutionError).' },
          ultimaComSucessoEm: '2026-11-27T13:38:00.000Z',
        },
        alertasAbertos: [
          { nivel: 'amarelo', tipo: 'atraso', abertoEm: '2026-11-27T11:15:00.000Z', banco: 'Banco Lento', detalhe: 'Atraso acima do limite' },
          { nivel: 'vermelho', tipo: 'quarentena', abertoEm: '2026-11-27T12:00:00.000Z', banco: null, detalhe: 'Fluxos em quarentena' },
          { nivel: 'informativo', tipo: 'aviso', abertoEm: '2026-11-27T12:30:00.000Z', banco: null, detalhe: 'Versão nova' },
        ],
      },
    },
    'GET /v1/coletor/fluxos?estado=em_quarentena': { corpo: { itens: [] } },
    'GET /v1/coletor/fluxos?estado=bloqueado': {
      corpo: { itens: [{ fluxoId: 'f1', transmissora: 'org', consentId: 'urn:x:1', resourceId: 'r1', familia: 'accounts', estado: 'bloqueado', falhasSeguidas: 2, ultimoDesfecho: '401', ultimoCodigoDeErro: null, ultimaColetaEm: null }] },
    },
    'GET /v1/configuracao/itens?modulo=coletor': { corpo: { itens: [] } },
  };

  it('T30 mostra a tabela, o resumo e os alertas', async () => {
    bffFalso(rotas);
    render(<App />);
    await usuario().click(await screen.findByText('Saúde'));
    await screen.findByRole('table', { name: 'Transmissoras' });
    await usuario().click(screen.getByText('Detalhes técnicos'));
    const tabela = screen.getByRole('table', { name: 'Detalhes por transmissora' });
    expect(within(tabela).getByText('2 h')).toBeInTheDocument();
    expect(within(tabela).getByText('7,9%')).toBeInTheDocument();
    expect(screen.getByText(/Instâncias: 3 ativas/)).toBeInTheDocument();
    expect(screen.getByText(/Banco Lento: Atraso acima do limite/)).toBeInTheDocument();
    expect(screen.getByText(/chamadas por resultado: sucesso 120 · erro 4/)).toBeInTheDocument();
    expect(screen.getByText(/aceites por destino: mqd 50 · recusas por destino: nenhum/)).toBeInTheDocument();
    expect(screen.getByText(/descartes por motivo: duplicado 2/)).toBeInTheDocument();
    expect(screen.getByText(/Buffer da coleta: 3 itens/)).toBeInTheDocument();
    const releitura = screen.getByRole('status', { name: 'Releitura da lista de consentimentos' });
    expect(releitura).toHaveTextContent('✕ Releitura da lista falhou às 10:41:00. A última que deu certo foi às 10:38:00. Motivo: a página 1 da lista não respondeu (NameResolutionError).');
    expect(releitura).toHaveClass('releitura-vermelho');
  });

  it('T31 filtra por transmissora e família e carrega mais fluxos', async () => {
    const fluxo = (id: string) => ({ fluxoId: id, transmissora: 'Banco Alfa', consentId: `urn:${id}`, resourceId: 'r', familia: 'cartao', estado: 'em_quarentena', falhasSeguidas: 1, ultimoDesfecho: '504', ultimoCodigoDeErro: null, ultimaColetaEm: null });
    const alfa = '5a17c312-66de-4249-a161-e8939fa6b129';
    const pedidos = bffFalso({
      ...rotas,
      'GET /v1/configuracao/itens?modulo=coletor': { corpo: { itens: [{ chave: `coletor.transmissoras.${alfa}`, nome: 'Banco Alfa', versao: null, valor: { ativa: true } }] } },
      'GET /v1/coletor/fluxos?estado=em_quarentena': { corpo: { itens: [fluxo('f1')], proximoCursor: 'c2' } },
      'GET /v1/coletor/fluxos?estado=em_quarentena&cursor=c2': { corpo: { itens: [fluxo('f2')], proximoCursor: 'c3' } },
      'GET /v1/coletor/fluxos?estado=em_quarentena&cursor=c3': { status: 503, corpo: { title: 'O Coletor não respondeu.', status: 503 } },
      [`GET /v1/coletor/fluxos?estado=em_quarentena&transmissora=${alfa}`]: { corpo: { itens: [fluxo('f3')] } },
      [`GET /v1/coletor/fluxos?estado=em_quarentena&transmissora=${alfa}&familia=cartao`]: { corpo: { itens: [] } },
    });
    render(<App />);
    const u = usuario();
    await u.click(await screen.findByText('Fluxos com atenção'));
    expect(await screen.findByText('urn:f1')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Mais fluxos' }));
    expect(await screen.findByText('urn:f2')).toBeInTheDocument();
    expect(screen.getByText('urn:f1')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Mais fluxos' }));
    expect(await screen.findByText('O Coletor não respondeu.')).toBeInTheDocument();
    await u.selectOptions(screen.getByLabelText('Transmissora'), alfa);
    expect(await screen.findByText('urn:f3')).toBeInTheDocument();
    expect(screen.queryByText('urn:f2')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mais fluxos' })).toBeNull();
    await u.selectOptions(screen.getByLabelText('Família'), 'cartao');
    expect(await screen.findByText('Nenhum fluxo em quarentena.')).toBeInTheDocument();
    expect(pedidos.some((p) => p.url.endsWith('&familia=cartao'))).toBe(true);
  });

  it('T31 vazio e com itens', async () => {
    bffFalso(rotas);
    render(<App />);
    const u = usuario();
    await u.click(await screen.findByText('Fluxos com atenção'));
    expect(await screen.findByText('Nenhum fluxo em quarentena.')).toBeInTheDocument();
    await u.click(screen.getByRole('tab', { name: 'Bloqueados' }));
    expect(await screen.findByText('urn:x:1')).toBeInTheDocument();
  });

  it('T31 reativa por linha e em lote, com motivo, e mostra o resultado por fluxo', async () => {
    const pedidos = bffFalso({
      ...rotas,
      'GET /v1/coletor/fluxos?estado=em_quarentena': {
        corpo: {
          itens: ['f1', 'f2'].map((fluxoId) => ({ fluxoId, transmissora: 'Banco Alfa', consentId: `urn:${fluxoId}`, resourceId: 'r1', familia: 'contas', estado: 'em_quarentena', falhasSeguidas: 3, ultimoDesfecho: '504', ultimoCodigoDeErro: null, ultimaColetaEm: null })),
        },
      },
      'POST /v1/coletor/fluxos/reativacoes': (p) => ({
        corpo: { resultados: (p.corpo as { fluxoIds: string[] }).fluxoIds.map((fluxoId, i) => ({ fluxoId, resultado: i === 0 ? 'reativado' : 'nao_estava_parado' })), auditoriaId: 'a1' },
      }),
    });
    render(<App />);
    const u = usuario();
    await u.click(await screen.findByText('Fluxos com atenção'));
    await screen.findByText('urn:f1');
    expect(screen.getByRole('button', { name: 'Reativar selecionados (0)' })).toBeDisabled();
    await u.click(screen.getByLabelText('Escolher f1'));
    await u.click(screen.getByLabelText('Escolher f2'));
    await u.click(screen.getByLabelText('Escolher f2'));
    await u.click(screen.getByLabelText('Escolher f2'));
    await u.click(screen.getByRole('button', { name: 'Reativar selecionados (2)' }));
    const dialogo = screen.getByRole('dialog', { name: 'Reativar fluxos' });
    expect(within(dialogo).getByText('Reativar 2 fluxos')).toBeInTheDocument();
    await u.type(within(dialogo).getByLabelText('Motivo da mudança'), 'banco confirmou a correção');
    await u.click(within(dialogo).getByRole('button', { name: 'Reativar' }));
    const resultado = await screen.findByRole('status', { name: 'Resultado da reativação' });
    expect(within(resultado).getByText('f1: Reativado')).toBeInTheDocument();
    expect(within(resultado).getByText('f2: Não estava parado')).toBeInTheDocument();
    expect(pedidos.find((p) => p.metodo === 'POST')!.corpo).toEqual({ fluxoIds: ['f1', 'f2'], motivo: 'banco confirmou a correção' });

    await u.click(screen.getByRole('button', { name: 'Reativar f1' }));
    expect(screen.getByText('Reativar o fluxo')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await u.click(screen.getByRole('tab', { name: 'Bloqueados' }));
    expect(await screen.findByText('urn:x:1')).toBeInTheDocument();
  });

  it('T31 mostra a recusa do BFF com o diálogo aberto', async () => {
    bffFalso({
      ...rotas,
      'GET /v1/coletor/fluxos?estado=em_quarentena': { corpo: { itens: [{ fluxoId: 'f1', transmissora: 'Banco Alfa', consentId: 'urn:f1', resourceId: 'r1', familia: 'contas', estado: 'em_quarentena', falhasSeguidas: 3, ultimoDesfecho: '504', ultimoCodigoDeErro: null, ultimaColetaEm: null }] } },
      'POST /v1/coletor/fluxos/reativacoes': { status: 503, corpo: { title: 'O Coletor não respondeu.', status: 503 } },
    });
    render(<App />);
    const u = usuario();
    await u.click(await screen.findByText('Fluxos com atenção'));
    await u.click(await screen.findByRole('button', { name: 'Reativar f1' }));
    const dialogo = screen.getByRole('dialog', { name: 'Reativar fluxos' });
    await u.type(within(dialogo).getByLabelText('Motivo da mudança'), 'banco confirmou a correção');
    await u.click(within(dialogo).getByRole('button', { name: 'Reativar' }));
    expect(await within(dialogo).findByText('O Coletor não respondeu.')).toBeInTheDocument();
  });

  it('T33 vazio', async () => {
    bffFalso(rotas);
    render(<App />);
    const u = usuario();
    await u.click(await screen.findByText('Instituições e endpoints'));
    await waitFor(() => expect(screen.getByText('Nenhuma transmissora cadastrada.')).toBeInTheDocument());
  });

  it('abre a tela do endereço ao recarregar', async () => {
    window.location.hash = '#T30';
    bffFalso(rotas);
    render(<App />);
    expect(await screen.findByRole('table', { name: 'Transmissoras' })).toBeInTheDocument();
  });
});
