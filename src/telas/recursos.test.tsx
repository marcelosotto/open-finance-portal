import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../App';
import { EU_ATENDIMENTO, REGISTROS_DAS_FATURAS, RESULTADO, SITUACAO, bffFalso } from '../testes/bffFalso';

const usuario = () => userEvent.setup();

const FATURAS = '/v1/atendimento/buscas/b1/registros?fluxoId=org-alfa%3Acartao%3Aalfa-cartao-001%3Afaturas';

type Rota = Parameters<typeof bffFalso>[0][string];

/** Busca o cliente e abre o produto do banco no painel lateral. */
async function abrirProduto(banco: string, produto: string, registros: Record<string, Rota> = {}) {
  const pedidos = bffFalso({
    'GET /v1/eu': { corpo: EU_ATENDIMENTO },
    'GET /v1/situacao': { corpo: SITUACAO },
    'POST /v1/atendimento/buscas': { corpo: RESULTADO },
    ...registros,
  });
  render(<App />);
  const u = usuario();
  await u.click(await screen.findByText('Busca do cliente'));
  await u.click(screen.getByLabelText('Protocolo'));
  await u.type(screen.getByLabelText('Protocolo', { selector: 'input[type="text"]' }), '8f2b6d1e-4c3a-4b8e-9f5d-2a1c7e9b0d34');
  await u.click(screen.getByRole('button', { name: 'Buscar' }));
  const artigo = within(await screen.findByRole('article', { name: banco }));
  await u.click(artigo.getByRole('button', { name: produto }));
  const painel = within(screen.getByRole('dialog', { name: `${produto} no ${banco}` }));
  return { u, painel, pedidos };
}

