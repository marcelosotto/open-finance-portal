import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { PERFIS } from '../logica/perfis';
import { EU_ENGENHARIA, SITUACAO, bffFalso, type PedidoFeito } from '../testes/bffFalso';
import { AlertasDoMqd, ConformidadeDoMqd, ErrosDoMqd, OutrasInstituicoes, PreviaDoIqd, ReprocessarNoMqd, RetornoOficialDoMqd } from './Mqd';

const IGOR = PERFIS[1]!;
const ALFA = '5a17c312-66de-4249-a161-e8939fa6b129';
const MES = new Date().toISOString().slice(0, 7);
const usuario = () => userEvent.setup();

afterEach(() => vi.useRealTimers());

// O relógio fixo para as janelas do seletor de período: 03/12/2026 às 13:05 em Brasília.
const AGORA = '2026-12-03T16:05:00.000Z';
const fixarAgora = () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(AGORA));
};
const janelaDe = (de: string, ate = AGORA) => `de=${encodeURIComponent(de)}&ate=${encodeURIComponent(ate)}`;
const H1 = janelaDe('2026-12-03T15:05:00.000Z');
const D7 = janelaDe('2026-11-26T16:05:00.000Z');

const PREVIA = {
  mes: MES,
  iqd: 0.962,
  classificacao: 'CONFORME',
  riscoDeDesconformidade: true,
  avisos: ['IR não informado em Cartões.'],
  familias: [
    { family: 'accounts', ic: 0.991, ir: 1, fc: null, fcNaoInformado: true, iqf: 0.993, ia: 0.41, classificacao: 'CONFORME' },
    { family: 'credit-cards-accounts', ic: 0.964, ir: 0.9, fc: 1, fcNaoInformado: false, iqf: 0.948, ia: 0.22, classificacao: 'NAO_CONFORME' },
  ],
};

const SAUDE = { cobertura: 1, atrasoDeIngestaoSegundos: 3, clienteOficial: { metricasDisponiveis: false } };

const linha = (extra: Record<string, unknown>) => ({
  periodo: '2026-12-03T00:00:00.000Z',
  role: 'CLIENT',
  recebidas: 1421,
  validadas: 1421,
  ic: 0.7732,
  cobertura: 1,
  conformidadeAmpliada: 0.6597,
  semaforo: 'vermelho',
  amostraInsuficiente: false,
  ...extra,
});

const ERRO = {
  chave: 'k1',
  role: 'CLIENT',
  contraparte: ALFA,
  contraparteNome: 'Banco Alfa',
  endpoint: '/open-banking/accounts/v2/accounts/{accountId}/transactions',
  origemRegra: 'schema',
  campo: 'data.creditDebitType',
  tipoOficial: 'enum',
  estado: 'novo',
  ultimaVez: '2026-12-03T12:20:49.366Z',
  ocorrencias: 3,
};

const ALERTA = {
  alertaId: 'al-1',
  gatilho: 'A4',
  nivel: 'informativo',
  estado: 'aberto',
  role: 'CLIENT',
  contraparte: ALFA,
  contraparteNome: 'Banco Alfa',
  endpoint: null,
  abertoEm: '2026-12-03T12:23:09.662Z',
  versao: '"v4"',
};

