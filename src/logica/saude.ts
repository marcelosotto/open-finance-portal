import type { Cor, ReleituraDaLista, ResumoDosFluxos, SaudeDoColetor, TransmissoraNaSaude } from '../api/tipos';
import { atraso, haQuanto, milhar, percentual } from './datas';

/** A situação de uma transmissora na T30, em palavras e na cor do selo. */
export type SituacaoDaTransmissora = 'em_dia' | 'atencao' | 'parado';

export const SELOS: Record<SituacaoDaTransmissora, { palavra: string; cor: Cor }> = {
  em_dia: { palavra: 'Em dia', cor: 'verde' },
  atencao: { palavra: 'Atenção', cor: 'amarelo' },
  parado: { palavra: 'Parado', cor: 'vermelho' },
};

/** Coletas da última hora em "deram certo" e "com erro", pela taxa de erro da saúde; nulo sem o número. */
export function okEErro(coletas: number | null | undefined, taxaDeErro: number | null | undefined): { ok: number; erro: number } | null {
  if (coletas === null || coletas === undefined) {
    return null;
  }
  const ok = Math.round(coletas * (1 - (taxaDeErro ?? 0)));
  return { ok, erro: coletas - ok };
}

/**
 * Parado quando há fluxo ativo e nenhum em dia; Atenção com algum vencido ou com a saúde em amarelo ou vermelho
 * (a taxa de erro alta já vem na cor); senão Em dia. Sem o resumo, não dá para saber se está parado.
 */
export function situacao(t: { ativos?: number | null; emDia?: number | null; vencidos?: number | null; cor?: Cor | null }): SituacaoDaTransmissora {
  if (t.ativos !== null && t.ativos !== undefined && t.ativos > 0 && t.emDia === 0) {
    return 'parado';
  }
  if ((t.vencidos ?? 0) > 0 || t.cor === 'amarelo' || t.cor === 'vermelho') {
    return 'atencao';
  }
  return 'em_dia';
}

export interface LinhaDaTransmissora {
  organisationId: string | null;
  nome: string;
  cor: Cor | null;
  /** Do resumo dos fluxos; nulos quando o resumo não veio. */
  ativos: number | null;
  emDia: number | null;
  ultimaColetaEm: string | null;
  vencidos: number;
  atrasoMinutos: number;
  ultimaHora: { ok: number; erro: number } | null;
  taxaDeErro: number | null;
  situacao: SituacaoDaTransmissora;
}

/** Junta a saúde e o resumo pelo organisationId; transmissora só do resumo entra no fim, sem os números da saúde. */
export function linhasPorTransmissora(saude: readonly TransmissoraNaSaude[], resumo: ResumoDosFluxos | null): LinhaDaTransmissora[] {
  const doResumo = resumo?.itens ?? [];
  const linha = (t: TransmissoraNaSaude | null, r: ResumoDosFluxos['itens'][number] | null): LinhaDaTransmissora => {
    const ativos = r ? r.ativos : null;
    const vencidos = r ? r.vencidos : (t?.vencidos ?? 0);
    const emDia = ativos === null ? null : Math.max(0, ativos - vencidos);
    const cor = t?.cor ?? null;
    return {
      organisationId: t?.organisationId ?? r?.organisationId ?? null,
      nome: t?.nome ?? r!.nome,
      cor,
      ativos,
      emDia,
      ultimaColetaEm: r?.ultimaColetaEm ?? null,
      vencidos,
      atrasoMinutos: r?.atrasoMinutos ?? t?.atrasoMinutos ?? 0,
      ultimaHora: okEErro(t?.coletasUltimaHora, t?.taxaDeErro),
      taxaDeErro: t?.taxaDeErro ?? null,
      situacao: situacao({ ativos, emDia, vencidos, cor }),
    };
  };
  const juntadas = saude.map((t) => linha(t, doResumo.find((r) => t.organisationId !== undefined && r.organisationId === t.organisationId) ?? null));
  const sobras = doResumo.filter((r) => !saude.some((t) => t.organisationId === r.organisationId)).map((r) => linha(null, r));
  return [...juntadas, ...sobras];
}

export interface Cartoes {
  ativos: number | null;
  emDia: number | null;
  atrasados: number;
  coletas: number;
  ok: number;
  erro: number;
}

