import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { PERFIS } from '../logica/perfis';
import { bffFalso } from '../testes/bffFalso';
import { OcorrenciasDoPcm } from './Ocorrencias';
import { InvestigarChamada, MetasDoPcm, VisaoGeralDoPcm } from './Pcm';

const IGOR = PERFIS[1]!;
const FAPI = '6f1c2d3e-0000-4000-8000-000000000001';
const ALFA = '5a17c312-66de-4249-a161-e8939fa6b129';

const indicador = (organizacao: string, nome: string | null, codigo: string, valor: number, cor: string, situacao = 'fechado') => ({
  dia: '2026-12-03',
  organizacao,
  organizacaoNome: nome,
  indicador: codigo,
  valor,
  metaInterna: codigo === 'limites_por_dia' ? 50 : 0.98,
  metaOficial: codigo === 'limites_por_dia' ? null : 0.95,
  cor,
  situacao,
});

function Hospedeira({ tela, inicial = {} }: { tela: 'T20' | 'T23'; inicial?: Record<string, string> }) {
  const [estado, setEstado] = useState<{ codigo: string; parametros: Record<string, string> }>({ codigo: tela, parametros: inicial });
  const ir = (codigo: string, parametros: Record<string, string>) => setEstado({ codigo, parametros });
  if (estado.codigo === 'T20') {
    return <VisaoGeralDoPcm perfil={IGOR} parametros={estado.parametros} ir={ir} />;
  }
  if (estado.codigo === 'T23') {
    return <InvestigarChamada perfil={IGOR} parametros={estado.parametros} ir={ir} />;
  }
  return <p>{`${estado.codigo} ${JSON.stringify(estado.parametros)}`}</p>;
}

describe('T20 visão geral do PCM', () => {
  it('mostra os bancos com a cor, as ocorrências abertas e troca o dia', async () => {
    bffFalso({
      'GET /v1/pcm/indicadores?dia=2026-12-03': {
        corpo: {
          itens: [
            indicador(ALFA, 'Banco Alfa', 'disponibilidade_diaria', 0.97, 'amarelo'),
            indicador(ALFA, 'Banco Alfa', 'limites_por_dia', 12, 'verde'),
            indicador('b', 'Banco Beta', 'sucesso', 0.99, 'verde', 'provisorio'),
          ],
        },
      },
      'GET /v1/pcm/indicadores?dia=2026-12-02': { corpo: { itens: [] } },
      'GET /v1/pcm/ocorrencias?estado=ABERTA': { corpo: { itens: [{ ocorrenciaId: 'o1', nivel: 'vermelho' }, { ocorrenciaId: 'o2', nivel: 'amarelo' }], proximoCursor: '2' } },
    });
    const u = userEvent.setup();
    render(<Hospedeira tela="T20" inicial={{ dia: '2026-12-03' }} />);
    const tabela = await screen.findByRole('table', { name: 'Indicadores por banco' });
    const linhas = within(tabela).getAllByRole('row');
    expect(linhas[1]).toHaveTextContent('Banco Alfa');
    expect(within(linhas[1]!).getByText('97,00%').closest('td')).toHaveAttribute('title', 'interna 98,00% · oficial 95,00%');
    expect(within(linhas[2]!).getByText('99,00%')).toBeInTheDocument();
    expect(screen.getByText('2 bancos: 1 no amarelo e 1 no verde.')).toBeInTheDocument();
    expect(screen.getByText('provisório: o dia ainda está aberto')).toBeInTheDocument();
    expect(await screen.findByText(/no vermelho\)/)).toHaveTextContent('(entre as primeiras, 1 no vermelho)');
    expect(screen.getByRole('button', { name: 'mais de 2 ocorrências abertas' })).toBeInTheDocument();

    await u.click(within(tabela).getByRole('button', { name: 'Banco Alfa' }));
    expect(screen.getByText(`T27 {"banco":"${ALFA}","mes":"2026-12"}`)).toBeInTheDocument();
  });

  it('dia sem chamada, uma ocorrência só e o erro do BFF', async () => {
    bffFalso({
      'GET /v1/pcm/indicadores?dia=2026-12-02': { corpo: { itens: [] } },
      'GET /v1/pcm/indicadores?dia=2026-12-01': { status: 503, corpo: { type: 'x', title: 'PCM fora.', status: 503 } },
      'GET /v1/pcm/ocorrencias?estado=ABERTA': { corpo: { itens: [{ ocorrenciaId: 'o1', nivel: 'amarelo' }] } },
    });
    const u = userEvent.setup();
    render(<Hospedeira tela="T20" inicial={{ dia: '2026-12-02' }} />);
    expect(await screen.findByText('Nenhuma chamada medida em 02/12/2026.')).toBeInTheDocument();
    await u.click(await screen.findByRole('button', { name: '1 ocorrência aberta' }));
    expect(screen.getByText('T22 {"estado":"ABERTA"}')).toBeInTheDocument();
  });

  it('o dia de hoje sai do relógio e o erro do BFF aparece', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-01T12:00:00Z'));
    bffFalso({
      'GET /v1/pcm/indicadores?dia=2026-12-01': { status: 503, corpo: { type: 'x', title: 'PCM fora.', status: 503 } },
      'GET /v1/pcm/ocorrencias?estado=ABERTA': { corpo: { itens: [] } },
    });
    render(<Hospedeira tela="T20" />);
    expect(await screen.findByText('PCM fora.')).toBeInTheDocument();
    expect(await screen.findByText('0 ocorrências abertas')).toBeInTheDocument();
    vi.useRealTimers();
  });
});

