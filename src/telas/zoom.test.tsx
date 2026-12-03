import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../App';
import { PERFIS } from '../logica/perfis';
import { EU_ENGENHARIA, SITUACAO, bffFalso } from '../testes/bffFalso';
import { lerPeriodo } from '../logica/periodo';
import { OutrasInstituicoes, PreviaDoIqd } from './Mqd';

const IGOR = PERFIS[1]!;
const BETA = '86ea8fa2-e2b9-4b43-953b-ae3639e33fa1';
const PERIODO = { de: '2026-12-01T00:00:00.000Z', ate: '2027-01-01T00:00:00.000Z' };
const DE = encodeURIComponent('2026-12-01T00:00:00.000Z');
const ATE = encodeURIComponent('2027-01-01T00:00:00.000Z');
const ENDPOINT = '/open-banking/accounts/v2/accounts/{accountId}/transactions';
const FILTRO = `role=CLIENT&contraparte=${BETA}&de=${DE}&ate=${ATE}`;
const LIMIARES = { verde: 0.99, amarelo: 0.95, oficial: 0.95, coberturaMinima: 0.8, validadasMinimas: 30 };
const usuario = () => userEvent.setup();

const linha = (extra: Record<string, unknown>) => ({
  periodo: '2026-12-01T00:00:00.000Z',
  role: 'CLIENT',
  recebidas: 100,
  validadas: 100,
  ic: 0.6,
  cobertura: 1,
  conformidadeAmpliada: 0.4,
  semaforo: 'vermelho',
  amostraInsuficiente: false,
  ...extra,
});

const ERRO = {
  chave: 'k1',
  role: 'CLIENT',
  contraparte: BETA,
  contraparteNome: 'Banco Beta',
  endpoint: ENDPOINT,
  origemRegra: 'schema',
  campo: 'data.creditDebitType',
  tipoOficial: 'enum',
  estado: 'ativo',
  primeiraVez: '2026-12-02T10:00:00.000Z',
  ultimaVez: '2026-12-03T12:00:00.000Z',
  respostas: 40,
  ocorrencias: 55,
};

function rotas(extra: Parameters<typeof bffFalso>[0] = {}) {
  return bffFalso({
    [`GET /v1/mqd/instituicoes?de=${DE}&ate=${ATE}`]: {
      corpo: {
        itens: [linha({ contraparte: BETA, contraparteNome: 'Banco Beta' }), linha({ contraparte: 'org-2', contraparteNome: 'Banco Gama', ic: 0.99, semaforo: 'verde' })],
        limiares: LIMIARES,
      },
    },
    [`GET /v1/mqd/conformidade?${FILTRO}&agrupar=familia`]: { corpo: { itens: [linha({ family: 'accounts' }), linha({ family: 'loans', ic: null })] } },
    [`GET /v1/mqd/conformidade?${FILTRO}&agrupar=endpoint`]: { corpo: { itens: [linha({ endpoint: ENDPOINT, amostraInsuficiente: true })] } },
    [`GET /v1/mqd/erros?${FILTRO}&ordem=impacto&limite=10`]: {
      corpo: { itens: [ERRO, { ...ERRO, chave: 'k2', origemRegra: 'business', tipoOficial: 'total_records_divergente', campo: 'meta.totalRecords', respostas: 1 }] },
    },
    [`GET /v1/mqd/alertas?estado=aberto&contraparte=${BETA}`]: { corpo: { itens: [{ alertaId: 'al-1', gatilho: 'A4', nivel: 'informativo', abertoEm: '2026-12-03T12:00:00.000Z' }, { alertaId: 'al-2', gatilho: 'A4', nivel: 'amarelo' }] } },
    [`GET /v1/mqd/conformidade?role=CLIENT&contraparte=${BETA}&endpoint=${encodeURIComponent(ENDPOINT)}&de=${DE}&ate=${ATE}&granularidade=dia`]: {
      corpo: { itens: [linha({ periodo: '2026-12-01T00:00:00.000Z', ic: 1, semaforo: 'verde' }), linha({ periodo: '2026-12-02T00:00:00.000Z', cobertura: 0.5 })] },
    },
    [`GET /v1/mqd/conformidade?role=CLIENT&contraparte=${BETA}&endpoint=${encodeURIComponent(ENDPOINT)}&de=${DE}&ate=${ATE}&granularidade=hora`]: {
      corpo: { itens: [linha({ periodo: '2026-12-02T10:00:00.000Z' })] },
    },
    [`GET /v1/mqd/erros?role=CLIENT&contraparte=${BETA}&endpoint=${encodeURIComponent(ENDPOINT)}&de=${DE}&ate=${ATE}&ordem=impacto`]: { corpo: { itens: [ERRO] } },
    [`GET /v1/mqd/erros/k1?de=${DE}&ate=${ATE}`]: {
      corpo: {
        ...ERRO,
        esperado: '["CREDITO","DEBITO"]',
        valorMascarado: 'X',
        caminhoExemplo: '/data/0/creditDebitType',
        interacoesPorHora: [{ hora: '2026-12-03T12:00:00.000Z', fapiInteractionIds: ['f-1', 'f-2'] }],
      },
    },
    'GET /v1/engenharia/chamadas/f-1/corpo?role=CLIENT': {
      corpo: { fapiInteractionId: 'f-1', destaques: ['/data/0/creditDebitType'], corpo: { data: [{ creditDebitType: 'X' }] }, disponivelAte: '2026-12-10T00:00:00.000Z' },
    },
    'GET /v1/engenharia/chamadas/f-2/corpo?role=CLIENT': { status: 410, corpo: { type: 'x', title: 'O corpo desta resposta não está mais disponível.', status: 410 } },
    ...extra,
  });
}