describe('T10 prévia do IQD', () => {
  it('IQD, famílias, avisos e a saúde do MQD', async () => {
    bffFalso({ [`GET /v1/mqd/previa-iqd?mes=${MES}`]: { corpo: PREVIA }, 'GET /v1/mqd/saude': { corpo: SAUDE } });
    render(<PreviaDoIqd perfil={IGOR} />);

    expect(await screen.findByText(/IQD 0,962/)).toBeInTheDocument();
    expect(screen.getAllByText('Conforme').length).toBeGreaterThan(0);
    expect(screen.getByText('Risco de não conformidade no mês.')).toBeInTheDocument();
    expect(screen.getByText('IR não informado em Cartões.')).toBeInTheDocument();
    const tabela = screen.getByRole('table', { name: 'Famílias' });
    expect(within(tabela).getByText('Contas')).toBeInTheDocument();
    expect(within(tabela).getByText('99,1%')).toBeInTheDocument();
    expect(within(tabela).getByText('não informado')).toBeInTheDocument();
    expect(within(tabela).getByText('Não conforme')).toBeInTheDocument();
    expect(await screen.findByText('Sem as métricas do cliente oficial (FC não informado)')).toBeInTheDocument();
    expect(screen.getByText('3 s')).toBeInTheDocument();
  });

  it('mês sem resposta validada e MQD fora do ar', async () => {
    bffFalso({
      [`GET /v1/mqd/previa-iqd?mes=${MES}`]: { corpo: { mes: MES, iqd: null, classificacao: null, familias: [] } },
      'GET /v1/mqd/saude': { status: 503, corpo: { type: 'x', title: 'O Validador MQD não respondeu.', status: 503 } },
    });
    render(<PreviaDoIqd perfil={IGOR} />);
    expect(await screen.findByText('Ainda não há respostas validadas neste mês.')).toBeInTheDocument();
    expect(screen.getByText('Sem dado no mês')).toBeInTheDocument();
    expect(await screen.findByText('O Validador MQD não respondeu.')).toBeInTheDocument();
  });

  it('troca o mês e mostra as métricas do cliente oficial', async () => {
    const pedidos = bffFalso({
      [`GET /v1/mqd/previa-iqd?mes=${MES}`]: { corpo: PREVIA },
      'GET /v1/mqd/previa-iqd?mes=2026-11': { corpo: { ...PREVIA, mes: '2026-11', riscoDeDesconformidade: false, avisos: undefined } },
      'GET /v1/mqd/saude': { corpo: { cobertura: null, atrasoDeIngestaoSegundos: null, clienteOficial: { metricasDisponiveis: true } } },
    });
    render(<PreviaDoIqd perfil={IGOR} />);
    await screen.findByText(/IQD 0,962/);
    const campo = screen.getByLabelText('Mês');
    await act(async () => {
      const { fireEvent } = await import('@testing-library/react');
      fireEvent.change(campo, { target: { value: '2026-11' } });
      fireEvent.change(campo, { target: { value: '' } });
    });
    expect(await screen.findByText(/novembro\/2026/)).toBeInTheDocument();
    expect(pedidos.some((p) => p.url === '/v1/mqd/previa-iqd?mes=2026-11')).toBe(true);
    expect(screen.getByText('Métricas recebidas')).toBeInTheDocument();
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });
});

