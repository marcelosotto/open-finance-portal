import { diaEHora } from './datas';

/**
 * O seletor de período das telas do MQD (spec 012 do portal), no padrão do CloudWatch e do Dynatrace: atalhos relativos
 * contados até agora, períodos de calendário no horário de Brasília e um intervalo livre de data e hora. O atalho vai no
 * endereço como `periodo=1h` e é recalculado a cada vez; o intervalo vai fixo, com `de` e `ate`.
 */

const MINUTO = 60_000;
const HORA = 60 * MINUTO;
const DIA = 24 * HORA;
const BRASILIA_MS = -3 * HORA;

/** A maior janela que o Validador MQD aceita. */
export const JANELA_MAXIMA_MS = 90 * DIA;

export type CodigoDoAtalho = '5m' | '15m' | '30m' | '1h' | '3h' | '6h' | '24h' | '7d' | '30d' | 'hoje' | 'ontem' | 'este-mes' | 'mes-passado';

export type Periodo = { tipo: 'atalho'; codigo: CodigoDoAtalho } | { tipo: 'intervalo'; de: string; ate: string };

export type Granularidade = 'minuto' | 'hora' | 'dia';

interface Atalho {
  codigo: CodigoDoAtalho;
  rotulo: string;
  /** Para o texto da tela: "nos últimos 15 minutos". */
  frase: string;
  /** Só nos relativos: a duração até agora. */
  ms?: number;
}

export const RELATIVOS: Atalho[] = [
  { codigo: '5m', rotulo: 'Últimos 5 minutos', frase: 'nos últimos 5 minutos', ms: 5 * MINUTO },
  { codigo: '15m', rotulo: 'Últimos 15 minutos', frase: 'nos últimos 15 minutos', ms: 15 * MINUTO },
  { codigo: '30m', rotulo: 'Últimos 30 minutos', frase: 'nos últimos 30 minutos', ms: 30 * MINUTO },
  { codigo: '1h', rotulo: 'Última 1 hora', frase: 'na última 1 hora', ms: HORA },
  { codigo: '3h', rotulo: 'Últimas 3 horas', frase: 'nas últimas 3 horas', ms: 3 * HORA },
  { codigo: '6h', rotulo: 'Últimas 6 horas', frase: 'nas últimas 6 horas', ms: 6 * HORA },
  { codigo: '24h', rotulo: 'Últimas 24 horas', frase: 'nas últimas 24 horas', ms: DIA },
  { codigo: '7d', rotulo: 'Últimos 7 dias', frase: 'nos últimos 7 dias', ms: 7 * DIA },
  { codigo: '30d', rotulo: 'Últimos 30 dias', frase: 'nos últimos 30 dias', ms: 30 * DIA },
];

export const CALENDARIO: Atalho[] = [
  { codigo: 'hoje', rotulo: 'Hoje', frase: 'hoje' },
  { codigo: 'ontem', rotulo: 'Ontem', frase: 'ontem' },
  { codigo: 'este-mes', rotulo: 'Este mês', frase: 'neste mês' },
  { codigo: 'mes-passado', rotulo: 'Mês passado', frase: 'no mês passado' },
];

const ATALHOS = [...RELATIVOS, ...CALENDARIO];

/** A tela abre na última 1 hora (decisão do usuário em 03/12/2026): a massa de teste recente aparece sozinha. */
export const PERIODO_PADRAO: Periodo = { tipo: 'atalho', codigo: '1h' };

export const ATUALIZACOES = [
  { segundos: 0, rotulo: 'Desligada' },
  { segundos: 10, rotulo: 'A cada 10 s' },
  { segundos: 60, rotulo: 'A cada 1 min' },
  { segundos: 300, rotulo: 'A cada 5 min' },
];

function atalho(codigo: CodigoDoAtalho): Atalho {
  return ATALHOS.find((a) => a.codigo === codigo)!;
}

function instante(texto: string | undefined): number | null {
  if (!texto || !/^\d{4}-\d{2}-\d{2}T/.test(texto)) {
    return null;
  }
  const t = new Date(texto).getTime();
  return Number.isNaN(t) ? null : t;
}

/** O que falta num intervalo livre, ou nulo quando ele serve. */
export function conferirIntervalo(de: string | undefined, ate: string | undefined): string | null {
  const inicio = instante(de);
  const fim = instante(ate);
  if (inicio === null || fim === null) {
    return 'Informe o início e o fim do período.';
  }
  if (fim <= inicio) {
    return 'O fim do período precisa ser depois do início.';
  }
  return fim - inicio > JANELA_MAXIMA_MS ? 'Escolha um período de até 90 dias.' : null;
}

/** O período do endereço: `periodo`, ou `de` e `ate`, ou o `mes` dos links de antes; nulo quando não há nenhum. */
export function lerPeriodo(parametros: Record<string, string>): Periodo | null {
  if (ATALHOS.some((a) => a.codigo === parametros.periodo)) {
    return { tipo: 'atalho', codigo: parametros.periodo as CodigoDoAtalho };
  }
  if (conferirIntervalo(parametros.de, parametros.ate) === null) {
    return { tipo: 'intervalo', de: parametros.de!, ate: parametros.ate! };
  }
  const mes = /^(\d{4})-(\d{2})$/.exec(parametros.mes ?? '');
  if (mes && Number(mes[2]) >= 1 && Number(mes[2]) <= 12) {
    const inicio = Date.UTC(Number(mes[1]), Number(mes[2]) - 1, 1) - BRASILIA_MS;
    const fim = Date.UTC(Number(mes[1]), Number(mes[2]), 1) - BRASILIA_MS;
    return { tipo: 'intervalo', de: new Date(inicio).toISOString(), ate: new Date(fim).toISOString() };
  }
  return null;
}