describe('zoom da instituição (T12)', () => {
  it('do banco vermelho até a resposta que derruba a nota, com a trilha', async () => {
    const pedidos = rotas();
    const u = usuario();
    render(<OutrasInstituicoes perfil={IGOR} parametros={{ ...PERIODO }} />);
    const lista = await screen.findByRole('table', { name: 'Instituições' });
    expect(within(lista).getAllByRole('row')[1]).toHaveTextContent('Banco Beta');
    expect(screen.getByText('Como ler esta tela')).toBeInTheDocument();

    await u.click(within(lista).getByRole('button', { name: 'Investigar Banco Beta' }));
    expect(await screen.findByRole('heading', { name: 'MQD › Banco Beta' })).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Por que esta nota' })).toHaveTextContent('O IC está em 60,0%, abaixo do limiar oficial de 95,0%.');
    expect(screen.getByText(/As regras além do schema tiram mais 20,0 pontos/)).toBeInTheDocument();
    const erros = await screen.findByRole('table', { name: 'Erros que derrubam a nota' });
    expect(within(erros).getAllByRole('row')[1]).toHaveTextContent('Tirou 40 respostas do IC');
    expect(within(erros).getByText('Tirou 1 resposta da conformidade ampliada')).toBeInTheDocument();
    expect(await screen.findByRole('table', { name: 'Por família' })).toHaveTextContent('Contas');
    expect(screen.getByRole('table', { name: 'Por endpoint' })).toHaveTextContent('amostra insuficiente');
    expect(await screen.findByRole('list', { name: 'Alertas do banco' })).toHaveTextContent('IC de uma transmissora, como receptora');

    await u.click(screen.getByRole('button', { name: `Abrir ${ENDPOINT}` }));
    expect(await screen.findByRole('heading', { name: 'MQD › Banco Beta › endpoint' })).toBeInTheDocument();
    expect(await screen.findByText(/Primeira ocorrência de erro no período: 02\/12 às 07:00/)).toBeInTheDocument();
    const serie = await screen.findByRole('table', { name: 'A nota ao longo do período' });
    expect(within(serie).getByText(/primeira ocorrência/)).toBeInTheDocument();
    expect(within(serie).getByText(/cobertura baixa/)).toBeInTheDocument();
    await u.click(screen.getByRole('tab', { name: 'Por hora' }));
    expect(await within(await screen.findByRole('table', { name: 'A nota ao longo do período' })).findByText('02/12 às 07:00')).toBeInTheDocument();

    await u.click(screen.getAllByRole('button', { name: 'Investigar data.creditDebitType (enum)' })[0]!);
    expect(await screen.findByRole('heading', { name: 'MQD › Banco Beta › data.creditDebitType' })).toBeInTheDocument();
    expect(screen.getByText('O valor não está na lista de valores permitidos.', { selector: 'dd' })).toBeInTheDocument();
    expect(screen.getByText(/Schema oficial do endpoint/)).toBeInTheDocument();
    expect(screen.getByText('["CREDITO","DEBITO"]')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Baixar a evidência (JSON)' })).toHaveAttribute('download', 'evidencia-data.creditDebitType.json');

    await u.click(screen.getByRole('button', { name: 'Ver a resposta f-1' }));
    const resposta = await screen.findByRole('region', { name: 'A resposta mascarada' });
    expect(await within(resposta).findByRole('list', { name: 'Onde está o erro' })).toHaveTextContent('/data/0/creditDebitType: veio "X"');
    await u.click(screen.getByRole('button', { name: 'Fechar a resposta f-1' }));
    expect(screen.queryByRole('region', { name: 'A resposta mascarada' })).toBeNull();
    await u.click(screen.getByRole('button', { name: 'Ver a resposta f-2' }));
    expect(await screen.findByText('O corpo desta resposta não está mais disponível.')).toBeInTheDocument();

    const trilha = screen.getByRole('navigation', { name: 'Trilha' });
    await u.click(within(trilha).getByRole('button', { name: ENDPOINT }));
    expect(await screen.findByRole('heading', { name: 'MQD › Banco Beta › endpoint' })).toBeInTheDocument();
    await u.click(within(screen.getByRole('navigation', { name: 'Trilha' })).getByRole('button', { name: 'Banco Beta' }));
    expect(await screen.findByRole('heading', { name: 'MQD › Banco Beta' })).toBeInTheDocument();
    await u.click(within(screen.getByRole('navigation', { name: 'Trilha' })).getByRole('button', { name: 'Outras instituições' }));
    expect(await screen.findByRole('table', { name: 'Instituições' })).toBeInTheDocument();
    expect(pedidos.some((p) => p.url.includes('ordem=impacto'))).toBe(true);
  });

  it('erro aberto direto pelo banco, sem o endpoint, e a falha dos dados do banco', async () => {
    rotas({
      [`GET /v1/mqd/conformidade?${FILTRO}&agrupar=familia`]: { status: 503, corpo: { type: 'x', title: 'MQD fora.', status: 503 } },
      [`GET /v1/mqd/conformidade?${FILTRO}&agrupar=endpoint`]: { corpo: { itens: [] } },
      [`GET /v1/mqd/erros?${FILTRO}&ordem=impacto&limite=10`]: { corpo: { itens: [] } },
      [`GET /v1/mqd/alertas?estado=aberto&contraparte=${BETA}`]: { status: 503, corpo: { type: 'x', title: 'Alertas fora.', status: 503 } },
    });
    render(<OutrasInstituicoes perfil={IGOR} parametros={{ ...PERIODO, banco: BETA }} />);
    expect(await screen.findByText('MQD fora.')).toBeInTheDocument();
    expect(await screen.findByText('Nenhum erro no período.')).toBeInTheDocument();
    expect(screen.getByText('Sem respostas validadas no período.')).toBeInTheDocument();
    expect(await screen.findByText('Alertas fora.')).toBeInTheDocument();
  });

  it('banco sem respostas no mês, erro inexistente e endpoint sem dados', async () => {
    const pedidosVazios = bffFalso({
      [`GET /v1/mqd/instituicoes?de=${DE}&ate=${ATE}`]: { corpo: { itens: [] } },
      [`GET /v1/mqd/conformidade?role=CLIENT&contraparte=org-9&de=${DE}&ate=${ATE}&agrupar=familia`]: { corpo: { itens: [] } },
      [`GET /v1/mqd/conformidade?role=CLIENT&contraparte=org-9&de=${DE}&ate=${ATE}&agrupar=endpoint`]: { corpo: { itens: [] } },
      [`GET /v1/mqd/erros?role=CLIENT&contraparte=org-9&de=${DE}&ate=${ATE}&ordem=impacto&limite=10`]: { corpo: { itens: [] } },
      [`GET /v1/mqd/alertas?estado=aberto&contraparte=org-9`]: { corpo: { itens: [] } },
      [`GET /v1/mqd/conformidade?role=CLIENT&contraparte=org-9&endpoint=%2Fx&de=${DE}&ate=${ATE}&granularidade=dia`]: { status: 503, corpo: { type: 'x', title: 'Série fora.', status: 503 } },
      [`GET /v1/mqd/erros?role=CLIENT&contraparte=org-9&endpoint=%2Fx&de=${DE}&ate=${ATE}&ordem=impacto`]: { status: 503, corpo: { type: 'x', title: 'Erros fora.', status: 503 } },
      [`GET /v1/mqd/erros/k9?de=${DE}&ate=${ATE}`]: { status: 404, corpo: { type: 'x', title: 'Erro não encontrado.', status: 404 } },
    });
    const { unmount } = render(<OutrasInstituicoes perfil={IGOR} parametros={{ ...PERIODO, banco: 'org-9' }} />);
    expect(await screen.findByText('Este banco não tem respostas validadas de 30/11 às 21:00 a 31/12 às 21:00.')).toBeInTheDocument();
    expect(await screen.findByText('Nenhum alerta aberto para este banco.')).toBeInTheDocument();
    unmount();
    const segundo = render(<OutrasInstituicoes perfil={IGOR} parametros={{ ...PERIODO, banco: 'org-9', endpoint: '/x' }} />);
    expect(await screen.findByText('Série fora.')).toBeInTheDocument();
    expect(await screen.findByText('Erros fora.')).toBeInTheDocument();
    expect(screen.getByText('Nenhum erro neste endpoint no período.')).toBeInTheDocument();
    segundo.unmount();
    render(<OutrasInstituicoes perfil={IGOR} parametros={{ ...PERIODO, banco: 'org-9', erro: 'k9' }} />);
    expect(await screen.findByText(/Este erro não aconteceu de 30\/11 às 21:00 a 31\/12 às 21:00/)).toBeInTheDocument();
    expect(pedidosVazios.length).toBeGreaterThan(0);
  });

  it('erro sem interações e sem esperado; endpoint com a série vazia', async () => {
    bffFalso({
      [`GET /v1/mqd/instituicoes?de=${DE}&ate=${ATE}`]: { corpo: { itens: [linha({ contraparte: BETA, contraparteNome: null, ic: 0.97, semaforo: 'amarelo', conformidadeAmpliada: 0.97 })] } },
      [`GET /v1/mqd/erros/k3?de=${DE}&ate=${ATE}`]: { corpo: { ...ERRO, chave: 'k3', primeiraVez: undefined, ultimaVez: undefined, ocorrencias: undefined, interacoesPorHora: undefined } },
      [`GET /v1/mqd/conformidade?role=CLIENT&contraparte=${BETA}&endpoint=%2Fy&de=${DE}&ate=${ATE}&granularidade=dia`]: { corpo: { itens: [] } },
      [`GET /v1/mqd/erros?role=CLIENT&contraparte=${BETA}&endpoint=%2Fy&de=${DE}&ate=${ATE}&ordem=impacto`]: { corpo: { itens: [{ ...ERRO, primeiraVez: undefined, ultimaVez: undefined }] } },
    });
    const { unmount } = render(<OutrasInstituicoes perfil={IGOR} parametros={{ ...PERIODO, banco: BETA, erro: 'k3' }} />);
    expect(await screen.findByText('Sem interações guardadas nas últimas 24 horas do erro.')).toBeInTheDocument();
    expect(screen.getByText('Sem ocorrência no período.')).toBeInTheDocument();
    unmount();
    render(<OutrasInstituicoes perfil={IGOR} parametros={{ ...PERIODO, banco: BETA, endpoint: '/y' }} />);
    expect(await screen.findByText('Sem respostas validadas no período.')).toBeInTheDocument();
    expect(await screen.findByText('Nenhum erro neste endpoint no período.')).toBeInTheDocument();
  });

  it('o endereço guarda o banco e o período, e voltar no navegador volta um nível', async () => {
    rotas({
      'GET /v1/eu': { corpo: EU_ENGENHARIA },
      'GET /v1/situacao': { corpo: SITUACAO },
    });
    window.location.hash = `#T12?de=${DE}&ate=${ATE}`;
    const u = usuario();
    render(<App />);
    await u.click(await screen.findByRole('button', { name: 'Investigar Banco Beta' }));
    expect(await screen.findByRole('heading', { name: 'MQD › Banco Beta' })).toBeInTheDocument();
    expect(window.location.hash).toBe(`#T12?de=${DE}&ate=${ATE}&banco=${BETA}`);
    await act(async () => {
      window.location.hash = `#T12?de=${DE}&ate=${ATE}`;
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(await screen.findByRole('table', { name: 'Instituições' })).toBeInTheDocument();
  });

  it('zoom da própria instituição: da família da prévia do IQD até a resposta, no papel SERVER', async () => {
    const SERVIDOR = `role=SERVER&familia=accounts&de=${DE}&ate=${ATE}`;
    const NOSSO = { ...ERRO, role: 'SERVER', contraparte: 'aaaaaaaa-1111-4111-8111-111111111111', contraparteNome: null };
    const mes = new Date().toISOString().slice(0, 7);
    const pedidos = bffFalso({
      [`GET /v1/mqd/conformidade?${SERVIDOR}&agrupar=familia`]: { corpo: { itens: [linha({ role: 'SERVER', family: 'accounts', ic: 0.9 })], limiares: LIMIARES } },
      [`GET /v1/mqd/conformidade?${SERVIDOR}&agrupar=endpoint`]: { corpo: { itens: [linha({ role: 'SERVER', endpoint: ENDPOINT })] } },
      [`GET /v1/mqd/erros?role=SERVER&de=${DE}&ate=${ATE}&ordem=impacto&limite=200`]: {
        corpo: { itens: [NOSSO, { ...NOSSO, chave: 'k9', endpoint: '/open-banking/credit-cards-accounts/v2/accounts', campo: 'data.outro' }] },
      },
      [`GET /v1/mqd/conformidade?role=SERVER&endpoint=${encodeURIComponent(ENDPOINT)}&de=${DE}&ate=${ATE}&granularidade=dia`]: { corpo: { itens: [linha({ role: 'SERVER' })] } },
      [`GET /v1/mqd/erros?role=SERVER&endpoint=${encodeURIComponent(ENDPOINT)}&de=${DE}&ate=${ATE}&ordem=impacto`]: { corpo: { itens: [NOSSO] } },
      [`GET /v1/mqd/erros/k1?de=${DE}&ate=${ATE}`]: { corpo: { ...NOSSO, interacoesPorHora: [{ hora: '2026-12-03T12:00:00.000Z', fapiInteractionIds: ['f-1'] }] } },
      'GET /v1/engenharia/chamadas/f-1/corpo?role=SERVER': { corpo: { fapiInteractionId: 'f-1', destaques: ['/data/0/creditDebitType'], corpo: { data: [{ creditDebitType: 'X' }] } } },
      [`GET /v1/mqd/previa-iqd?mes=${mes}`]: { corpo: { mes, iqd: 0.9, classificacao: 'CONFORME', familias: [{ family: 'accounts', ic: 0.9, classificacao: 'CONFORME' }] } },
      'GET /v1/mqd/saude': { corpo: {} },
    });
    const u = usuario();
    render(<PreviaDoIqd perfil={IGOR} parametros={{ ...PERIODO, familia: 'accounts' }} />);
    expect(await screen.findByRole('heading', { name: 'MQD › Contas' })).toBeInTheDocument();
    expect(await screen.findByRole('status', { name: 'Por que esta nota' })).toHaveTextContent('O IC está em 90,0%, abaixo do limiar oficial de 95,0%.');
    const erros = await screen.findByRole('table', { name: 'Erros que derrubam a nota' });
    expect(within(erros).getByText('data.creditDebitType')).toBeInTheDocument();
    expect(within(erros).queryByText('data.outro')).toBeNull();
    expect(await screen.findByRole('table', { name: 'Por endpoint' })).toHaveTextContent(ENDPOINT);

    await u.click(screen.getByRole('button', { name: `Abrir ${ENDPOINT}` }));
    expect(await screen.findByRole('heading', { name: 'MQD › Contas › endpoint' })).toBeInTheDocument();
    await u.click(await screen.findByRole('button', { name: 'Investigar data.creditDebitType (enum)' }));
    expect(await screen.findByRole('heading', { name: 'MQD › A própria instituição › data.creditDebitType' })).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Ver a resposta f-1' }));
    expect(await screen.findByRole('region', { name: 'A resposta mascarada' })).toBeInTheDocument();
    expect(pedidos.some((p) => p.url === '/v1/engenharia/chamadas/f-1/corpo?role=SERVER')).toBe(true);

    await u.click(within(screen.getByRole('navigation', { name: 'Trilha' })).getByRole('button', { name: 'Contas' }));
    expect(await screen.findByRole('heading', { name: 'MQD › Contas' })).toBeInTheDocument();
    await u.click(within(screen.getByRole('navigation', { name: 'Trilha' })).getByRole('button', { name: 'Prévia do IQD' }));
    expect(await screen.findByRole('heading', { name: 'MQD › Prévia do IQD' })).toBeInTheDocument();

    // Da prévia, "Investigar" abre a família no mês da prévia.
    const doMes = lerPeriodo({ mes }) as { de: string; ate: string };
    const MES_SERVIDOR = `role=SERVER&familia=accounts&de=${encodeURIComponent(doMes.de)}&ate=${encodeURIComponent(doMes.ate)}`;
    bffFalso({
      [`GET /v1/mqd/previa-iqd?mes=${mes}`]: { corpo: { mes, iqd: 0.9, classificacao: 'CONFORME', familias: [{ family: 'accounts', ic: 0.9, classificacao: 'CONFORME' }] } },
      'GET /v1/mqd/saude': { corpo: {} },
      [`GET /v1/mqd/conformidade?${MES_SERVIDOR}&agrupar=familia`]: { corpo: { itens: [] } },
      [`GET /v1/mqd/conformidade?${MES_SERVIDOR}&agrupar=endpoint`]: { corpo: { itens: [] } },
      [`GET /v1/mqd/erros?role=SERVER&de=${encodeURIComponent(doMes.de)}&ate=${encodeURIComponent(doMes.ate)}&ordem=impacto&limite=200`]: { status: 503, corpo: { type: 'x', title: 'Erros fora.', status: 503 } },
    });
    await u.click(await screen.findByRole('button', { name: 'Investigar Contas' }));
    expect(await screen.findByText(/Nenhuma resposta da própria instituição em Contas foi validada/)).toBeInTheDocument();
    expect(await screen.findByText('Erros fora.')).toBeInTheDocument();
  });
});