describe('T02 detalhe do produto: recursos e payload', () => {
  it('abre o produto e lista os recursos com os fluxos; fecha com Esc e pelo teclado', async () => {
    const { u, painel, pedidos } = await abrirProduto('Banco Alfa', 'Cartão de crédito');
    const primeiro = within(painel.getByRole('region', { name: 'Recurso alfa-cartao-001' }));
    expect(primeiro.getByText('CREDIT_CARD_ACCOUNT')).toBeInTheDocument();
    expect(primeiro.getByText('AVAILABLE')).toBeInTheDocument();
    const faturas = primeiro.getByRole('row', { name: /^Faturas/ });
    expect(within(faturas).getByText('20/11 às 10:15')).toBeInTheDocument();
    expect(within(faturas).getByText('Falhou')).toBeInTheDocument();
    expect(within(faturas).getByText('18/11/2026')).toBeInTheDocument();
    expect(within(primeiro.getByRole('row', { name: /^Limites/ })).getByText('Deu certo')).toBeInTheDocument();
    const segundo = within(painel.getByRole('region', { name: 'Recurso alfa-cartao-002' }));
    expect(segundo.getAllByText('—')).toHaveLength(4);
    expect(segundo.getByText('Ainda não coletou')).toBeInTheDocument();
    // Abrir o produto não chama o BFF: os recursos vieram na busca.
    expect(pedidos.some((p) => p.url.includes('/registros'))).toBe(false);

    await u.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    // O botão do produto também abre pelo teclado.
    screen.getByRole('button', { name: 'Cartão de crédito' }).focus();
    await u.keyboard('{Enter}');
    expect(screen.getByRole('dialog', { name: 'Cartão de crédito no Banco Alfa' })).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('produto sem recurso coletado diz isso; a seção "levou" não abre detalhe', async () => {
    const { painel } = await abrirProduto('Banco Delta', 'Câmbio');
    expect(painel.getByText('Ainda não há recurso coletado para este produto.')).toBeInTheDocument();
    expect(within(screen.getByRole('article', { name: 'Banco Gama' })).queryByRole('button', { name: 'Conta' })).toBeNull();
  });

  it('abre o payload do fluxo: cabeçalho, contagem, JSON formatado e copiar', async () => {
    const { u, painel, pedidos } = await abrirProduto('Banco Alfa', 'Cartão de crédito', { [`GET ${FATURAS}`]: { corpo: REGISTROS_DAS_FATURAS } });
    // O userEvent troca a área de transferência pela dele: o espião vem depois do setup.
    const escrever = vi.spyOn(navigator.clipboard, 'writeText');
    const recurso = within(painel.getByRole('region', { name: 'Recurso alfa-cartao-001' }));
    await u.click(recurso.getByRole('button', { name: 'Faturas' }));

    expect(await painel.findByText('Payload de Faturas')).toBeInTheDocument();
    const sobre = within(painel.getByLabelText('Sobre o payload'));
    expect(sobre.getByText('Faturas')).toBeInTheDocument();
    expect(sobre.getByText('alfa-cartao-001')).toBeInTheDocument();
    expect(sobre.getByText('20/11 às 10:15')).toBeInTheDocument();
    expect(painel.getByText('Mostrando 2 de 3 registros')).toBeInTheDocument();
    const primeiro = painel.getByLabelText('Registro 1');
    expect(primeiro.tagName).toBe('PRE');
    expect(primeiro.textContent).toBe(JSON.stringify(REGISTROS_DAS_FATURAS.registros[0]!.registro, null, 2));
    expect(painel.getByLabelText('Registro 2').textContent).toContain('fatura-alfa-02');
    const pedido = pedidos.find((p) => p.url === FATURAS)!;
    expect(pedido.metodo).toBe('GET');
    expect(pedido.cabecalhos).toMatchObject({ 'X-Perfil-Teste': 'atendimento' });

    await u.click(painel.getByRole('button', { name: 'Copiar' }));
    expect(escrever).toHaveBeenCalledWith(JSON.stringify(REGISTROS_DAS_FATURAS.registros.map((r) => r.registro), null, 2));
    expect(await painel.findByText('Copiado.')).toBeInTheDocument();

    await u.click(painel.getByRole('button', { name: 'Voltar aos recursos' }));
    expect(painel.getByRole('region', { name: 'Recurso alfa-cartao-001' })).toBeInTheDocument();
  });

  it('payload sem registros diz que a coleta não trouxe nada', async () => {
    const vazio = { ...REGISTROS_DAS_FATURAS, coletadoEm: null, total: 0, mostrados: 0, registros: [] };
    const { u, painel } = await abrirProduto('Banco Alfa', 'Cartão de crédito', { [`GET ${FATURAS}`]: { corpo: vazio } });
    await u.click(within(painel.getByRole('region', { name: 'Recurso alfa-cartao-001' })).getByRole('button', { name: 'Faturas' }));
    expect(await painel.findByText('A última coleta não trouxe registros.')).toBeInTheDocument();
    expect(painel.getByText('Mostrando 0 de 0 registros')).toBeInTheDocument();
    expect(painel.queryByRole('button', { name: 'Copiar' })).toBeNull();
  });

  it('fluxo sem payload não chama o BFF', async () => {
    const { u, painel, pedidos } = await abrirProduto('Banco Delta', 'Conta');
    await u.click(painel.getByRole('button', { name: 'Saldos' }));
    expect(painel.getByText('Este fluxo não guarda payload.')).toBeInTheDocument();
    expect(pedidos.some((p) => p.url.includes('/registros'))).toBe(false);
  });

  it('503: o dado bruto não está disponível neste ambiente', async () => {
    const { u, painel } = await abrirProduto('Banco Alfa', 'Cartão de crédito', {
      [`GET ${FATURAS}`]: { status: 503, corpo: { type: 'urn:backoffice:dado-bruto-indisponivel', title: 'Indisponível', status: 503 } },
    });
    await u.click(within(painel.getByRole('region', { name: 'Recurso alfa-cartao-001' })).getByRole('button', { name: 'Faturas' }));
    expect(await painel.findByText('O dado bruto não está disponível neste ambiente.')).toBeInTheDocument();
  });

  it('404: o fluxo não está nesta busca', async () => {
    const { u, painel } = await abrirProduto('Banco Alfa', 'Cartão de crédito', {
      [`GET ${FATURAS}`]: { status: 404, corpo: { type: 'urn:backoffice:nao-encontrado', title: 'Não encontrado', status: 404 } },
    });
    await u.click(within(painel.getByRole('region', { name: 'Recurso alfa-cartao-001' })).getByRole('button', { name: 'Faturas' }));
    expect(await painel.findByText('Não achamos esse fluxo nesta busca. Faça a busca de novo.')).toBeInTheDocument();
  });

  it('outro erro mostra a frase padrão do portal', async () => {
    const { u, painel } = await abrirProduto('Banco Alfa', 'Cartão de crédito');
    await u.click(within(painel.getByRole('region', { name: 'Recurso alfa-cartao-001' })).getByRole('button', { name: 'Faturas' }));
    expect(await painel.findByText('Não conseguimos carregar esta tela agora. Tente de novo em alguns minutos.')).toBeInTheDocument();
  });
});
