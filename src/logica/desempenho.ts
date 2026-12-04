import type { Cor } from '../api/tipos';
import { milhar } from './datas';

/** Os limites que a transmissora devolveu (RN55 do PCM): à parte da taxa de erro. */
export interface Limites {
  '429': number;
  '423': number;
  '529': number;
  '202': number;
}

export interface BancoDoMes {
  organisationId: string;
  nome?: string | null;
  chamadas: number;
  conformes: number;
  dentroDaTolerancia: number;
  naoConformes: number;
  disponibilidadeDoMes: number | null;
  disponibilidadeLonga: number | null;
  situacaoDaDisponibilidadeLonga?: string | null;
  validacoes?: string[];
  piorP95?: { p95: number; sla: number; endpoint: string; httpMethod: string; versao: string } | null;
  limites: Limites;
}

export interface EndpointDoMes {
  endpoint: string;
  httpMethod: string;
  versao: string;
  frequencyClass: string;
  sla: number | null;
  chamadas: number;
  disponibilidade: number | null;
  p95DoPiorDia: number | null;
  situacaoDoMes: string;
  emRisco: boolean;
  validacoes?: string[];
  dias: { dia: string; situacaoDoTempo: string }[];
  limites: Limites;
}

export interface DiaDoEndpoint {
  dia: string;
  situacao: string;
  chamadas: number;
  chamadasDoP95: number;
  p95: number | null;
  sla: number | null;
  situacaoDoTempo: string;
  disponibilidade: number | null;
  situacaoDaDisponibilidade: string | null;
  sucessos: number;
  erros: number;
  recusas: number;
  limites: Limites;
  validacoes: string[];
}

export interface HoraDoEndpoint {
  hora: number;
  chamadas: number;
  erros: number;
  disponibilidade: number | null;
  p95: number | null;
  limites: Limites;
}

export interface ErroDoDesempenho {
  tipo: 'erro' | 'limite' | 'recusa';
  statusCode: number | null;
  errorCode: string | null;
  outcome: string;
  ocorrencias: number;
  primeiraEm: string;
  ultimaEm: string;
  aindaAcontecendo: boolean;
}

export interface ChamadaDeExemplo {
  fapiInteractionId: string;
  timestamp: string;
  statusCode: number | null;
  outcome: string;
  processTimespan: number;
  attempt: number;
  correlationId: string | null;
}

export type ListaDoDesempenho<T> = { base: string; mes?: string; situacao?: string; organisationId?: string; nome?: string | null; itens: T[] };

/**
 * O nível do zoom da T27 (UI14 do PCM), todo no endereço: `#T27?mes=&banco=&endpoint=&metodo=&versao=&dia=&erro=`.
 * O endpoint vazio é o "endpoint desconhecido", por isso a presença de `metodo` é que marca o nível do endpoint.
 */
export interface NivelDoDesempenho {
  mes?: string;
  banco?: string;
  endpoint?: string;
  metodo?: string;
  versao?: string;
  dia?: string;
  /** `lentas`, `status:503`, `codigo:SERVICE_UNAVAILABLE` ou `outcome:timeout`. */
  erro?: string;
}

const CAMPOS: (keyof NivelDoDesempenho)[] = ['mes', 'banco', 'endpoint', 'metodo', 'versao', 'dia', 'erro'];

export function nivelDoDesempenho(parametros: Record<string, string>): NivelDoDesempenho {
  const nivel: NivelDoDesempenho = {};
  for (const campo of CAMPOS) {
    if (campo in parametros) {
      nivel[campo] = parametros[campo];
    }
  }
  return nivel;
}

export function parametrosDoDesempenho(nivel: NivelDoDesempenho): Record<string, string> {
  return Object.fromEntries(CAMPOS.filter((c) => nivel[c] !== undefined && (nivel[c] !== '' || c === 'endpoint')).map((c) => [c, nivel[c]!]));
}

/** O grupo do endpoint para as rotas do BFF (o endpoint vazio vai vazio). */
export function grupoDoEndpoint(nivel: NivelDoDesempenho): Record<string, string> {
  return { transmissora: nivel.banco ?? '', endpoint: nivel.endpoint ?? '', metodo: nivel.metodo ?? '', versao: nivel.versao ?? '' };
}

/** A consulta com os valores presentes, inclusive vazios (o endpoint desconhecido). */
export function comVazios(base: string, filtros: Record<string, string | undefined>): string {
  const partes = Object.entries(filtros).filter((par): par is [string, string] => par[1] !== undefined);
  return partes.length === 0 ? base : `${base}?${new URLSearchParams(partes).toString()}`;
}

