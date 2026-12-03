import type { Cor } from '../api/tipos';
import { diaEHora } from './datas';
import { indicePercentual, nomeDaOrigem } from './mqd';
import { lerPeriodo, parametrosDoPeriodo, type Periodo } from './periodo';

/** Os limiares do semáforo e da amostra que o MQD devolve (RN55, RN56 do MQD). */
export interface Limiares {
  verde: number;
  amarelo: number;
  oficial: number;
  coberturaMinima: number;
  validadasMinimas: number;
}

export const LIMIARES_PADRAO: Limiares = { verde: 0.99, amarelo: 0.95, oficial: 0.95, coberturaMinima: 0.8, validadasMinimas: 30 };

/** Uma linha de conformidade, como o MQD devolve. */
export interface LinhaDaNota {
  ic?: number | null;
  conformidadeAmpliada?: number | null;
  cobertura?: number | null;
  validadas?: number;
  semaforo?: string;
  amostraInsuficiente?: boolean;
}

/** Os níveis do zoom, do banco até o erro, lidos do endereço (#T12?periodo=1h&banco=…&endpoint=…&erro=…). */
export interface NivelDoZoom {
  periodo: Periodo;
  /** No zoom da própria instituição (T10): a família da prévia do IQD. */
  familia?: string;
  banco?: string;
  endpoint?: string;
  erro?: string;
}

export function nivelDoZoom(parametros: Record<string, string>, periodoPadrao: Periodo): NivelDoZoom {
  return {
    periodo: lerPeriodo(parametros) ?? periodoPadrao,
    familia: parametros.familia || undefined,
    banco: parametros.banco || undefined,
    endpoint: parametros.endpoint || undefined,
    erro: parametros.erro || undefined,
  };
}

/** Os parâmetros do endereço para um nível: só o que está preenchido, com o período sempre. */
export function parametrosDoZoom(nivel: NivelDoZoom): Record<string, string> {
  const parametros: Record<string, string> = parametrosDoPeriodo(nivel.periodo);
  for (const chave of ['familia', 'banco', 'endpoint', 'erro'] as const) {
    if (nivel[chave]) {
      parametros[chave] = nivel[chave]!;
    }
  }
  return parametros;
}

const pct = (valor: number) => `${(valor * 100).toFixed(1).replace('.', ',')}%`;

/**
 * O porquê da cor, numa frase: o IC contra o limiar, ou por que a amostra não serve para acusar o banco (RN56).
 * A conformidade ampliada entra quando as regras além do schema tiram nota.
 */
export function fraseDaNota(linha: LinhaDaNota, limiares: Limiares = LIMIARES_PADRAO): { texto: string; cor: Cor } {
  if (!linha.validadas || linha.ic === null || linha.ic === undefined) {
    return { texto: 'Nenhuma resposta deste banco foi validada no período.', cor: 'cinza' };
  }
  if (linha.amostraInsuficiente) {
    const motivos: string[] = [];
    if (linha.validadas < limiares.validadasMinimas) {
      motivos.push(`só ${linha.validadas} respostas validadas (o mínimo é ${limiares.validadasMinimas})`);
    }
    if ((linha.cobertura ?? 1) < limiares.coberturaMinima) {
      motivos.push(`cobertura de ${pct(linha.cobertura!)} (o mínimo é ${pct(limiares.coberturaMinima)})`);
    }
    return {
      texto: `Amostra insuficiente${motivos.length > 0 ? `: ${motivos.join(' e ')}` : ''}. O IC de ${pct(linha.ic)} ainda não basta para acusar o banco.`,
      cor: 'cinza',
    };
  }
  const ic = pct(linha.ic);
  if (linha.ic < limiares.amarelo) {
    return { texto: `O IC está em ${ic}, abaixo do limiar oficial de ${pct(limiares.oficial)}.`, cor: 'vermelho' };
  }
  if (linha.ic < limiares.verde) {
    return { texto: `O IC está em ${ic}: passa no limiar oficial de ${pct(limiares.oficial)}, mas fica abaixo da meta de ${pct(limiares.verde)}.`, cor: 'amarelo' };
  }
  return { texto: `O IC está em ${ic}, acima da meta de ${pct(limiares.verde)}.`, cor: 'verde' };
}

/** Quanto as regras além do schema tiram, em pontos: a diferença entre o IC e a conformidade ampliada. */
export function diferencaDasRegras(linha: LinhaDaNota): string | null {
  if (linha.ic == null || linha.conformidadeAmpliada == null || linha.conformidadeAmpliada >= linha.ic) {
    return null;
  }
  const pontos = ((linha.ic - linha.conformidadeAmpliada) * 100).toFixed(1).replace('.', ',');
  return `As regras além do schema tiram mais ${pontos} pontos (conformidade ampliada de ${indicePercentual(linha.conformidadeAmpliada)}).`;
}