describe('T11 e T12 conformidade e outras instituições', () => {
  it('conformidade no período, com a resolução automática, os filtros e a amostra insuficiente', async () => {
    fixarAgora();
    const pedidos = bffFalso({
      [`GET /v1/mqd/conformidade?role=SERVER&${H1}&granularidade=minuto`]: { corpo: { itens: [] } },
      [`GET /v1/mqd/conformidade?role=CLIENT&${H1}&granularidade=minuto`]: { corpo: { itens: [linha({ periodo: '2026-12-03T15:30:00.000Z', amostraInsuficiente: true })] } },
      [`GET /v1/mqd/conformidade?role=CLIENT&familia=accounts&${H1}&granularidade=minuto`]: { corpo: { itens: [linha({ periodo: '2026-12-03T15:30:00.000Z' })] } },
      [`GET /v1/mqd/conformidade?role=CLIENT&familia=accounts&${H1}&granularidade=hora`]: { corpo: { itens: [linha({ periodo: '2026-12-03T15:00:00.000Z' })] } },
      [`GET /v1/mqd/conformidade?role=CLIENT&familia=accounts&${D7}&granularidade=dia`]: { corpo: { itens: [linha({})] } },
    });
    const u = usuario();
    render(<ConformidadeDoMqd perfil={IGOR} />);
    expect(await screen.findByText('Nenhuma resposta validada na última 1 hora com esses filtros.')).toBeInTheDocument();
    expect(screen.getByLabelText('Janela consultada')).toHaveTextContent('De 03/12 às 12:05 a 03/12 às 13:05 (Brasília)');

    await u.selectOptions(screen.getByLabelText('Papel'), 'CLIENT');
    const tabela = await screen.findByRole('table', { name: 'Conformidade' });
    expect(within(tabela).getByText('03/12 às 12:30')).toBeInTheDocument();
    expect(within(tabela).getByText('77,3%')).toBeInTheDocument();
    expect(within(tabela).getByText('1.421 de 1.421')).toBeInTheDocument();
    expect(within(tabela).getByText(/amostra insuficiente/)).toBeInTheDocument();

    await u.selectOptions(screen.getByLabelText('Família'), 'accounts');
    await u.selectOptions(screen.getByLabelText('Por'), 'hora');
    expect(await screen.findByText('03/12 às 12:00')).toBeInTheDocument();
    await u.selectOptions(screen.getByLabelText('Por'), '');
    await u.selectOptions(screen.getByLabelText('Período'), '7d');
    expect(await screen.findByText('2026-12-03')).toBeInTheDocument();
    expect(pedidos.at(-1)!.url).toBe(`/v1/mqd/conformidade?role=CLIENT&familia=accounts&${D7}&granularidade=dia`);
  });

  it('o seletor anda com as setas, aceita um intervalo e guarda o período na aba', async () => {
    fixarAgora();
    const vazio = { corpo: { itens: [] } };
    const pedidos = bffFalso({
      [`GET /v1/mqd/erros?${H1}`]: vazio,
      [`GET /v1/mqd/erros?${janelaDe('2026-12-03T14:05:00.000Z', '2026-12-03T15:05:00.000Z')}`]: vazio,
      [`GET /v1/mqd/erros?${janelaDe('2026-12-03T12:00:00.000Z', '2026-12-03T13:30:00.000Z')}`]: vazio,
      [`GET /v1/mqd/erros?${janelaDe('2026-12-03T03:00:00.000Z')}`]: vazio,
    });
    const u = usuario();
    const { unmount } = render(<ErrosDoMqd perfil={IGOR} />);
    expect(await screen.findByText('Nenhum erro na última 1 hora com esses filtros.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Período seguinte' })).toBeDisabled();

    await u.click(screen.getByRole('button', { name: 'Período anterior' }));
    expect(await screen.findByText('Nenhum erro de 03/12 às 11:05 a 03/12 às 12:05 com esses filtros.')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Período seguinte' }));
    expect(await screen.findByText('Nenhum erro de 03/12 às 12:05 a 03/12 às 13:05 com esses filtros.')).toBeInTheDocument();

    await u.selectOptions(screen.getByLabelText('Período'), 'intervalo');
    const intervalo = screen.getByRole('form', { name: 'Intervalo de data e hora' });
    const { fireEvent } = await import('@testing-library/react');
    fireEvent.change(within(intervalo).getByLabelText('De'), { target: { value: '2026-12-03T10:30' } });
    fireEvent.change(within(intervalo).getByLabelText('Até'), { target: { value: '2026-12-03T09:00' } });
    await u.click(within(intervalo).getByRole('button', { name: 'Aplicar' }));
    expect(within(intervalo).getByRole('alert')).toHaveTextContent('O fim do período precisa ser depois do início.');
    fireEvent.change(within(intervalo).getByLabelText('De'), { target: { value: '2026-12-03T09:00' } });
    fireEvent.change(within(intervalo).getByLabelText('Até'), { target: { value: '2026-12-03T10:30' } });
    await u.click(within(intervalo).getByRole('button', { name: 'Aplicar' }));
    expect(await screen.findByText('Nenhum erro de 03/12 às 09:00 a 03/12 às 10:30 com esses filtros.')).toBeInTheDocument();
    expect(screen.queryByRole('form', { name: 'Intervalo de data e hora' })).toBeNull();

    await u.selectOptions(screen.getByLabelText('Período'), 'intervalo');
    await u.click(screen.getByRole('button', { name: 'Cancelar' }));
    await u.selectOptions(screen.getByLabelText('Atualização automática'), '60');
    await u.selectOptions(screen.getByLabelText('Período'), 'hoje');
    expect(await screen.findByText('Nenhum erro hoje com esses filtros.')).toBeInTheDocument();
    unmount();

    // Outra tela do MQD abre no último período escolhido nesta aba.
    render(<ErrosDoMqd perfil={IGOR} />);
    expect(await screen.findByText('Nenhum erro hoje com esses filtros.')).toBeInTheDocument();
    expect(pedidos.length).toBeGreaterThan(4);
  });

  it('o resumo por endpoint, do pior IC para o melhor, e "Investigar" mostra a série só daquele endpoint', async () => {
    fixarAgora();
    const CONTAS = '/open-banking/accounts/v2/accounts';
    const TRANSACOES = '/open-banking/accounts/v2/accounts/{accountId}/transactions';
    const pedidos = bffFalso({
      [`GET /v1/mqd/conformidade?role=SERVER&${H1}&agrupar=endpoint`]: {
        corpo: { itens: [linha({ endpoint: CONTAS, ic: 1, semaforo: 'verde' }), linha({ endpoint: TRANSACOES, ic: 0.5, semaforo: 'vermelho', amostraInsuficiente: true }), linha({ endpoint: null, ic: null })] },
      },
      [`GET /v1/mqd/conformidade?role=SERVER&${H1}&granularidade=minuto`]: { corpo: { itens: [linha({ periodo: '2026-12-03T15:30:00.000Z' })] } },
      [`GET /v1/mqd/conformidade?role=SERVER&endpoint=${encodeURIComponent(TRANSACOES)}&${H1}&granularidade=minuto`]: { corpo: { itens: [linha({ periodo: '2026-12-03T15:40:00.000Z', ic: 0.5 })] } },
      [`GET /v1/mqd/conformidade?role=CLIENT&familia=accounts&${H1}&agrupar=endpoint`]: { corpo: { itens: [] } },
      [`GET /v1/mqd/conformidade?role=CLIENT&familia=accounts&${H1}&granularidade=minuto`]: { corpo: { itens: [] } },
    });
    const enderecos: Record<string, string>[] = [];
    const u = usuario();
    const { rerender } = render(<ConformidadeDoMqd perfil={IGOR} />);
    const resumo = await screen.findByRole('table', { name: 'Por endpoint' });
    const linhas = within(resumo).getAllByRole('row').slice(1);
    expect(linhas.map((l) => within(l).getAllByRole('cell')[0]!.textContent)).toEqual([TRANSACOES, CONTAS, '—']);
    expect(within(linhas[0]!).getByText(/amostra insuficiente/)).toBeInTheDocument();
    expect(within(linhas[2]!).queryByRole('button')).toBeNull();
    expect(await screen.findByText('03/12 às 12:30')).toBeInTheDocument();

    await u.click(within(resumo).getByRole('button', { name: `Investigar ${TRANSACOES}` }));
    expect(await screen.findByText('03/12 às 12:40')).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Por endpoint' })).toBeNull();
    expect(screen.getByRole('navigation', { name: 'Trilha' })).toHaveTextContent(`Todos os endpoints › ${TRANSACOES}`);
    await u.click(screen.getByRole('button', { name: 'Todos os endpoints' }));
    expect(await screen.findByRole('table', { name: 'Por endpoint' })).toBeInTheDocument();

    // Com o endereço: o papel, a família e o endpoint vão nos parâmetros; mudar um filtro tira o endpoint.
    rerender(<ConformidadeDoMqd perfil={IGOR} parametros={{ periodo: '1h', endpoint: TRANSACOES }} abrir={(p) => enderecos.push(p)} />);
    expect(await screen.findByText('03/12 às 12:40')).toBeInTheDocument();
    await u.selectOptions(screen.getByLabelText('Papel'), 'CLIENT');
    expect(enderecos.at(-1)).toEqual({ periodo: '1h', role: 'CLIENT' });
    rerender(<ConformidadeDoMqd perfil={IGOR} parametros={{ periodo: '1h', role: 'CLIENT', familia: 'accounts' }} abrir={(p) => enderecos.push(p)} />);
    expect(await screen.findByText('Nenhum endpoint com respostas validadas na última 1 hora com esses filtros.')).toBeInTheDocument();
    expect(pedidos.some((p) => p.url === `/v1/mqd/conformidade?role=CLIENT&familia=accounts&${H1}&agrupar=endpoint`)).toBe(true);
  });

  it('erro do resumo por endpoint', async () => {
    fixarAgora();
    bffFalso({
      [`GET /v1/mqd/conformidade?role=SERVER&${H1}&agrupar=endpoint`]: { status: 503, corpo: { type: 'x', title: 'Resumo fora.', status: 503 } },
      [`GET /v1/mqd/conformidade?role=SERVER&${H1}&granularidade=minuto`]: { corpo: { itens: [] } },
    });
    render(<ConformidadeDoMqd perfil={IGOR} />);
    expect(await screen.findByText('Resumo fora.')).toBeInTheDocument();
  });

  it('erro da conformidade com "Tentar de novo"', async () => {
    fixarAgora();
    bffFalso({ [`GET /v1/mqd/conformidade?role=SERVER&${H1}&granularidade=minuto`]: { status: 503, corpo: { type: 'x', title: 'MQD fora.', status: 503 } } });
    render(<ConformidadeDoMqd perfil={IGOR} />);
    expect(await screen.findByText('MQD fora.')).toBeInTheDocument();
  });

  it('outras instituições pelo nome do cadastro, sem nome pelo organisationId', async () => {
    fixarAgora();
    bffFalso({
      [`GET /v1/mqd/instituicoes?${H1}`]: {
        corpo: { itens: [linha({ contraparte: ALFA, contraparteNome: 'Banco Alfa', ic: 1, semaforo: 'verde' }), linha({ contraparte: 'org-2', contraparteNome: null })] },
      },
      [`GET /v1/mqd/instituicoes?${janelaDe('2026-12-03T15:50:00.000Z')}`]: { corpo: { itens: [] } },
    });
    const u = usuario();
    render(<OutrasInstituicoes perfil={IGOR} />);
    const tabela = await screen.findByRole('table', { name: 'Instituições' });
    expect(within(tabela).getByText('Banco Alfa')).toBeInTheDocument();
    expect(within(tabela).getByText('org-2')).toBeInTheDocument();
    expect(within(tabela).getAllByText('100,0%')).toHaveLength(3);
    await u.selectOptions(screen.getByLabelText('Período'), '15m');
    expect(await screen.findByText('Nenhuma transmissora com respostas validadas nos últimos 15 minutos.')).toBeInTheDocument();
  });

  it('erro das instituições', async () => {
    fixarAgora();
    bffFalso({ [`GET /v1/mqd/instituicoes?${H1}`]: { status: 503, corpo: { type: 'x', title: 'MQD fora.', status: 503 } } });
    render(<OutrasInstituicoes perfil={IGOR} />);
    expect(await screen.findByText('MQD fora.')).toBeInTheDocument();
  });
});

