import type { Cor, Fluxo } from '../api/tipos';
import { atraso, dataCompleta, diaEHora } from './datas';

/** Os cinco tipos de coleta do Coletor, com o nome em português (contrato da Agenda da coleta, T34). */
export const TIPOS_DE_COLETA = [
  { familia: 'recursos', fluxo: 'recursos', rotulo: 'Recursos do consentimento' },
  { familia: 'contas', fluxo: 'transacoes', rotulo: 'Transações da conta' },
  { familia: 'cartao', fluxo: 'transacoes', rotulo: 'Transações do cartão' },
  { familia: 'cartao', fluxo: 'faturas', rotulo: 'Faturas do cartão' },
  { familia: 'emprestimo', fluxo: 'pagamentos', rotulo: 'Pagamentos do empréstimo' },
] as const;

/** As situações do fluxo que o filtro da T34 oferece, com o código do Coletor por trás. */
export const SITUACOES_DO_FLUXO = [
  { estado: 'ativo', rotulo: 'Ativo' },
  { estado: 'em_quarentena', rotulo: 'Em quarentena' },
  { estado: 'bloqueado', rotulo: 'Bloqueado' },
  { estado: 'desligado', rotulo: 'Desligado' },
] as const;

/** "Transações do cartão" para cartao:transacoes; o código cru quando o tipo é novo; "—" sem dado. */
export function nomeDoFluxo(familia: string | null | undefined, fluxo: string | null | undefined): string {
  if (!familia) {
    return '—';
  }
  const tipo = TIPOS_DE_COLETA.find((t) => t.familia === familia && t.fluxo === fluxo);
  if (tipo) {
    return tipo.rotulo;
  }
  return fluxo ? `${familia} · ${fluxo}` : familia;
}

/** A periodicidade ISO em palavras: P1D "todo dia", P6D "a cada 6 dias", P1M "todo mês", P2M "a cada 2 meses". */
export function frequencia(periodicidade: string | null | undefined): string {
  if (!periodicidade) {
    return '—';
  }
  const partes = /^P(\d+)([DM])$/.exec(periodicidade);
  if (!partes) {
    return periodicidade;
  }
  const n = Number(partes[1]);
  if (partes[2] === 'D') {
    return n === 1 ? 'todo dia' : `a cada ${n} dias`;
  }
  return n === 1 ? 'todo mês' : `a cada ${n} meses`;
}

const DESFECHOS: Record<string, { texto: string; cor: Cor }> = {
  sucesso: { texto: 'deu certo', cor: 'verde' },
  sem_cota: { texto: 'sem cota', cor: 'amarelo' },
  limite_mensal: { texto: 'limite do mês', cor: 'amarelo' },
  aguardando_retry: { texto: 'esperando o banco liberar', cor: 'amarelo' },
  falha_transitoria: { texto: 'falha passageira', cor: 'amarelo' },
  timeout: { texto: 'o banco não respondeu', cor: 'amarelo' },
  paginacao_recusada: { texto: 'paginação recusada', cor: 'vermelho' },
  nao_autorizado: { texto: 'não autorizado', cor: 'vermelho' },
  falha_no_envio: { texto: 'falha ao enviar', cor: 'vermelho' },
  parametro_invalido: { texto: 'parâmetro inválido', cor: 'vermelho' },
  recurso_indisponivel_temporario: { texto: 'recurso indisponível por enquanto', cor: 'amarelo' },
  recurso_indisponivel: { texto: 'recurso indisponível', cor: 'vermelho' },
  em_preparacao: { texto: 'lista em preparação', cor: 'cinza' },
};

/** O último desfecho em palavras, com a cor: verde deu certo, amarelo passa sozinho, vermelho precisa de alguém. */
export function desfecho(codigo: string | null | undefined): { texto: string; cor: Cor } {
  if (!codigo) {
    return { texto: '—', cor: 'cinza' };
  }
  return DESFECHOS[codigo] ?? { texto: codigo, cor: 'cinza' };
}

/** "3ª falha seguida"; nulo sem falha. */
export function falhasSeguidas(n: number | null | undefined): string | null {
  return n && n > 0 ? `${n}ª falha seguida` : null;
}

/** A coluna "Próxima coleta" da T34: a data e hora e as notas (atrasado, nova tentativa, parado até reativar). */
export function proximaColeta(f: Pick<Fluxo, 'estado' | 'proximoVencimento' | 'atrasoMinutos' | 'ultimoDesfecho'>): { quando: string; notas: { texto: string; cor: Cor }[] } {
  if (f.estado === 'em_quarentena' || f.estado === 'bloqueado') {
    return { quando: '—', notas: [{ texto: 'parado até reativar', cor: 'vermelho' }] };
  }
  if (f.estado === 'desligado') {
    return { quando: '—', notas: [{ texto: 'desligado', cor: 'cinza' }] };
  }
  const notas: { texto: string; cor: Cor }[] = [];
  if (f.atrasoMinutos && f.atrasoMinutos > 0) {
    notas.push({ texto: `atrasado ${atraso(f.atrasoMinutos)}`, cor: 'vermelho' });
  }
  if (f.ultimoDesfecho && f.ultimoDesfecho !== 'sucesso') {
    notas.push({ texto: 'nova tentativa', cor: 'amarelo' });
  }
  return { quando: f.proximoVencimento ? diaEHora(f.proximoVencimento) : '—', notas };
}

