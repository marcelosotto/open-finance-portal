import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { PERFIS } from '../logica/perfis';
import { bffFalso } from '../testes/bffFalso';
import { DesempenhoDasTransmissoras } from './Desempenho';

const IGOR = PERFIS[1]!;
const ALFA = '5a17c312-66de-4249-a161-e8939fa6b129';
const ENDPOINT = '/open-banking/loans/v2/contracts/{contractId}/payments';
const LIMITES = { '429': 1, '423': 0, '529': 2, '202': 3 };
const MES = '2026-12';

const BANCOS = {
  base: 'medicao-da-instituicao',
  mes: MES,
  situacao: 'provisorio',
  itens: [
    {
      organisationId: ALFA,
      nome: 'Banco Alfa',
      chamadas: 1627,
      conformes: 9,
      dentroDaTolerancia: 3,
      naoConformes: 3,
      disponibilidadeDoMes: 0.8662,
      disponibilidadeLonga: 0.8662,
      situacaoDaDisponibilidadeLonga: 'nao-conforme',
      piorP95: { p95: 2050, sla: 1500, endpoint: ENDPOINT, httpMethod: 'GET', versao: 'v2' },
      limites: LIMITES,
    },
    { organisationId: 'org-2', nome: null, chamadas: 10, conformes: 1, dentroDaTolerancia: 0, naoConformes: 0, disponibilidadeDoMes: 1, disponibilidadeLonga: null, piorP95: null, limites: LIMITES },
    { organisationId: 'org-3', nome: 'Banco Gama', chamadas: 10, conformes: 0, dentroDaTolerancia: 1, naoConformes: 0, disponibilidadeDoMes: null, disponibilidadeLonga: null, piorP95: null, limites: LIMITES },
  ],
};

const ENDPOINTS = {
  base: 'medicao-da-instituicao',
  mes: MES,
  organisationId: ALFA,
  nome: 'Banco Alfa',
  itens: [
    {
      endpoint: ENDPOINT,
      httpMethod: 'GET',
      versao: 'v2',
      frequencyClass: 'alta',
      sla: 1500,
      chamadas: 108,
      disponibilidade: 0.85,
      p95DoPiorDia: 2050,
      situacaoDoMes: 'nao-conforme',
      emRisco: false,
      dias: [
        { dia: '2026-12-03', situacaoDoTempo: 'conforme' },
        { dia: '2026-12-04', situacaoDoTempo: 'nao-conforme' },
      ],
      limites: LIMITES,
    },
    { endpoint: '', httpMethod: 'GET', versao: '', frequencyClass: '', sla: null, chamadas: 2, disponibilidade: null, p95DoPiorDia: null, situacaoDoMes: 'conforme', emRisco: false, dias: [], limites: LIMITES },
  ],
};

const dia = (d: string, extra: Record<string, unknown> = {}) => ({
  dia: d,
  situacao: 'fechado',
  chamadas: 108,
  chamadasDoP95: 92,
  p95: 2050,
  sla: 1500,
  situacaoDoTempo: 'nao-conforme',
  disponibilidade: 0.85,
  situacaoDaDisponibilidade: 'nao-conforme',
  sucessos: 92,
  erros: 16,
  recusas: 2,
  limites: LIMITES,
  validacoes: ['VAL-65', 'VAL-67'],
  ...extra,
});

const grupo = `transmissora=${ALFA}&endpoint=${encodeURIComponent(ENDPOINT)}&metodo=GET&versao=v2`;
const horas = { base: 'medicao-da-instituicao', dia: '2026-12-04', itens: Array.from({ length: 24 }, (_, h) => ({ hora: h, chamadas: h === 11 ? 10 : 0, erros: h === 11 ? 2 : 0, disponibilidade: h === 11 ? 0.8 : null, p95: h === 11 ? 2050 : null, limites: LIMITES })) };
const ERRO = { tipo: 'erro', statusCode: 503, errorCode: 'SERVICE_UNAVAILABLE', outcome: 'response', ocorrencias: 582, primeiraEm: '2026-12-04T10:00:00.000Z', ultimaEm: '2026-12-04T15:00:00.000Z', aindaAcontecendo: true };
const CHAMADA = { fapiInteractionId: 'dfe96fe6-0000-4000-8000-000000000001', timestamp: '2026-12-04T11:20:00.000Z', statusCode: 200, outcome: 'response', processTimespan: 2108, attempt: 1, correlationId: null };