describe('T13 erros', () => {
  it('lista com filtros, mais erros e o detalhe com as interações por hora', async () => {
    fixarAgora();
    const pedidos = bffFalso({
      [`GET /v1/mqd/erros?${H1}`]: { corpo: { itens: [ERRO], proximoCursor: '1' } },
      [`GET /v1/mqd/erros?${H1}&cursor=1`]: { corpo: { itens: [{ ...ERRO, chave: 'k2', campo: 'data.amount', estado: 'outro', ultimaVez: undefined, ocorrencias: undefined, contraparteNome: null }], proximoCursor: null } },
      [`GET /v1/mqd/erros?estado=resolvido&role=SERVER&${H1}`]: { corpo: { itens: [] } },
      [`GET /v1/mqd/erros?estado=resolvido&${H1}`]: { corpo: { itens: [] } },
      [`GET /v1/mqd/erros/k1?${H1}`]: {
        corpo: {
          ...ERRO,
          esperado: '["C","D"]',
          valorMascarado: 'X',
          caminhoExemplo: '/data/0/creditDebitType',
          primeiraEvidencia: 'f-1',
          respostas: 2,
          interacoesPorHora: [
            { hora: '2026-12-03T13:00:00.000Z', fapiInteractionIds: ['f-1', 'f-2'] },
            { hora: '2026-12-03T14:00:00.000Z', fapiInteractionIds: ['f-3'] },
          ],
        },
      },
      [`GET /v1/mqd/erros/k2?${H1}`]: { corpo: { ...ERRO, chave: 'k2', origemRegra: 'business', interacoesPorHora: [] } },
    });
    const u = usuario();
    render(<ErrosDoMqd perfil={IGOR} />);
    const tabela = await screen.findByRole('table', { name: 'Erros' });
    expect(within(tabela).getByText('Novo')).toBeInTheDocument();
    expect(within(tabela).getByText('Banco Alfa')).toBeInTheDocument();

    await u.click(screen.getByRole('button', { name: 'Mais erros' }));
    expect(await screen.findByText('data.amount')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mais erros' })).toBeNull();

    await u.click(screen.getByRole('button', { name: 'Ver o erro em data.creditDebitType' }));
    const painel = await screen.findByRole('dialog', { name: 'Detalhe do erro' });
    expect(await within(painel).findByText('Schema oficial')).toBeInTheDocument();
    expect(within(painel).getByText('["C","D"]')).toBeInTheDocument();
    expect(within(painel).getByText(/2 interações/)).toBeInTheDocument();
    expect(within(painel).getByText(/1 interação$/)).toBeInTheDocument();
    expect(within(painel).getByText('f-3')).toBeInTheDocument();
    await u.click(within(painel).getByRole('button', { name: 'Fechar' }));

    await u.click(screen.getByRole('button', { name: 'Ver o erro em data.amount' }));
    expect(await screen.findByText('Sem interações guardadas.')).toBeInTheDocument();
    expect(screen.getByText('Regra de negócio')).toBeInTheDocument();
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);

    await u.selectOptions(screen.getByLabelText('Estado'), 'resolvido');
    await u.selectOptions(screen.getByLabelText('Papel'), 'SERVER');
    expect(await screen.findByText('Nenhum erro na última 1 hora com esses filtros.')).toBeInTheDocument();
    expect(pedidos.at(-1)!.url).toBe(`/v1/mqd/erros?estado=resolvido&role=SERVER&${H1}`);
  });

  it('erro da lista, do detalhe e do "Mais erros"', async () => {
    fixarAgora();
    bffFalso({
      [`GET /v1/mqd/erros?${H1}`]: { corpo: { itens: [ERRO], proximoCursor: '1' } },
      [`GET /v1/mqd/erros?${H1}&cursor=1`]: { status: 503, corpo: { type: 'x', title: 'MQD fora.', status: 503 } },
      [`GET /v1/mqd/erros/k1?${H1}`]: { status: 404, corpo: { type: 'x', title: 'Não encontrado.', status: 404 } },
    });
    const u = usuario();
    render(<ErrosDoMqd perfil={IGOR} />);
    await u.click(await screen.findByRole('button', { name: 'Mais erros' }));
    expect(screen.getByRole('button', { name: 'Mais erros' })).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Ver o erro em data.creditDebitType' }));
    expect(await screen.findByText('Não encontrado.')).toBeInTheDocument();
  });

  it('MQD fora do ar na lista', async () => {
    fixarAgora();
    bffFalso({ [`GET /v1/mqd/erros?${H1}`]: { status: 503, corpo: { type: 'x', title: 'MQD fora.', status: 503 } } });
    render(<ErrosDoMqd perfil={IGOR} />);
    expect(await screen.findByText('MQD fora.')).toBeInTheDocument();
  });
});

