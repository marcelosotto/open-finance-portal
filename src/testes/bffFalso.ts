import { vi } from 'vitest';

export interface PedidoFeito {
  url: string;
  metodo: string;
  cabecalhos: Record<string, string>;
  corpo: unknown;
}

type Resposta = { status?: number; corpo?: unknown } | 'sem-resposta';

/** Um BFF falso no fetch: cada rota ("GET /v1/eu") devolve a resposta dada; guarda os pedidos feitos. */
export function bffFalso(rotas: Record<string, Resposta | ((pedido: PedidoFeito) => Resposta)>) {
  const pedidos: PedidoFeito[] = [];
  const fetchFalso = vi.fn(async (url: string, init?: RequestInit) => {
    const pedido: PedidoFeito = {
      url,
      metodo: init?.method ?? 'GET',
      cabecalhos: (init?.headers ?? {}) as Record<string, string>,
      corpo: typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body instanceof FormData ? init.body : undefined,
    };
    pedidos.push(pedido);
    const regra = rotas[`${pedido.metodo} ${url}`];
    const resposta = typeof regra === 'function' ? regra(pedido) : regra;
    if (resposta === undefined || resposta === 'sem-resposta') {
      throw new TypeError('Failed to fetch');
    }
    const status = resposta.status ?? 200;
    return new Response(resposta.corpo === undefined ? '' : JSON.stringify(resposta.corpo), {
      status,
      headers: { 'Content-Type': status >= 400 ? 'application/problem+json' : 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fetchFalso);
  return pedidos;
}

export const EU_ATENDIMENTO = {
  usuario: { id: 'bruna.teste', nome: 'bruna.teste' },
  perfis: ['atendimento'],
  modoLocal: true,
  menus: [
    {
      codigo: 'atendimento',
      nome: 'Atendimento',
      telas: [
        { codigo: 'T01', nome: 'Busca do cliente', acoes: ['fazer'] },
        { codigo: 'T02', nome: 'Resultado do cliente', acoes: ['ver'] },
        { codigo: 'T03', nome: 'Escalar para Engenharia', acoes: ['fazer'] },
      ],
    },
  ],
};

export const EU_ENGENHARIA = {
  usuario: { id: 'igor.teste', nome: 'igor.teste' },
  perfis: ['engenharia'],
  modoLocal: true,
  menus: [
    ...EU_ATENDIMENTO.menus,
    {
      codigo: 'mqd',
      nome: 'MQD',
      telas: [
        { codigo: 'T10', nome: 'Prévia do IQD', acoes: ['ver'] },
        { codigo: 'T11', nome: 'Conformidade por endpoint', acoes: ['ver'] },
        { codigo: 'T12', nome: 'Outras instituições', acoes: ['ver'] },
        { codigo: 'T13', nome: 'Erros', acoes: ['ver'] },
        { codigo: 'T14', nome: 'Alertas', acoes: ['ver', 'fazer'] },
        { codigo: 'T15', nome: 'Retorno oficial', acoes: ['fazer'] },
        { codigo: 'T16', nome: 'Reprocessar', acoes: ['fazer'] },
        { codigo: 'T17', nome: 'Configuração do MQD', acoes: ['ver', 'alterar'] },
      ],
    },
    {
      codigo: 'coletor',
      nome: 'Coletor',
      telas: [
        { codigo: 'T30', nome: 'Saúde', acoes: ['ver'] },
        { codigo: 'T31', nome: 'Fluxos com atenção', acoes: ['ver', 'fazer'] },
        { codigo: 'T34', nome: 'Agenda da coleta', acoes: ['ver'] },
        { codigo: 'T32', nome: 'Configuração do Coletor', acoes: ['ver', 'alterar'] },
        { codigo: 'T33', nome: 'Instituições e endpoints', acoes: ['ver', 'alterar'] },
      ],
    },
  ],
};

export const SITUACAO = {
  atualizadoEm: '2026-11-27T13:42:30.000Z',
  cor: 'amarelo',
  informacaoFaltando: true,
  frase: { codigo: 'ST-22', texto: 'Parte dos dados de outros bancos está chegando com atraso.' },
  blocos: [
    { codigo: 'coleta', nome: 'Coleta', cor: 'amarelo', frase: { codigo: 'ST-02', texto: 'O Banco Lento está demorando para responder.' }, desde: 'desde 08:15' },
    { codigo: 'simulador', nome: 'Simulador', cor: 'verde', frase: { codigo: 'ST-06', texto: 'Os bancos simulados estão respondendo.' }, desde: null },
    { codigo: 'mqd', nome: 'Qualidade (MQD)', cor: 'cinza', frase: { codigo: 'ST-08', texto: 'Ainda sem informação.' }, desde: null },
  ],
  bancos: [
    { banco: 'Banco Lento', cor: 'amarelo', frase: { codigo: 'ST-11', texto: 'Os dados chegam com atraso.' } },
    { banco: 'Banco Alfa', cor: 'verde', frase: { codigo: 'ST-10', texto: 'Tudo certo.' } },
  ],
  oQueDizer: { codigo: 'SD-02', texto: 'Os dados do Banco Lento podem demorar algumas horas para aparecer. Não é preciso fazer nada.' },
  resumoParaCopiar: 'Situação da plataforma em 27/11 às 10:42 (horário de Brasília)',
  versaoDoCatalogo: '2026.11-rascunho',
};

export const RESULTADO = {
  buscaId: 'b1',
  criterioMascarado: '***.456.789-**',
  periodo: { de: '2026-10-28T00:00:00.000Z', ate: '2026-11-27T00:00:00.000Z' },
  corGeral: 'amarelo',
  informacaoFaltando: false,
  secoes: [
    {
      direcao: 'trouxe',
      bancos: [
        {
          banco: 'Banco Alfa',
          cor: 'amarelo',
          produtos: [
            {
              produto: 'Cartão de crédito',
              cor: 'amarelo',
              motivo: { codigo: 'FR-12', texto: 'O Banco Alfa pediu para esperarmos um pouco.', quando: '2026-11-20T13:15:00.000Z', cor: 'amarelo', banco: 'Banco Alfa', produto: 'Cartão de crédito' },
              situacao: 'Falhou 3 vezes seguidas',
              coleta: { ultimaColetaEm: '2026-11-20T13:15:00.000Z', dadosAte: '2026-11-18', deuCerto: false, falhasSeguidas: 3, proximaTentativa: '2026-11-20T14:15:00.000Z' },
              recursos: [
                {
                  resourceId: 'alfa-cartao-001',
                  tipo: 'CREDIT_CARD_ACCOUNT',
                  status: 'AVAILABLE',
                  fluxos: [
                    { fluxoId: 'org-alfa:cartao:alfa-cartao-001:faturas', fluxo: 'faturas', nome: 'Faturas', ultimaColetaEm: '2026-11-20T13:15:00.000Z', deuCerto: false, dadosAte: '2026-11-18', temPayload: true },
                    { fluxoId: 'org-alfa:cartao:alfa-cartao-001:limites', fluxo: 'limites', nome: 'Limites', ultimaColetaEm: '2026-11-20T12:00:00.000Z', deuCerto: true, dadosAte: null, temPayload: false },
                  ],
                },
                { resourceId: 'alfa-cartao-002', tipo: null, status: null, fluxos: [{ fluxoId: 'org-alfa:cartao:alfa-cartao-002:faturas', fluxo: 'faturas', nome: 'Faturas', ultimaColetaEm: null, deuCerto: null, dadosAte: null, temPayload: true }] },
              ],
            },
            { produto: 'Conta', cor: 'cinza', motivo: null, situacao: 'Sem informação', coleta: null, recursos: [] },
          ],
        },
        {
          banco: 'Banco Delta',
          cor: 'verde',
          produtos: [
            { produto: 'Câmbio', cor: 'verde', motivo: { codigo: 'FR-02', texto: 'O cliente autorizou o compartilhamento dos dados de Câmbio do Banco Delta.', quando: '2026-11-19T12:00:00.000Z', cor: 'verde', banco: 'Banco Delta', produto: 'Câmbio' }, situacao: 'Sem coleta', coleta: null, recursos: [] },
            {
              produto: 'Conta',
              cor: 'verde',
              motivo: { codigo: 'FR-28', texto: 'Buscamos as transações de Conta no Banco Delta e deu tudo certo. Os dados estão atualizados até 20/11/2026.', quando: '2026-11-20T10:00:00.000Z', cor: 'verde', banco: 'Banco Delta', produto: 'Conta' },
              situacao: 'Em dia',
              coleta: { ultimaColetaEm: '2026-11-20T10:00:00.000Z', dadosAte: '2026-11-20', deuCerto: true, falhasSeguidas: 0, proximaTentativa: null },
              recursos: [
                {
                  resourceId: 'delta-conta-001',
                  tipo: 'CONTA_DEPOSITO_A_VISTA',
                  status: 'AVAILABLE',
                  fluxos: [
                    { fluxoId: 'org-delta:conta:delta-conta-001:transacoes', fluxo: 'transacoes', nome: 'Transações', ultimaColetaEm: '2026-11-20T10:00:00.000Z', deuCerto: true, dadosAte: '2026-11-20', temPayload: true },
                    { fluxoId: 'org-delta:conta:delta-conta-001:saldos', fluxo: 'saldos', nome: 'Saldos', ultimaColetaEm: '2026-11-20T10:00:00.000Z', deuCerto: true, dadosAte: null, temPayload: false },
                  ],
                },
              ],
            },
          ],
        },
        {
          banco: 'Banco Épsilon',
          cor: 'verde',
          produtos: [
            { produto: 'Investimentos', cor: 'verde', motivo: { codigo: 'FR-02', texto: 'O cliente autorizou o compartilhamento dos dados de Investimentos do Banco Épsilon.', quando: '2026-11-19T12:00:00.000Z', cor: 'verde', banco: 'Banco Épsilon', produto: 'Investimentos' }, situacao: 'Sem coleta', coleta: null, recursos: [] },
          ],
        },
      ],
    },
    { direcao: 'levou', bancos: [{ banco: 'Banco Gama', cor: 'verde', produtos: [{ produto: 'Conta', cor: 'verde', motivo: null, recursos: [] }] }] },
  ],
  linhaDoTempo: Array.from({ length: 12 }, (_, i) => ({
    codigo: 'FR-11',
    texto: `Frase ${i + 1} da linha do tempo.`,
    quando: `2026-11-${String(26 - i).padStart(2, '0')}T13:15:00.000Z`,
    cor: i === 0 ? undefined : 'verde',
    banco: 'Banco Alfa',
    produto: 'Conta',
  })),
  temMais: false,
  oQueDizer: { codigo: 'OD-02', texto: 'O Banco Alfa está recebendo muitos pedidos e pediu um tempo.' },
  versaoDoCatalogo: '2026.11-rascunho',
  avisos: [],
};

/** O payload guardado da última coleta das faturas do cartão do Banco Alfa (registros fictícios). */
export const REGISTROS_DAS_FATURAS = {
  fluxoId: 'org-alfa:cartao:alfa-cartao-001:faturas',
  resourceId: 'alfa-cartao-001',
  fluxo: 'faturas',
  nome: 'Faturas',
  coletadoEm: '2026-11-20T13:15:00.000Z',
  total: 3,
  mostrados: 2,
  registros: [
    { pagina: 1, registro: { billId: 'fatura-alfa-01', dueDate: '2026-11-10', billTotalAmount: { amount: '1234.56', currency: 'BRL' } } },
    { pagina: 1, registro: { billId: 'fatura-alfa-02', dueDate: '2026-10-10', billTotalAmount: { amount: '987.00', currency: 'BRL' } } },
  ],
};
