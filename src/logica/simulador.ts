/** Os 12 produtos oficiais que o Simulador conhece, com o rótulo em português e o código por trás (T40, T43). */
export const PRODUTOS = [
  { codigo: 'contas', rotulo: 'Contas' },
  { codigo: 'cartoes', rotulo: 'Cartão de crédito' },
  { codigo: 'emprestimos', rotulo: 'Empréstimos' },
  { codigo: 'financiamentos', rotulo: 'Financiamentos' },
  { codigo: 'adiantamentos', rotulo: 'Adiantamento a depositantes' },
  { codigo: 'direitos-creditorios', rotulo: 'Direitos creditórios' },
  { codigo: 'investimentos', rotulo: 'Investimentos' },
  { codigo: 'cambio', rotulo: 'Câmbio' },
  { codigo: 'fundos', rotulo: 'Fundos' },
  { codigo: 'renda-variavel', rotulo: 'Renda variável' },
  { codigo: 'renda-fixa-credito', rotulo: 'Renda fixa de crédito' },
  { codigo: 'tesouro-direto', rotulo: 'Tesouro Direto' },
] as const;

/** Os estados que a tela deixa escolher para um recurso; PENDING_AUTHORISATION só se já estiver nele (T44, F02). */
export function estadosDoRecurso(atual: string): string[] {
  const base = ['AVAILABLE', 'TEMPORARILY_UNAVAILABLE', 'UNAVAILABLE'];
  return atual === 'PENDING_AUTHORISATION' ? ['PENDING_AUTHORISATION', ...base] : base;
}

/** As ações de um consentimento conforme o estado (T44). */
export function acoesDoConsentimento(estado: string): ('revogar' | 'aprovar' | 'recusar')[] {
  if (estado === 'AUTHORISED') {
    return ['revogar'];
  }
  return estado === 'AWAITING_AUTHORISATION' ? ['aprovar', 'recusar'] : [];
}

/** O total de um grupo de percentuais da distribuição; cada grupo precisa fechar 100% (T43). */
export function total(pesos: Record<string, number>): number {
  return Math.round(Object.values(pesos).reduce((acumulado, p) => acumulado + (Number.isFinite(p) ? p : 0), 0) * 100) / 100;
}

/** Os percentuais divididos igualmente entre os nomes, com o resto no primeiro, para fechar 100. */
export function dividirIgual(nomes: readonly string[]): Record<string, number> {
  if (nomes.length === 0) {
    return {};
  }
  const parte = Math.floor(100 / nomes.length);
  return Object.fromEntries(nomes.map((n, i) => [n, i === 0 ? 100 - parte * (nomes.length - 1) : parte]));
}

/** A situação do lote em palavras. */
export function situacaoDoLote(situacao: string): string {
  switch (situacao) {
    case 'em_andamento':
      return 'Em andamento';
    case 'concluido':
      return 'Concluído';
    case 'parcial':
      return 'Parcial';
    default:
      return situacao;
  }
}

/** O grupo de permissões que cobre cada produto do Simulador. */
const GRUPO_DO_PRODUTO: Record<string, string> = {
  contas: 'contas',
  cartoes: 'cartoes',
  emprestimos: 'operacoes-de-credito',
  financiamentos: 'operacoes-de-credito',
  adiantamentos: 'operacoes-de-credito',
  'direitos-creditorios': 'operacoes-de-credito',
  investimentos: 'investimentos',
  fundos: 'investimentos',
  'renda-variavel': 'investimentos',
  'renda-fixa-credito': 'investimentos',
  'tesouro-direto': 'investimentos',
  cambio: 'cambio',
};

/** Dos grupos que o banco oferece, os que cobrem os produtos escolhidos; o cadastro do cliente vai sempre. */
export function gruposDosProdutos(grupos: readonly string[], produtos: readonly string[]): string[] {
  const raizes = ['cadastro', ...produtos.map((p) => GRUPO_DO_PRODUTO[p] ?? p)];
  return grupos.filter((g) => raizes.some((r) => g === r || g.startsWith(`${r}-`)));
}