/** A tela com o endereço na memória, como o App faz com o hash. */
function Hospedeira({ inicio = {} }: { inicio?: Record<string, string> }) {
  const [parametros, setParametros] = useState<Record<string, string>>(inicio);
  return <DesempenhoDasTransmissoras perfil={IGOR} parametros={parametros} abrir={setParametros} />;
}

describe('T27 desempenho das transmissoras', () => {
  it('do banco até as chamadas mais lentas e o erro, voltando pela trilha', async () => {
    const pedidos = bffFalso({
      [`GET /v1/pcm/desempenho/transmissoras?mes=${MES}`]: { corpo: BANCOS },
      [`GET /v1/pcm/desempenho/endpoints?mes=${MES}&transmissora=${ALFA}`]: { corpo: ENDPOINTS },
      [`GET /v1/pcm/desempenho/dias?mes=${MES}&${grupo}`]: { corpo: { base: 'x', mes: MES, itens: [dia('2026-12-03', { situacaoDoTempo: 'conforme', situacaoDaDisponibilidade: 'conforme', validacoes: [] }), dia('2026-12-04', { situacao: 'provisorio', sla: null })] } },
      [`GET /v1/pcm/desempenho/horas?dia=2026-12-04&${grupo}`]: { corpo: horas },
      [`GET /v1/pcm/desempenho/horas?dia=2026-12-03&${grupo}`]: { corpo: horas },
      [`GET /v1/pcm/desempenho/erros?de=2026-12-04T00%3A00%3A00.000Z&ate=2026-12-05T00%3A00%3A00.000Z&transmissora=${ALFA}&endpoint=${encodeURIComponent(ENDPOINT)}&metodo=GET`]: { corpo: { base: 'x', itens: [ERRO] } },
      [`GET /v1/pcm/desempenho/erros?de=2026-12-03T00%3A00%3A00.000Z&ate=2026-12-04T00%3A00%3A00.000Z&transmissora=${ALFA}&endpoint=${encodeURIComponent(ENDPOINT)}&metodo=GET`]: { corpo: { base: 'x', itens: [] } },
      [`GET /v1/pcm/desempenho/evidencias?dia=2026-12-04&${grupo}&lentas=true`]: { corpo: { base: 'x', itens: [CHAMADA, { ...CHAMADA, fapiInteractionId: 'f2', statusCode: null, outcome: 'timeout' }] } },
      [`GET /v1/pcm/desempenho/evidencias?dia=2026-12-04&${grupo}&errorCode=SERVICE_UNAVAILABLE`]: { corpo: { base: 'x', itens: [] } },
    });
    const u = userEvent.setup();
    render(<Hospedeira inicio={{ mes: MES }} />);

    const bancos = await screen.findByRole('table', { name: 'Bancos' });
    expect(within(bancos).getByText('Banco Alfa')).toBeInTheDocument();
    expect(within(bancos).getByText('org-2')).toBeInTheDocument();
    expect(within(bancos).getByText('2.050 ms (SLA 1.500 ms)')).toBeInTheDocument();
    expect(within(bancos).getByText('3 não conformes')).toBeInTheDocument();
    expect(screen.getByText('Mês aberto: os números de hoje e do mês são provisórios.')).toBeInTheDocument();

    await u.click(within(bancos).getByRole('button', { name: 'Abrir Banco Alfa' }));
    const endpoints = await screen.findByRole('table', { name: 'Endpoints' });
    expect(within(endpoints).getByText(`GET ${ENDPOINT} (v2)`)).toBeInTheDocument();
    expect(within(endpoints).getByText('GET endpoint desconhecido')).toBeInTheDocument();
    expect(within(endpoints).getByTitle('04/12/2026: Não conforme')).toBeInTheDocument();
    expect(within(screen.getByRole('navigation', { name: 'Trilha' })).getByText('Banco Alfa')).toBeInTheDocument();

    await u.click(within(endpoints).getByRole('button', { name: `Abrir GET ${ENDPOINT} (v2)` }));
    const dias = await screen.findByRole('table', { name: 'Dias' });
    expect(within(dias).getByText('VAL-65, VAL-67')).toBeInTheDocument();
    expect(within(dias).getByText(/provisório/)).toBeInTheDocument();
    expect(await screen.findByRole('figure', { name: 'Chamadas por hora' })).toBeInTheDocument();
    const erros = await screen.findByRole('table', { name: 'Erros do dia' });
    expect(within(erros).getByText('503 SERVICE_UNAVAILABLE')).toBeInTheDocument();
    expect(within(erros).getByText(/ainda acontecendo/)).toBeInTheDocument();

    await u.click(screen.getByRole('button', { name: 'Ver as 5 chamadas mais lentas do dia' }));
    const chamadas = await screen.findByRole('table', { name: 'Chamadas de exemplo' });
    expect(within(chamadas).getByText(CHAMADA.fapiInteractionId)).toBeInTheDocument();
    expect(within(chamadas).getByText('timeout')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Trilha' })).toHaveTextContent('04/12/2026 › chamadas');

    await u.click(within(screen.getByRole('navigation', { name: 'Trilha' })).getByRole('button', { name: `GET ${ENDPOINT} (v2)` }));
    await u.click(within(await screen.findByRole('table', { name: 'Erros do dia' })).getByRole('button', { name: 'Ver chamadas de 503 SERVICE_UNAVAILABLE' }));
    expect(await screen.findByText('Nenhuma chamada com este filtro no dia.')).toBeInTheDocument();

    await u.click(within(screen.getByRole('navigation', { name: 'Trilha' })).getByRole('button', { name: `GET ${ENDPOINT} (v2)` }));
    await u.click(within(await screen.findByRole('table', { name: 'Dias' })).getByRole('button', { name: 'Ver o dia 03/12/2026' }));
    expect(await screen.findByText('Nenhum erro, recusa ou limite neste dia.')).toBeInTheDocument();

    await u.click(within(screen.getByRole('navigation', { name: 'Trilha' })).getByRole('button', { name: 'Desempenho' }));
    expect(await screen.findByRole('table', { name: 'Bancos' })).toBeInTheDocument();
    expect(pedidos.every((p) => p.cabecalhos['X-Perfil-Teste'] === 'engenharia')).toBe(true);
  });

  it('vazios e o erro do BFF', async () => {
    bffFalso({
      [`GET /v1/pcm/desempenho/transmissoras?mes=2026-11`]: { corpo: { base: 'x', mes: '2026-11', situacao: 'fechado', itens: [] } },
      [`GET /v1/pcm/desempenho/endpoints?mes=2026-11&transmissora=${ALFA}`]: { corpo: { base: 'x', itens: [] } },
      [`GET /v1/pcm/desempenho/dias?mes=2026-11&transmissora=${ALFA}&endpoint=&metodo=GET&versao=`]: { corpo: { base: 'x', itens: [] } },
      [`GET /v1/pcm/desempenho/transmissoras?mes=2026-10`]: { status: 503, corpo: { type: 'x', title: 'PCM fora.', status: 503 } },
    });
    const u = userEvent.setup();
    const { unmount } = render(<Hospedeira inicio={{ mes: '2026-11' }} />);
    expect(await screen.findByText('Nenhuma chamada medida em novembro de 2026.')).toBeInTheDocument();
    unmount();

    const segundo = render(<Hospedeira inicio={{ mes: '2026-11', banco: ALFA }} />);
    expect(await screen.findByText('Nenhuma chamada a este banco em novembro de 2026.')).toBeInTheDocument();
    segundo.unmount();

    const terceiro = render(<Hospedeira inicio={{ mes: '2026-11', banco: ALFA, endpoint: '', metodo: 'GET', versao: '' }} />);
    expect(await screen.findByText('Nenhuma chamada a este endpoint em novembro de 2026.')).toBeInTheDocument();
    terceiro.unmount();

    render(<Hospedeira inicio={{ mes: '2026-11' }} />);
    await screen.findByText('Nenhuma chamada medida em novembro de 2026.');
    await u.selectOptions(screen.getByLabelText('Mês'), '2026-10');
    expect(await screen.findByText('PCM fora.')).toBeInTheDocument();
  });
});
