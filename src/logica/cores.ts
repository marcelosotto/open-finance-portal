import type { Cor } from '../api/tipos';

/** O semáforo nunca depende só da cor: tem ícone e palavra (RNF10, estados comuns). */
export function semaforo(cor: Cor | undefined | null): { icone: string; palavra: string; classe: Cor } {
  switch (cor) {
    case 'verde':
      return { icone: '✓', palavra: 'Tudo certo', classe: 'verde' };
    case 'amarelo':
      return { icone: '!', palavra: 'Atenção', classe: 'amarelo' };
    case 'vermelho':
      return { icone: '✕', palavra: 'Problema', classe: 'vermelho' };
    default:
      return { icone: '?', palavra: 'Sem informação', classe: 'cinza' };
  }
}

/** "Tudo certo, com informação faltando" quando o verde tem cinza junto (RN19, T02). */
export function palavraGeral(cor: Cor, informacaoFaltando: boolean): string {
  const { palavra } = semaforo(cor);
  return cor === 'verde' && informacaoFaltando ? `${palavra}, com informação faltando` : palavra;
}