describe('T23 investigar chamada', () => {
  it('investiga com o PCM e o MQD e abre a ocorrência', async () => {
    bffFalso({
      [`GET /v1/engenharia/chamadas/${FAPI}`]: {
        corpo: {
          fapiInteractionId: FAPI,
          medicoes: [
            { eventId: 'e1', role: 'CLIENT', timestamp: '2026-12-03T13:00:00.000Z', endpoint: '/open-banking/accounts/v2/accounts', httpMethod: 'GET', statusCode: 504, processTimespan: 3100, outcome: 'response', attempt: 1, errorCodes: ['TIMEOUT_UPSTREAM'] },
            { role: 'SERVER', timestamp: '2026-12-03T13:00:01.000Z', endpoint: null, httpMethod: 'GET', statusCode: null, attempt: 2 },
          ],
          ocorrencias: [{ ocorrenciaId: 'o1', validacao: 'VAL-65', estado: 'ABERTA', nivel: 'vermelho' }],
          mqd: { resultado: 'invalid', motivo: 'campo fora do padrão', regua: { versaoSpec: '2.0.0' }, erros: [{ campo: 'data.amount', tipoOficial: 'pattern' }, { campo: 'data.id' }] },
          avisos: [{ modulo: 'pcm', texto: 'Aviso de teste.' }],
        },
      },
    });
    const u = userEvent.setup();
    render(<Hospedeira tela="T23" />);
    expect(screen.getByRole('button', { name: 'Investigar' })).toBeDisabled();
    await u.type(screen.getByLabelText('fapiInteractionId'), FAPI);
    await u.click(screen.getByRole('button', { name: 'Investigar' }));
    const medicoes = await screen.findByRole('table', { name: 'Medições' });
    expect(within(medicoes).getByText('TIMEOUT_UPSTREAM')).toBeInTheDocument();
    expect(within(medicoes).getByText('3.100 ms')).toBeInTheDocument();
    expect(within(medicoes).getByText('Transmissora')).toBeInTheDocument();
    expect(within(medicoes).getByText('GET endpoint desconhecido')).toBeInTheDocument();
    expect(screen.getByText('Aviso de teste.')).toBeInTheDocument();
    expect(screen.getByText(/campo fora do padrão · spec 2.0.0/)).toBeInTheDocument();
    expect(screen.getByText('data.amount')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'VAL-65 · Dia não conforme no tempo de resposta' }));
    expect(screen.getByText('T22 {"estado":"","ocorrencia":"o1"}')).toBeInTheDocument();
  });

  it('chamada só no MQD, UUID inválido e chamada desconhecida', async () => {
    const outro = '6f1c2d3e-0000-4000-8000-000000000002';
    bffFalso({
      [`GET /v1/engenharia/chamadas/${FAPI}`]: { corpo: { fapiInteractionId: FAPI, medicoes: [], ocorrencias: [], mqd: null } },
      [`GET /v1/engenharia/chamadas/${outro}`]: { status: 404, corpo: { type: 'x', title: 'Não encontrada.', status: 404 } },
    });
    const { unmount } = render(<Hospedeira tela="T23" inicial={{ fapi: FAPI }} />);
    expect(await screen.findByText('O Validador PCM não mediu esta chamada nos últimos 90 dias.')).toBeInTheDocument();
    expect(screen.getByText('A chamada não é exemplo de nenhuma ocorrência.')).toBeInTheDocument();
    expect(screen.getByText('Sem validação no MQD')).toBeInTheDocument();
    unmount();
    const segundo = render(<Hospedeira tela="T23" inicial={{ fapi: 'abc' }} />);
    expect(screen.getByText(/O fapiInteractionId é um UUID/)).toBeInTheDocument();
    segundo.unmount();
    render(<Hospedeira tela="T23" inicial={{ fapi: outro }} />);
    expect(await screen.findByText('Não encontrada.')).toBeInTheDocument();
  });
});