/** Os números dos quatro cartões da T30: os totais vêm do resumo e as coletas, da saúde. */
export function cartoes(linhas: readonly LinhaDaTransmissora[], resumo: ResumoDosFluxos | null): Cartoes {
  const ok = linhas.reduce((s, l) => s + (l.ultimaHora?.ok ?? 0), 0);
  const erro = linhas.reduce((s, l) => s + (l.ultimaHora?.erro ?? 0), 0);
  const atrasados = resumo ? resumo.totais.vencidos : linhas.reduce((s, l) => s + l.vencidos, 0);
  const ativos = resumo ? resumo.totais.ativos : null;
  return { ativos, emDia: ativos === null ? null : Math.max(0, ativos - atrasados), atrasados, coletas: ok + erro, ok, erro };
}

const PESO: Record<Cor, number> = { verde: 0, cinza: 1, amarelo: 2, vermelho: 3 };

/** A pior de duas cores (vermelho, amarelo, cinza, verde). */
export function pior(a: Cor, b: Cor): Cor {
  return PESO[b] > PESO[a] ? b : a;
}

/**
 * A faixa do topo da T30, em frase única e na cor da pior situação: "1.240 fluxos ativos: 1.198 em dia, 42 atrasados.
 * O mais atrasado está há 12 min, no Banco Alfa." e, quando houver, o motivo (parada, taxa de erro ou o da saúde).
 */
export function fraseDoTopo(saude: Pick<SaudeDoColetor, 'semaforo' | 'motivo'>, linhas: readonly LinhaDaTransmissora[], numeros: Cartoes): { cor: Cor; texto: string } {
  const frases: string[] = [];
  if (numeros.ativos === null) {
    frases.push(numeros.atrasados === 0 ? 'Nenhum fluxo atrasado.' : `${milhar(numeros.atrasados)} ${numeros.atrasados === 1 ? 'fluxo atrasado' : 'fluxos atrasados'}.`);
  } else if (numeros.atrasados === 0) {
    frases.push(`${milhar(numeros.ativos)} fluxos ativos, todos em dia.`);
  } else {
    frases.push(`${milhar(numeros.ativos)} fluxos ativos: ${milhar(numeros.emDia!)} em dia, ${milhar(numeros.atrasados)} atrasados.`);
  }
  const atrasadas = linhas.filter((l) => l.vencidos > 0 && l.atrasoMinutos > 0).sort((a, b) => b.atrasoMinutos - a.atrasoMinutos);
  if (atrasadas[0]) {
    frases.push(`O mais atrasado está há ${atraso(atrasadas[0].atrasoMinutos)}, no ${atrasadas[0].nome}.`);
  }
  const motivos: string[] = [];
  const paradas = linhas.filter((l) => l.situacao === 'parado').map((l) => l.nome);
  if (paradas.length > 0) {
    motivos.push(`Parado: ${paradas.join(', ')}.`);
  }
  const comErro = linhas.filter((l) => (l.cor === 'amarelo' || l.cor === 'vermelho') && (l.taxaDeErro ?? 0) > 0).sort((a, b) => b.taxaDeErro! - a.taxaDeErro!);
  if (comErro[0]) {
    motivos.push(`Taxa de erro de ${percentual(comErro[0].taxaDeErro!)} no ${comErro[0].nome}.`);
  }
  if (motivos.length === 0 && saude.motivo && saude.semaforo !== 'verde') {
    motivos.push(saude.motivo.endsWith('.') ? saude.motivo : `${saude.motivo}.`);
  }
  const cor = linhas.reduce<Cor>((c, l) => pior(c, SELOS[l.situacao].cor), saude.semaforo);
  return { cor, texto: [...frases, ...motivos].join(' ') };
}

/** O cartão "Lista de consentimentos" da T30, com a última releitura (RN81a do Coletor). */
export function cartaoDaReleitura(releitura: ReleituraDaLista | null | undefined, agora: string): { cor: Cor; principal: string; detalhe: string } {
  if (!releitura) {
    return { cor: 'cinza', principal: '—', detalhe: 'O Coletor não informou a releitura.' };
  }
  const ultima = releitura.ultima;
  if (!ultima) {
    return { cor: 'cinza', principal: 'ainda não relida', detalhe: 'O Coletor ainda não releu a lista.' };
  }
  const quando = haQuanto(ultima.inicio, agora);
  if (ultima.resultado === 'ok') {
    const tipo = ultima.tipo === 'inteira' ? ' · lista inteira' : '';
    return { cor: 'verde', principal: `relida ${quando}`, detalhe: `${milhar(ultima.gravados)} ${ultima.gravados === 1 ? 'novo' : 'novos'}${tipo}` };
  }
  const certa = releitura.ultimaComSucessoEm ? `a última que deu certo foi ${haQuanto(releitura.ultimaComSucessoEm, agora)}` : 'nenhuma deu certo ainda';
  return { cor: 'vermelho', principal: `falhou ${quando}`, detalhe: `${certa[0]!.toUpperCase()}${certa.slice(1)}.` };
}
