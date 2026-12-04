import type { EvolucaoDosErros } from '../api/tipos';
import { consulta } from './mqd';

/** Uma hora do gráfico da coleta: o total, as que contam falha e as sem sucesso que não contam falha. */
export interface HoraDoGrafico {
  hora: string;
  coletas: number;
  comErro: number;
  semContarFalha: number;
}

/** A evolução sem filtro de erro: as ocorrências são todas as coletas sem sucesso, e a diferença para as com falha é o que não conta falha. */
export function horasDoGrafico(itens: EvolucaoDosErros['itens']): HoraDoGrafico[] {
  return itens.map((h) => ({
    hora: h.hora,
    coletas: h.coletas,
    comErro: h.comFalha,
    semContarFalha: Math.max(0, h.ocorrencias - h.comFalha),
  }));
}

/** A evolução das coletas, de todos os bancos ou de um, sem filtro de erro. */
export function caminhoDoGrafico(banco: string | undefined, horas: number): string {
  return consulta('/v1/coletor/erros/evolucao', { transmissora: banco, horas: String(horas) });
}

/** O topo do eixo: o primeiro 1, 2, 2,5 ou 5 vezes uma potência de 10 que cabe o maior valor; nunca menos que 1. */
export function topoDoEixo(maior: number): number {
  if (maior <= 1) {
    return 1;
  }
  const potencia = 10 ** Math.floor(Math.log10(maior));
  const passo = [1, 2, 2.5, 5, 10].find((p) => p * potencia >= maior)!;
  return passo * potencia;
}

/** A posição horizontal de cada hora: a primeira na borda esquerda, a última na direita. */
export function xDaHora(indice: number, total: number, largura: number): number {
  return total <= 1 ? largura / 2 : (indice / (total - 1)) * largura;
}

/** A linha de uma série no SVG, de cima (0) para baixo (altura), com o zero na base. */
export function caminhoDaLinha(valores: number[], largura: number, altura: number, topo: number): string {
  return valores
    .map((v, i) => `${i === 0 ? 'M' : 'L'}${arredondar(xDaHora(i, valores.length, largura))},${arredondar(altura - (Math.min(v, topo) / topo) * altura)}`)
    .join(' ');
}

const arredondar = (n: number) => Math.round(n * 10) / 10;

/** A hora mais perto de uma posição horizontal (o ponteiro sobre o gráfico). */
export function horaMaisPerto(x: number, total: number, largura: number): number {
  if (total <= 1) {
    return 0;
  }
  return Math.min(total - 1, Math.max(0, Math.round((x / largura) * (total - 1))));
}
