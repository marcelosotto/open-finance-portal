import type { Cor, Problema } from '../api/tipos';

/** O caminho do payload de um fluxo da busca; os dois valores vão codificados. */
export function caminhoDosRegistros(buscaId: string, fluxoId: string): string {
  return `/v1/atendimento/buscas/${encodeURIComponent(buscaId)}/registros?fluxoId=${encodeURIComponent(fluxoId)}`;
}

/** Como foi a última coleta do fluxo, com cor e palavra (o semáforo nunca depende só da cor). */
export function desfechoDoFluxo(deuCerto: boolean | null): { cor: Cor; palavra: string } {
  if (deuCerto === null) {
    return { cor: 'cinza', palavra: 'Ainda não coletou' };
  }
  return deuCerto ? { cor: 'verde', palavra: 'Deu certo' } : { cor: 'vermelho', palavra: 'Falhou' };
}

export const SEM_DADO_BRUTO = 'O dado bruto não está disponível neste ambiente.';
export const FLUXO_FORA_DA_BUSCA = 'Não achamos esse fluxo nesta busca. Faça a busca de novo.';

/** A frase do erro ao abrir o payload: 503 e 404 têm frase própria; o resto fica com a frase padrão do portal. */
export function problemaDoPayload(problema: Problema): Problema {
  if (problema.status === 503) {
    return { ...problema, title: SEM_DADO_BRUTO };
  }
  if (problema.status === 404) {
    return { ...problema, title: FLUXO_FORA_DA_BUSCA };
  }
  return problema;
}

/** O JSON do registro indentado, para ler e copiar. */
export function jsonFormatado(registro: unknown): string {
  return JSON.stringify(registro, null, 2) ?? 'null';
}

/** "Mostrando 12 de 12 registros" (no singular quando o total é 1). */
export function mostrando(mostrados: number, total: number): string {
  return `Mostrando ${mostrados} de ${total} ${total === 1 ? 'registro' : 'registros'}`;
}