export function parametrosDoPeriodo(periodo: Periodo): Record<string, string> {
  return periodo.tipo === 'atalho' ? { periodo: periodo.codigo } : { de: periodo.de, ate: periodo.ate };
}

/** O começo do dia e do mês no horário de Brasília, em UTC. */
function inicioDoDia(t: number): number {
  return Math.floor((t + BRASILIA_MS) / DIA) * DIA - BRASILIA_MS;
}

function inicioDoMes(t: number, deslocamento = 0): number {
  const local = new Date(t + BRASILIA_MS);
  return Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + deslocamento, 1) - BRASILIA_MS;
}

/** O período resolvido em `de` (incluso) e `ate` (excluso), em UTC, no instante `agora`. */
export function janela(periodo: Periodo, agora: string): { de: string; ate: string } {
  if (periodo.tipo === 'intervalo') {
    return { de: periodo.de, ate: periodo.ate };
  }
  const t = new Date(agora).getTime();
  const intervalo = (de: number, ate: number) => ({ de: new Date(de).toISOString(), ate: new Date(ate).toISOString() });
  switch (periodo.codigo) {
    case 'hoje':
      return intervalo(inicioDoDia(t), t);
    case 'ontem':
      return intervalo(inicioDoDia(t) - DIA, inicioDoDia(t));
    case 'este-mes':
      return intervalo(inicioDoMes(t), t);
    case 'mes-passado':
      return intervalo(inicioDoMes(t, -1), inicioDoMes(t));
    default:
      return intervalo(t - atalho(periodo.codigo).ms!, t);
  }
}

/**
 * As setas ◀ ▶: o período anterior ou o seguinte, do mesmo tamanho; os meses andam um mês de calendário. Para a frente,
 * o período não passa de agora.
 */
export function deslocar(periodo: Periodo, sentido: -1 | 1, agora: string): Periodo {
  const atual = janela(periodo, agora);
  const de = new Date(atual.de).getTime();
  const ate = new Date(atual.ate).getTime();
  const limite = new Date(agora).getTime();
  const mensal = periodo.tipo === 'atalho' && (periodo.codigo === 'este-mes' || periodo.codigo === 'mes-passado');
  let novoDe = mensal ? inicioDoMes(de, sentido) : de + sentido * (ate - de);
  let novoAte = mensal ? inicioDoMes(de, sentido + 1) : ate + sentido * (ate - de);
  if (novoAte > limite) {
    novoDe = limite - (novoAte - novoDe);
    novoAte = limite;
  }
  return { tipo: 'intervalo', de: new Date(novoDe).toISOString(), ate: new Date(novoAte).toISOString() };
}

/** ▶ só quando o período termina antes de agora. */
export function podeAvancar(periodo: Periodo, agora: string): boolean {
  return new Date(janela(periodo, agora).ate).getTime() < new Date(agora).getTime() - 1000;
}

/** A resolução automática da série, como o "period: auto" do CloudWatch: por minuto até 1 hora, por hora até 3 dias. */
export function resolucao(de: string, ate: string): Granularidade {
  const ms = new Date(ate).getTime() - new Date(de).getTime();
  return ms <= HORA ? 'minuto' : ms <= 3 * DIA ? 'hora' : 'dia';
}

/** As resoluções que cabem na janela sem passar de uns mil pontos: por minuto até 6 horas, por hora até 31 dias. */
export function resolucoesPossiveis(de: string, ate: string): Granularidade[] {
  const ms = new Date(ate).getTime() - new Date(de).getTime();
  return (['minuto', 'hora', 'dia'] as const).filter((g) => (g === 'minuto' ? ms <= 6 * HORA : g === 'hora' ? ms <= 31 * DIA : true));
}

/** O rótulo de um ponto da série: o dia em UTC, como o MQD agrupa; a hora e o minuto no horário de Brasília. */
export function rotuloDoPonto(periodo: string, granularidade: Granularidade): string {
  return granularidade === 'dia' ? periodo.slice(0, 10) : diaEHora(periodo);
}

/** O ponto da série em que um instante cai, para marcar a primeira ocorrência. */
export function mesmoPonto(a: string, b: string, granularidade: Granularidade): boolean {
  const tamanho = { dia: 10, hora: 13, minuto: 16 }[granularidade];
  return new Date(a).toISOString().slice(0, tamanho) === new Date(b).toISOString().slice(0, tamanho);
}

/** O nome do período no seletor. */
export function rotuloDoPeriodo(periodo: Periodo): string {
  return periodo.tipo === 'atalho' ? atalho(periodo.codigo).rotulo : `${diaEHora(periodo.de)} a ${diaEHora(periodo.ate)}`;
}

/** O período no meio de uma frase: "nos últimos 15 minutos", "de 03/12 às 12:00 a 03/12 às 13:00". */
export function fraseDoPeriodo(periodo: Periodo): string {
  return periodo.tipo === 'atalho' ? atalho(periodo.codigo).frase : `de ${rotuloDoPeriodo(periodo)}`;
}

/** O instante para o campo de data e hora (`datetime-local`), no horário de Brasília. */
export function paraCampo(iso: string): string {
  return new Date(new Date(iso).getTime() + BRASILIA_MS).toISOString().slice(0, 16);
}

/** O valor do campo de data e hora, no horário de Brasília, em UTC; nulo quando incompleto. */
export function doCampo(valor: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(valor)) {
    return null;
  }
  const t = new Date(`${valor}:00.000Z`).getTime();
  return Number.isNaN(t) ? null : new Date(t - BRASILIA_MS).toISOString();
}