/** O filtro das evidências a partir do nível. */
export function filtroDaEvidencia(erro: string): Record<string, string> {
  if (erro === 'lentas') {
    return { lentas: 'true' };
  }
  const [tipo, ...resto] = erro.split(':');
  const valor = resto.join(':');
  return tipo === 'status' ? { statusCode: valor } : tipo === 'codigo' ? { errorCode: valor } : { outcome: valor };
}

/** O erro do zoom como entra no endereço: o código, se houver; senão, o status; senão, o outcome. */
export function chaveDoErro(e: Pick<ErroDoDesempenho, 'statusCode' | 'errorCode' | 'outcome'>): string {
  return e.errorCode ? `codigo:${e.errorCode}` : e.statusCode !== null ? `status:${e.statusCode}` : `outcome:${e.outcome}`;
}

/** Situação na tela: cor, ícone e palavra, nunca só a cor (RNF10). */
export function situacaoNaTela(situacao: string | null | undefined): { cor: Cor; palavra: string } {
  switch (situacao) {
    case 'conforme':
      return { cor: 'verde', palavra: 'Conforme' };
    case 'dentro-da-tolerancia':
      return { cor: 'amarelo', palavra: 'Dentro da tolerância' };
    case 'em-risco':
      return { cor: 'amarelo', palavra: 'Em risco' };
    case 'nao-conforme':
      return { cor: 'vermelho', palavra: 'Não conforme' };
    case 'sem-sla':
      return { cor: 'cinza', palavra: 'Sem SLA' };
    default:
      return { cor: 'cinza', palavra: 'Sem chamada' };
  }
}

/** "99,52%" para a disponibilidade (duas casas: o mínimo oficial é 99,5%); sem valor, "—". */
export function disponibilidade(fracao: number | null | undefined): string {
  return fracao === null || fracao === undefined ? '—' : `${(fracao * 100).toFixed(2).replace('.', ',')}%`;
}

/** "1.820 ms"; sem valor, "—". */
export function tempo(ms: number | null | undefined): string {
  return ms === null || ms === undefined ? '—' : `${milhar(ms)} ms`;
}

/** "GET /open-banking/… (v2)"; o endpoint vazio é o desconhecido. */
export function nomeDoEndpoint(e: { endpoint: string; httpMethod: string; versao: string }): string {
  return `${e.httpMethod} ${e.endpoint || 'endpoint desconhecido'}${e.versao ? ` (${e.versao})` : ''}`;
}

/** O que o erro é, em palavras: "503 SERVICE_UNAVAILABLE", "falha de conexão", "timeout". */
export function nomeDoErro(e: Pick<ErroDoDesempenho, 'statusCode' | 'errorCode' | 'outcome'>): string {
  const status = e.statusCode === null ? (e.outcome === 'connection-failure' ? 'falha de conexão' : e.outcome) : String(e.statusCode);
  return e.errorCode ? `${status} ${e.errorCode}` : status;
}

export const TIPOS_DO_ERRO: Record<ErroDoDesempenho['tipo'], string> = {
  erro: 'Erro (conta na disponibilidade)',
  limite: 'Limite da transmissora (fora da conta)',
  recusa: 'Recusa (fora da conta)',
};

/** O mês corrente em UTC (AAAA-MM), o padrão da T27. */
export function mesCorrente(agora: Date = new Date()): string {
  return agora.toISOString().slice(0, 7);
}

/** O dia a abrir num endpoint: o pedido, ou o último com chamadas. */
export function diaEscolhido(dias: readonly DiaDoEndpoint[], pedido?: string): string | undefined {
  return pedido ?? [...dias].reverse().find((d) => d.chamadas > 0)?.dia;
}

/** A janela do dia (UTC) para os erros: de 00:00 até 00:00 do dia seguinte. */
export function janelaDoDia(dia: string): { de: string; ate: string } {
  const inicio = new Date(`${dia}T00:00:00.000Z`);
  return { de: inicio.toISOString(), ate: new Date(inicio.getTime() + 86_400_000).toISOString() };
}

/** Rótulo do mês: "dezembro de 2026". */
export function nomeDoMes(mes: string): string {
  const [ano, numero] = mes.split('-');
  const nomes = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  return `${nomes[Number(numero) - 1] ?? numero} de ${ano}`;
}

/** Os últimos 12 meses para o seletor, do mais novo para o mais velho. */
export function mesesDoSeletor(agora: Date = new Date()): string[] {
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth() - i, 1));
    return d.toISOString().slice(0, 7);
  });
}
