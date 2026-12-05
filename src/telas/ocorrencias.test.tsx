import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { PERFIS } from '../logica/perfis';
import { bffFalso } from '../testes/bffFalso';
import { OcorrenciasDoPcm } from './Ocorrencias';

const IGOR = PERFIS[1]!;
const ID = '11111111-0000-4000-8000-000000000001';
const OCORRENCIA = {
  ocorrenciaId: ID,
  validacao: 'VAL-65',
  severidade: 'critica',
  nivel: 'vermelho',
  estado: 'ABERTA',
  organizacao: 'org-1',
  organizacaoNome: 'Banco Alfa',
  endpoint: '/open-banking/loans/v2/contracts/{contractId}/payments',
  httpMethod: 'GET',
  apiVersion: 'v2',
  descricao: 'P95 de 2050 ms acima do SLA de 1500 ms com a tolerância de 20%',
  dia: '2026-12-04',
  primeiroDia: '2026-12-03',
  dias: [
    { dia: '2026-12-03', contagem: 40 },
    { dia: '2026-12-04', contagem: 57 },
  ],
  contagem: 97,
  evidencias: ['dfe96fe6-fe99-4c00-ad3e-c8defb1637c0'],
  alertas: [{ quando: '2026-12-04T17:50:00.000Z', nivel: 'vermelho', destinos: ['painel', 'chat', 'incidentes', 'conformidade'] }],
  historico: [{ quando: '2026-12-04T17:49:00.000Z', usuario: 'validador-pcm', motivo: 'P95 acima', antes: null, depois: 'ABERTA' }],
};

function Hospedeira({ podeTratar = true }: { podeTratar?: boolean }) {
  const [parametros, setParametros] = useState<Record<string, string>>({});
  return <OcorrenciasDoPcm perfil={IGOR} parametros={parametros} abrir={setParametros} podeTratar={podeTratar} />;
}