describe('T14 alertas', () => {
  it('reconhece com a versão lida e o motivo, e recarrega a lista', async () => {
    let reconhecido = false;
    const pedidos = bffFalso({
      'GET /v1/mqd/alertas?estado=aberto': () => ({ corpo: { itens: reconhecido ? [] : [ALERTA] } }),
      'GET /v1/mqd/alertas?estado=reconhecido': { corpo: { itens: [{ ...ALERTA, estado: 'reconhecido', nivel: 'vermelho', gatilho: 'A2', contraparteNome: null, contraparte: null, endpoint: '/x', abertoEm: undefined }] } },
      'POST /v1/mqd/alertas/al-1/reconhecimento': () => {
        reconhecido = true;
        return { corpo: { ...ALERTA, estado: 'reconhecido' } };
      },
    });
    const u = usuario();
    render(<AlertasDoMqd perfil={IGOR} podeReconhecer />);
    const tabela = await screen.findByRole('table', { name: 'Alertas' });
    expect(within(tabela).getByText(/IC de uma transmissora, como receptora/)).toBeInTheDocument();

    await u.click(within(tabela).getByRole('button', { name: 'Reconhecer o alerta al-1' }));
    const painel = screen.getByRole('dialog', { name: 'Reconhecer o alerta' });
    await u.type(within(painel).getByLabelText('Motivo'), 'banco avisado do defeito');
    await u.click(within(painel).getByRole('button', { name: 'Reconhecer' }));

    expect(await screen.findByText(/Alerta reconhecido/)).toBeInTheDocument();
    const pedido = pedidos.find((p: PedidoFeito) => p.metodo === 'POST')!;
    expect(pedido.cabecalhos['If-Match']).toBe('"v4"');
    expect(pedido.corpo).toEqual({ motivo: 'banco avisado do defeito' });
    expect(await screen.findByText('Nenhum alerta neste estado.')).toBeInTheDocument();

    await u.click(screen.getByRole('tab', { name: 'Reconhecidos' }));
    expect(await screen.findByText(/Erro novo de schema/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Reconhecer o alerta/ })).toBeNull();
    expect(screen.getByText('Todas')).toBeInTheDocument();
  });

  it('versão mudada mostra a recusa e o painel continua aberto; cancelar fecha', async () => {
    bffFalso({
      'GET /v1/mqd/alertas?estado=aberto': { corpo: { itens: [ALERTA] } },
      'POST /v1/mqd/alertas/al-1/reconhecimento': { status: 412, corpo: { type: 'x', title: 'O alerta mudou desde a leitura.', status: 412 } },
    });
    const u = usuario();
    render(<AlertasDoMqd perfil={IGOR} podeReconhecer />);
    await u.click(await screen.findByRole('button', { name: 'Reconhecer o alerta al-1' }));
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Reconhecer' }));
    expect(await screen.findByText('O alerta mudou desde a leitura.')).toBeInTheDocument();
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('sem a ação "fazer", só lê; MQD fora do ar', async () => {
    bffFalso({ 'GET /v1/mqd/alertas?estado=aberto': { corpo: { itens: [ALERTA] } } });
    render(<AlertasDoMqd perfil={IGOR} />);
    await screen.findByRole('table', { name: 'Alertas' });
    expect(screen.queryByRole('button', { name: /Reconhecer/ })).toBeNull();
  });

  it('MQD fora do ar nos alertas', async () => {
    bffFalso({ 'GET /v1/mqd/alertas?estado=aberto': { status: 503, corpo: { type: 'x', title: 'MQD fora.', status: 503 } } });
    render(<AlertasDoMqd perfil={IGOR} podeReconhecer />);
    expect(await screen.findByText('MQD fora.')).toBeInTheDocument();
  });
});

describe('T15 retorno oficial', () => {
  it('carrega o arquivo em formulário e mostra a carga na lista', async () => {
    let carregado = false;
    const pedidos = bffFalso({
      'GET /v1/mqd/retornos-oficiais': () => ({
        corpo: { itens: carregado ? [{ id: 'rt-1', tipo: 'tickets', periodo: '2026-W48', nomeDoArquivo: 't.csv', linhas: 2, registradoPor: 'igor.teste', em: '2026-12-03T12:00:00.000Z' }, { id: 'rt-0', tipo: 'iqd', nomeDoArquivo: 'i.csv' }] : [] },
      }),
      'POST /v1/mqd/retornos-oficiais': () => {
        carregado = true;
        return { status: 201, corpo: { id: 'rt-1', tipo: 'tickets', periodo: '2026-W48', sha256: 'abc', nomeDoArquivo: 't.csv', linhas: 2 } };
      },
    });
    const u = usuario();
    render(<RetornoOficialDoMqd perfil={IGOR} />);
    expect(await screen.findByText('Nenhum retorno oficial carregado.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Carregar' })).toBeDisabled();

    await u.selectOptions(screen.getByLabelText('Tipo'), 'tickets');
    await u.upload(screen.getByLabelText('Arquivo (CSV, até 5 MB)'), new File(['codigo,family\nT1,accounts\n'], 't.csv', { type: 'text/csv' }));
    await u.click(screen.getByRole('button', { name: 'Carregar' }));

    expect(await screen.findByText(/Arquivo t\.csv registrado \(2 linhas, período 2026-W48\)\. SHA-256 abc\./)).toBeInTheDocument();
    const pedido = pedidos.find((p) => p.metodo === 'POST')!;
    const formulario = pedido.corpo as FormData;
    expect(formulario.get('tipo')).toBe('tickets');
    expect(formulario.get('motivo')).toBe('Mudança de teste feita pelo portal, sem motivo informado.');
    expect((formulario.get('arquivo') as File).name).toBe('t.csv');
    expect(pedido.cabecalhos['Content-Type']).toBeUndefined();
    const cargas = await screen.findByRole('table', { name: 'Cargas' });
    expect(within(cargas).getByText('Tickets semanais')).toBeInTheDocument();
    expect(within(cargas).getByText('IQD mensal')).toBeInTheDocument();
  });

  it('arquivo vazio não carrega; recusa do MQD aparece embaixo; lista fora do ar', async () => {
    bffFalso({
      'GET /v1/mqd/retornos-oficiais': { status: 503, corpo: { type: 'x', title: 'MQD fora.', status: 503 } },
      'POST /v1/mqd/retornos-oficiais': (() => {
        let vez = 0;
        return () => {
          vez += 1;
          return vez === 1
            ? { status: 409, corpo: { type: 'x', title: 'Este arquivo já foi carregado.', status: 409 } }
            : { status: 201, corpo: { id: 'rt-2', tipo: 'iqd', nomeDoArquivo: 'i.csv', linhas: 1, sha256: 'def' } };
        };
      })(),
    });
    const u = usuario();
    render(<RetornoOficialDoMqd perfil={IGOR} />);
    expect(await screen.findByText('MQD fora.')).toBeInTheDocument();
    await u.upload(screen.getByLabelText('Arquivo (CSV, até 5 MB)'), new File([''], 'vazio.csv', { type: 'text/csv' }));
    expect(screen.getByText('Escolha o arquivo do retorno oficial.')).toBeInTheDocument();
    await u.upload(screen.getByLabelText('Arquivo (CSV, até 5 MB)'), new File(['a'], 'i.csv', { type: 'text/csv' }));
    await u.click(screen.getByRole('button', { name: 'Carregar' }));
    expect(await screen.findByText('Este arquivo já foi carregado.')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Carregar' }));
    expect(await screen.findByText(/Arquivo i\.csv registrado \(1 linha, período —\)/)).toBeInTheDocument();
    expect((screen.getByLabelText('Arquivo (CSV, até 5 MB)') as HTMLInputElement).files).toHaveLength(0);
  });
});

describe('T16 reprocessar', () => {
  it('pede com período, régua e motivo e acompanha até concluir', async () => {
    let leituras = 0;
    const pedidos = bffFalso({
      'POST /v1/mqd/reprocessamentos': { status: 202, corpo: { id: 'rp-1', estado: 'pendente', lidas: 0, gravadas: 0 } },
      'GET /v1/mqd/reprocessamentos/rp-1': () => {
        leituras += 1;
        return leituras === 1 ? 'sem-resposta' : { corpo: { id: 'rp-1', estado: 'concluido', lidas: 45, gravadas: 45 } };
      },
    });
    const u = usuario();
    render(<ReprocessarNoMqd perfil={IGOR} intervaloMs={20} />);
    expect(screen.getByRole('button', { name: 'Reprocessar' })).toBeDisabled();
    const { fireEvent } = await import('@testing-library/react');
    fireEvent.change(screen.getByLabelText('De (UTC)'), { target: { value: '2026-12-02' } });
    fireEvent.change(screen.getByLabelText('Até (UTC, sem incluir o dia)'), { target: { value: '2026-12-01' } });
    expect(screen.getByText('O fim do período precisa ser depois do início.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Até (UTC, sem incluir o dia)'), { target: { value: '2026-12-03' } });
    await u.type(screen.getByLabelText('Régua (reguaId)'), '7f736742');
    await u.type(screen.getByLabelText('Motivo'), 'régua corrigida na spec 011');
    await u.click(screen.getByRole('button', { name: 'Reprocessar' }));

    expect(await screen.findByText('Na fila')).toBeInTheDocument();
    expect(await screen.findByText('Concluído', {}, { timeout: 2000 })).toBeInTheDocument();
    expect(screen.getByText('45 respostas lidas, 45 gravadas.')).toBeInTheDocument();
    expect(pedidos.find((p) => p.metodo === 'POST')!.corpo).toEqual({
      de: '2026-12-02T00:00:00.000Z',
      ate: '2026-12-03T00:00:00.000Z',
      reguaId: '7f736742',
      motivo: 'régua corrigida na spec 011',
    });
  });

  it('recusa do MQD e reprocessamento que falha', async () => {
    let tentativa = 0;
    bffFalso({
      'POST /v1/mqd/reprocessamentos': () => {
        tentativa += 1;
        return tentativa === 1
          ? { status: 422, corpo: { type: 'x', title: 'A régua não existe.', status: 422 } }
          : { status: 202, corpo: { id: 'rp-2', estado: 'falhou', erro: 'log vencido' } };
      },
    });
    const u = usuario();
    render(<ReprocessarNoMqd perfil={IGOR} />);
    const { fireEvent } = await import('@testing-library/react');
    fireEvent.change(screen.getByLabelText('De (UTC)'), { target: { value: '2026-12-01' } });
    fireEvent.change(screen.getByLabelText('Até (UTC, sem incluir o dia)'), { target: { value: '2026-12-02' } });
    await u.type(screen.getByLabelText('Régua (reguaId)'), 'x');
    await u.click(screen.getByRole('button', { name: 'Reprocessar' }));
    expect(await screen.findByText('A régua não existe.')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Reprocessar' }));
    expect(await screen.findByText('Falhou')).toBeInTheDocument();
    expect(screen.getByText('log vencido')).toBeInTheDocument();
    expect(screen.getByText('0 respostas lidas, 0 gravadas.')).toBeInTheDocument();
  });
});

describe('menu MQD no portal', () => {
  it('abre a prévia do IQD pelo menu', async () => {
    fixarAgora();
    bffFalso({
      'GET /v1/eu': { corpo: EU_ENGENHARIA },
      'GET /v1/situacao': { corpo: SITUACAO },
      [`GET /v1/mqd/previa-iqd?mes=${MES}`]: { corpo: PREVIA },
      'GET /v1/mqd/saude': { corpo: SAUDE },
      [`GET /v1/mqd/conformidade?role=SERVER&${H1}&granularidade=minuto`]: { corpo: { itens: [] } },
      [`GET /v1/mqd/instituicoes?${H1}`]: { corpo: { itens: [] } },
      [`GET /v1/mqd/erros?${H1}`]: { corpo: { itens: [] } },
      'GET /v1/mqd/alertas?estado=aberto': { corpo: { itens: [] } },
      'GET /v1/mqd/retornos-oficiais': { corpo: { itens: [] } },
    });
    const u = usuario();
    render(<App />);
    for (const [menu, titulo] of [
      ['Prévia do IQD', 'MQD › Prévia do IQD'],
      ['Conformidade por endpoint', 'MQD › Conformidade por endpoint'],
      ['Outras instituições', 'MQD › Outras instituições'],
      ['Erros', 'MQD › Erros'],
      ['Alertas', 'MQD › Alertas'],
      ['Retorno oficial', 'MQD › Retorno oficial'],
      ['Reprocessar', 'MQD › Reprocessar'],
    ] as const) {
      await u.click(await screen.findByRole('button', { name: menu }));
      expect(await screen.findByRole('heading', { name: titulo })).toBeInTheDocument();
    }
  });
});