/** "Dados até": a data coberta em dd/mm/aaaa ou "nunca coletado". */
export function dadosAte(dataCoberta: string | null | undefined): string {
  return dataCoberta ? dataCompleta(dataCoberta) : 'nunca coletado';
}

export interface FiltrosDaAgenda {
  transmissora: string;
  /** "familia:fluxo" de TIPOS_DE_COLETA, ou vazio. */
  tipo: string;
  estado: string;
  atrasados: boolean;
  busca: string;
  /** O último desfecho: vazio (todos), "com_falha" (qualquer um sem sucesso) ou o código do desfecho. */
  desfecho: string;
}

export const SEM_FILTRO: FiltrosDaAgenda = { transmissora: '', tipo: '', estado: '', atrasados: false, busca: '', desfecho: '' };

/** As opções do filtro "Último desfecho" da T34: com falha e cada desfecho, em palavras. */
export const DESFECHOS_DO_FILTRO: readonly { valor: string; rotulo: string }[] = [
  { valor: 'com_falha', rotulo: 'Com falha (qualquer um sem sucesso)' },
  ...Object.entries(DESFECHOS).map(([valor, d]) => ({ valor, rotulo: d.texto.charAt(0).toUpperCase() + d.texto.slice(1) })),
];

/** Os filtros da T34 a partir do endereço (#T34?transmissora=…&desfecho=…), para o link ir a outra pessoa. */
export function filtrosDaAgenda(parametros: Record<string, string>): FiltrosDaAgenda {
  return {
    transmissora: parametros.transmissora ?? '',
    tipo: parametros.tipo ?? '',
    estado: parametros.estado ?? '',
    atrasados: parametros.atrasados === '1',
    busca: parametros.busca ?? '',
    desfecho: parametros.desfecho ?? '',
  };
}

/** Os parâmetros do endereço da T34: só os filtros preenchidos. */
export function parametrosDaAgenda(filtros: FiltrosDaAgenda): Record<string, string> {
  const parametros: Record<string, string> = {};
  for (const campo of ['transmissora', 'tipo', 'estado', 'desfecho'] as const) {
    if (filtros[campo]) {
      parametros[campo] = filtros[campo];
    }
  }
  if (filtros.atrasados) {
    parametros.atrasados = '1';
  }
  if (filtros.busca.trim()) {
    parametros.busca = filtros.busca.trim();
  }
  return parametros;
}

/**
 * O caminho da Agenda da coleta, sempre ordenado pela próxima coleta. A busca vira consentId quando começa com
 * "urn:" e resourceId nos outros casos. O tipo de coleta manda só a família: o BFF não filtra pelo fluxo.
 */
export function caminhoDaAgenda(filtros: FiltrosDaAgenda, cursor?: string | null): string {
  const partes = ['ordem=proximaColeta'];
  const juntar = (nome: string, valor: string) => partes.push(`${nome}=${encodeURIComponent(valor)}`);
  if (filtros.estado) {
    juntar('estado', filtros.estado);
  }
  if (filtros.transmissora) {
    juntar('transmissora', filtros.transmissora);
  }
  if (filtros.tipo) {
    juntar('familia', filtros.tipo.split(':')[0]!);
  }
  if (filtros.atrasados) {
    partes.push('atrasados=true');
  }
  if (filtros.desfecho === 'com_falha') {
    partes.push('comFalha=true');
  } else if (filtros.desfecho) {
    juntar('desfecho', filtros.desfecho);
  }
  const busca = filtros.busca.trim();
  if (busca) {
    juntar(busca.toLowerCase().startsWith('urn:') ? 'consentId' : 'resourceId', busca);
  }
  if (cursor) {
    juntar('cursor', cursor);
  }
  return `/v1/coletor/fluxos?${partes.join('&')}`;
}

/** O que a T34 mostra da página: com tipo escolhido, só o fluxo dele (o cartão tem dois fluxos na mesma família). */
export function doTipo<T extends Pick<Fluxo, 'familia' | 'fluxo'>>(itens: readonly T[], tipo: string): T[] {
  if (!tipo) {
    return [...itens];
  }
  const [familia, fluxo] = tipo.split(':');
  return itens.filter((f) => f.familia === familia && (!f.fluxo || f.fluxo === fluxo));
}