describe('T22 ocorrências do PCM', () => {
  it('lista, abre o detalhe e assume com motivo e If-Match', async () => {
    let estado = 'ABERTA';
    const pedidos = bffFalso({
      'GET /v1/pcm/ocorrencias?estado=ABERTA': { corpo: { itens: [OCORRENCIA] } },
      'GET /v1/pcm/ocorrencias?estado=ABERTA&severidade=critica': { corpo: { itens: [] } },
      [`GET /v1/pcm/ocorrencias/${ID}`]: () => ({ corpo: { ...OCORRENCIA, estado, historico: estado === 'ABERTA' ? OCORRENCIA.historico : [...OCORRENCIA.historico, { quando: '2026-12-04T18:00:00.000Z', usuario: 'igor.teste', motivo: 'assumi o caso', antes: 'ABERTA', depois: 'EM_TRATAMENTO' }] } }),
      [`POST /v1/pcm/ocorrencias/${ID}/transicoes`]: () => {
        estado = 'EM_TRATAMENTO';
        return { corpo: { ...OCORRENCIA, estado } };
      },
    });
    const u = userEvent.setup();
    render(<Hospedeira />);
    const tabela = await screen.findByRole('table', { name: 'Ocorrências' });
    expect(within(tabela).getByText('VAL-65 · Dia não conforme no tempo de resposta')).toBeInTheDocument();
    expect(within(tabela).getByText('03/12/2026')).toBeInTheDocument();
    expect(within(tabela).getByText('04/12/2026')).toBeInTheDocument();
    expect(within(tabela).getByText('Crítica')).toBeInTheDocument();

    await u.click(within(tabela).getByRole('button', { name: /^Abrir VAL-65/ }));
    const detalhe = await screen.findByRole('dialog', { name: 'Ocorrência' });
    expect(await within(detalhe).findByText('painel, chat do time, ferramenta de incidentes e conformidade', { exact: false })).toBeInTheDocument();
    expect(within(detalhe).getByText('dfe96fe6-fe99-4c00-ad3e-c8defb1637c0')).toBeInTheDocument();
    expect(within(detalhe).getByText('04/12/2026: 57')).toBeInTheDocument();

    await u.type(within(detalhe).getByLabelText('Motivo'), 'assumi o caso');
    await u.click(within(detalhe).getByRole('button', { name: 'Assumir' }));
    expect(await within(detalhe).findByText('Ocorrência em tratamento.')).toBeInTheDocument();
    const transicao = pedidos.find((p) => p.metodo === 'POST')!;
    expect(transicao.corpo).toEqual({ para: 'EM_TRATAMENTO', motivo: 'assumi o caso' });
    expect(await within(detalhe).findByText(/assumi o caso/)).toBeInTheDocument();

    await u.click(within(detalhe).getByRole('button', { name: 'Fechar' }));
    await u.selectOptions(screen.getByLabelText('Severidade'), 'critica');
    expect(await screen.findByText('Nenhuma ocorrência com estes filtros.')).toBeInTheDocument();
  });

  it('recusa do BFF, detalhe sem permissão de tratar e ocorrência sumida', async () => {
    bffFalso({
      'GET /v1/pcm/ocorrencias?estado=ABERTA': { corpo: { itens: [{ ...OCORRENCIA, dias: undefined, primeiroDia: undefined, evidencias: [], alertas: [], historico: undefined, nivel: undefined, organizacaoNome: null, endpoint: '', httpMethod: '' }] } },
      [`GET /v1/pcm/ocorrencias/${ID}`]: { corpo: { ...OCORRENCIA, dias: undefined, evidencias: [], alertas: undefined, historico: undefined, descricao: undefined } },
      'GET /v1/pcm/ocorrencias': { status: 503, corpo: { type: 'x', title: 'PCM fora.', status: 503 } },
    });
    const u = userEvent.setup();
    render(<Hospedeira podeTratar={false} />);
    const tabela = await screen.findByRole('table', { name: 'Ocorrências' });
    expect(within(tabela).getByText('org-1 · todos os endpoints')).toBeInTheDocument();
    await u.click(within(tabela).getByRole('button', { name: /^Abrir/ }));
    const detalhe = await screen.findByRole('dialog', { name: 'Ocorrência' });
    expect(await within(detalhe).findByText('Validação agregada: sem chamada de exemplo.')).toBeInTheDocument();
    expect(within(detalhe).getByText('Nenhum alerta enviado ainda.')).toBeInTheDocument();
    expect(within(detalhe).queryByLabelText('Motivo')).not.toBeInTheDocument();
    await u.selectOptions(screen.getByLabelText('Estado'), '');
    expect(await screen.findByText('PCM fora.')).toBeInTheDocument();
  });

  it('a mudança recusada mostra o problema', async () => {
    bffFalso({
      'GET /v1/pcm/ocorrencias?estado=ABERTA': { corpo: { itens: [OCORRENCIA] } },
      [`GET /v1/pcm/ocorrencias/${ID}`]: { corpo: OCORRENCIA },
      [`POST /v1/pcm/ocorrencias/${ID}/transicoes`]: { status: 412, corpo: { type: 'x', title: 'Alguém mudou esta ocorrência agora.', status: 412 } },
      [`GET /v1/pcm/ocorrencias/${'nao-existe'}`]: { status: 404, corpo: { type: 'x', title: 'Não encontrada.', status: 404 } },
    });
    const u = userEvent.setup();
    render(<Hospedeira />);
    await u.click(within(await screen.findByRole('table', { name: 'Ocorrências' })).getByRole('button', { name: /^Abrir/ }));
    const detalhe = await screen.findByRole('dialog', { name: 'Ocorrência' });
    await u.click(await within(detalhe).findByRole('button', { name: 'Risco aceito' }));
    expect(await within(detalhe).findByText('Alguém mudou esta ocorrência agora.')).toBeInTheDocument();
  });
});