/** O que o tipo de erro quer dizer, para quem não leu o JSON Schema (RN24 e as regras além do MQD). */
const TIPOS: Record<string, string> = {
  required: 'Um campo obrigatório não veio.',
  invalid_type: 'O campo veio com o tipo errado (por exemplo, número no lugar de texto).',
  enum: 'O valor não está na lista de valores permitidos.',
  pattern: 'O valor não segue o formato pedido (a expressão regular da spec).',
  format: 'O valor não segue o formato de data, data e hora ou outro formato da spec.',
  string_gte: 'O texto é mais curto que o mínimo da spec.',
  string_lte: 'O texto é mais longo que o máximo da spec.',
  number_gte: 'O número é menor que o mínimo da spec.',
  number_lte: 'O número é maior que o máximo da spec.',
  array_min_items: 'A lista tem menos itens que o mínimo da spec.',
  array_max_items: 'A lista tem mais itens que o máximo da spec.',
  additional_property_not_allowed: 'Veio um campo que a spec não permite.',
  number_any_of: 'O valor não bate com nenhuma das formas que a spec aceita.',
  number_one_of: 'O valor não bate com exatamente uma das formas que a spec aceita.',
  interaction_id_ausente: 'A resposta veio sem o x-fapi-interaction-id.',
  interaction_id_divergente: 'O x-fapi-interaction-id da resposta é diferente do enviado.',
  fora_da_janela: 'A data do registro está fora do período pedido na consulta.',
  total_records_divergente: 'O meta.totalRecords não bate com o total de registros entregues nas páginas.',
  transaction_id_repetido: 'O mesmo transactionId veio em mais de uma página da mesma consulta.',
};

export function explicacaoDoTipo(tipo: string | null | undefined): string {
  return (tipo && TIPOS[tipo]) ?? `Tipo ${tipo ?? 'desconhecido'}.`;
}

/** A regra quebrada e onde ela está escrita. */
export function referenciaDaRegra(origem: string | null | undefined, tipo: string | null | undefined): string {
  switch (tipo) {
    case 'interaction_id_ausente':
    case 'interaction_id_divergente':
      return 'Regra do cabeçalho x-fapi-interaction-id (RN30 do MQD).';
    case 'fora_da_janela':
      return 'Regra da janela de datas da consulta (RN31 do MQD).';
    case 'total_records_divergente':
      return 'Regra do total de registros entre páginas (RN35 do MQD).';
    case 'transaction_id_repetido':
      return 'Regra do transactionId repetido entre páginas (RN36 do MQD).';
    default:
      return origem === 'schema'
        ? 'Schema oficial do endpoint, na versão fixada da spec do Open Finance (RN20 a RN24 do MQD).'
        : `${nomeDaOrigem(origem)} (regras além do MQD).`;
  }
}

/** O impacto do erro na nota: o schema tira do IC; as demais origens, da conformidade ampliada. */
export function impacto(erro: { origemRegra?: string; respostas?: number }): string {
  const n = erro.respostas ?? 0;
  const respostas = n === 1 ? '1 resposta' : `${n} respostas`;
  return erro.origemRegra === 'schema' ? `Tirou ${respostas} do IC` : `Tirou ${respostas} da conformidade ampliada`;
}

/** Ainda está acontecendo? Com a última ocorrência nas últimas 2 horas, sim. */
export function situacaoDoErro(ultimaVez: string | null | undefined, agora: string = new Date().toISOString()): { texto: string; cor: Cor } {
  if (!ultimaVez) {
    return { texto: 'Sem ocorrência no período.', cor: 'cinza' };
  }
  const horas = (new Date(agora).getTime() - new Date(ultimaVez).getTime()) / 3_600_000;
  return horas <= 2
    ? { texto: `Ainda acontecendo: a última vez foi em ${diaEHora(ultimaVez)}.`, cor: 'vermelho' }
    : { texto: `Parou: a última vez foi em ${diaEHora(ultimaVez)}.`, cor: 'verde' };
}

/** O valor num ponteiro JSON (/data/0/creditDebitType), para mostrar o que veio na resposta. */
export function valorNoCaminho(corpo: unknown, ponteiro: string): unknown {
  let atual: unknown = corpo;
  for (const parte of ponteiro.split('/').slice(1)) {
    const segmento = parte.replace(/~1/g, '/').replace(/~0/g, '~');
    if (atual === null || typeof atual !== 'object') {
      return undefined;
    }
    atual = (atual as Record<string, unknown>)[segmento];
  }
  return atual;
}

export interface ErroDaEvidencia {
  endpoint: string;
  campo: string;
  tipoOficial: string;
  origemRegra?: string;
  esperado?: string;
  valorMascarado?: string;
  primeiraVez?: string;
  ultimaVez?: string;
  respostas?: number;
  interacoesPorHora?: { hora: string; fapiInteractionIds: string[] }[];
}

/** A evidência em texto, para colar na mensagem ao banco (RN57): sem dado de cliente, só o que o MQD guarda mascarado. */
export function evidenciaEmTexto(banco: string, erro: ErroDaEvidencia): string {
  const ids = (erro.interacoesPorHora ?? []).flatMap((h) => h.fapiInteractionIds);
  return [
    `Instituição: ${banco}`,
    `Endpoint: ${erro.endpoint}`,
    `Campo: ${erro.campo}`,
    `Problema: ${explicacaoDoTipo(erro.tipoOficial)} (${erro.tipoOficial})`,
    `Regra: ${referenciaDaRegra(erro.origemRegra, erro.tipoOficial)}`,
    `Esperado: ${erro.esperado || '—'}`,
    `Recebido (mascarado): ${erro.valorMascarado || '—'}`,
    `Primeira vez: ${erro.primeiraVez ? diaEHora(erro.primeiraVez) : '—'} · Última vez: ${erro.ultimaVez ? diaEHora(erro.ultimaVez) : '—'}`,
    `Respostas com o erro: ${erro.respostas ?? 0}`,
    `x-fapi-interaction-id de exemplo: ${ids.length > 0 ? ids.slice(0, 10).join(', ') : '—'}`,
  ].join('\n');
}

/** Se o endpoint é da família: o segmento depois de /open-banking (/open-banking/accounts/v2/...). */
export function daFamilia(endpoint: string | null | undefined, familia: string | undefined): boolean {
  return Boolean(familia) && (endpoint ?? '').split('/')[2] === familia;
}