const METAS = {
  chave: 'pcm.metas',
  versao: '"v1"',
  valor: {
    itens: [
      { indicador: 'disponibilidade_diaria', nome: 'Disponibilidade do dia', sentido: 'maior-melhor', metaOficial: 0.95, metaInterna: 0.98 },
      { indicador: 'limites_por_dia', nome: 'Limites no dia', sentido: 'menor-melhor', metaOficial: null, metaInterna: 50 },
    ],
  },
  ultimaMudanca: null,
};

describe('T25 regras e metas do PCM', () => {
  it('muda a meta interna com motivo e mostra a recusa', async () => {
    let vez = 0;
    const pedidos = bffFalso({
      'GET /v1/configuracao/itens/pcm.metas': () => ({
        corpo: vez === 0 ? METAS : { ...METAS, versao: '"v2"', ultimaMudanca: { usuario: 'igor.teste', motivo: 'subir a régua', em: '2026-12-04T12:00:00.000Z' } },
      }),
      'PUT /v1/configuracao/itens/pcm.metas': () => {
        vez += 1;
        return vez === 1 ? { corpo: { chave: 'pcm.metas', versao: '"v2"' } } : { status: 412, corpo: { type: 'x', title: 'Alguém mudou as metas antes.', status: 412 } };
      },
    });
    const u = userEvent.setup();
    render(<MetasDoPcm perfil={IGOR} podeAlterar />);
    const campo = await screen.findByLabelText('Meta interna de Disponibilidade do dia');
    expect(campo).toHaveValue('98');
    expect(screen.getByRole('button', { name: 'Salvar as metas' })).toBeDisabled();
    await u.clear(campo);
    await u.type(campo, '90');
    expect(screen.getByText('A meta interna não pode ser mais frouxa que a oficial (95%).')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Salvar as metas' })).toBeDisabled();
    await u.clear(campo);
    await u.type(campo, '99');
    await u.type(screen.getByLabelText('Motivo da mudança'), 'subir a régua');
    await u.click(screen.getByRole('button', { name: 'Salvar as metas' }));
    expect(await screen.findByText(/Metas salvas/)).toBeInTheDocument();
    const put = pedidos.find((p) => p.metodo === 'PUT')!;
    expect(put.corpo).toEqual({ valor: { itens: [{ indicador: 'disponibilidade_diaria', metaInterna: 0.99 }] } });
    expect(decodeURIComponent(put.cabecalhos['X-Motivo']!)).toBe('subir a régua');
    expect(await screen.findByText(/última mudança: igor.teste/)).toBeInTheDocument();

    const limites = screen.getByLabelText('Meta interna de Limites no dia');
    await u.clear(limites);
    await u.type(limites, '40');
    await u.click(screen.getByRole('button', { name: 'Salvar as metas' }));
    expect(await screen.findByText('Alguém mudou as metas antes.')).toBeInTheDocument();
  });

  it('só leitura e erro do BFF', async () => {
    bffFalso({ 'GET /v1/configuracao/itens/pcm.metas': { corpo: { ...METAS, versao: null } } });
    const { unmount } = render(<MetasDoPcm perfil={IGOR} podeAlterar={false} />);
    expect(await screen.findByText('98,00%')).toBeInTheDocument();
    expect(screen.getByText('sem meta oficial')).toBeInTheDocument();
    expect(screen.getByText(/versão — · sem mudança pelo portal/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Salvar as metas' })).not.toBeInTheDocument();
    unmount();
    bffFalso({ 'GET /v1/configuracao/itens/pcm.metas': { status: 503, corpo: { type: 'x', title: 'PCM fora.', status: 503 } } });
    render(<MetasDoPcm perfil={IGOR} podeAlterar />);
    expect(await screen.findByText('PCM fora.')).toBeInTheDocument();
  });
});

describe('T22 leva à T23', () => {
  it('a chamada de exemplo abre a investigação', async () => {
    const ID = 'o1';
    bffFalso({
      'GET /v1/pcm/ocorrencias?estado=ABERTA': { corpo: { itens: [] } },
      [`GET /v1/pcm/ocorrencias/${ID}`]: {
        corpo: { ocorrenciaId: ID, validacao: 'VAL-65', severidade: 'alta', estado: 'ABERTA', organizacao: 'org', endpoint: '/x', httpMethod: 'GET', dia: '2026-12-03', contagem: 1, evidencias: [FAPI] },
      },
    });
    const investigar = vi.fn();
    const u = userEvent.setup();
    render(<OcorrenciasDoPcm perfil={IGOR} parametros={{ ocorrencia: ID }} abrir={() => {}} investigar={investigar} />);
    await u.click(await screen.findByRole('button', { name: 'Investigar' }));
    expect(investigar).toHaveBeenCalledWith(FAPI);
  });
});
