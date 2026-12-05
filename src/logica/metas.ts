import type { Cor } from '../api/tipos';
import { milhar } from './datas';

/** Um indicador do desempenho com meta e cor (P-04 do PCM; spec 016 do back-office). */
export interface IndicadorPcm {
  dia: string;
  organizacao: string | null;
  organizacaoNome?: string | null;
  indicador: string;
  valor: number | null;
  metaInterna: number | null;
  metaOficial: number | null;
  cor: Cor;
  situacao: 'provisorio' | 'fechado';
}

/** Uma meta do PCM (P-09): a oficial é só leitura; a interna, a pessoa ajusta. */
export interface MetaPcm {
  indicador: string;
  nome: string;
  sentido: 'maior-melhor' | 'menor-melhor';
  metaOficial: number | null;
  metaInterna: number;
}

/** Os indicadores na ordem das colunas da visão geral. */
export const INDICADORES: { codigo: string; nome: string }[] = [
  { codigo: 'disponibilidade_diaria', nome: 'Disponibilidade do dia' },
  { codigo: 'disponibilidade_longa', nome: 'Disponibilidade de 90 dias' },
  { codigo: 'sucesso', nome: 'Chamadas com sucesso' },
  { codigo: 'limites_por_dia', nome: 'Limites no dia (429, 423, 529)' },
];

export function nomeDoIndicador(codigo: string): string {
  return INDICADORES.find((i) => i.codigo === codigo)?.nome ?? codigo;
}

/** Limites são contagem; os outros, fração mostrada em percentual com duas casas ("99,72%"). */
export function valorDoIndicador(codigo: string, valor: number | null | undefined): string {
  if (valor === null || valor === undefined) {
    return '—';
  }
  return codigo === 'limites_por_dia' ? milhar(valor) : `${(valor * 100).toFixed(2).replace('.', ',')}%`;
}

/** "interna 98,00% · oficial 95,00%"; sem oficial, só a interna. */
export function metasDoIndicador(i: Pick<IndicadorPcm, 'indicador' | 'metaInterna' | 'metaOficial'>): string {
  const interna = `interna ${valorDoIndicador(i.indicador, i.metaInterna)}`;
  return i.metaOficial === null ? interna : `${interna} · oficial ${valorDoIndicador(i.indicador, i.metaOficial)}`;
}

const PESO: Record<string, number> = { vermelho: 0, amarelo: 1, verde: 2, cinza: 3 };

export interface LinhaDoBanco {
  organizacao: string;
  nome: string;
  por: Record<string, IndicadorPcm>;
  pior: Cor;
}

/** Uma linha por banco, com a pior cor; os piores primeiro e, no empate, pelo nome. */
export function linhasPorBanco(itens: readonly IndicadorPcm[]): LinhaDoBanco[] {
  const linhas = new Map<string, LinhaDoBanco>();
  for (const i of itens) {
    const chave = i.organizacao ?? '';
    const linha = linhas.get(chave) ?? { organizacao: chave, nome: i.organizacaoNome ?? (chave || 'sem organização'), por: {}, pior: 'cinza' as Cor };
    linha.por[i.indicador] = i;
    if (PESO[i.cor]! < PESO[linha.pior]!) {
      linha.pior = i.cor;
    }
    linhas.set(chave, linha);
  }
  return [...linhas.values()].sort((a, b) => PESO[a.pior]! - PESO[b.pior]! || a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** "2 bancos no vermelho, 1 no amarelo e 3 no verde"; sem indicador, nulo. */
export function resumoDasCores(linhas: readonly LinhaDoBanco[]): string | null {
  if (linhas.length === 0) {
    return null;
  }
  const contar = (cor: Cor) => linhas.filter((l) => l.pior === cor).length;
  const partes = (['vermelho', 'amarelo', 'verde'] as const).filter((c) => contar(c) > 0).map((c) => `${contar(c)} no ${c}`);
  const texto = partes.length === 1 ? partes[0]! : `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}`;
  return `${linhas.length === 1 ? '1 banco' : `${linhas.length} bancos`}: ${texto}.`;
}

/** O dia de hoje em UTC, que é o dia da medição do PCM. */
export function hojeUtc(agora: Date = new Date()): string {
  return agora.toISOString().slice(0, 10);
}

/** A meta como a pessoa digita: percentual para fração ("98" para 0.98), contagem para os limites. */
export function metaParaTexto(m: Pick<MetaPcm, 'sentido'>, valor: number): string {
  return m.sentido === 'menor-melhor' ? String(valor) : String(Math.round(valor * 10000) / 100).replace('.', ',');
}

/**
 * Lê o que a pessoa digitou e confere a RN61: a interna nunca é mais frouxa que a oficial. Devolve o valor do PCM
 * (fração ou contagem) ou a frase do erro.
 */
export function lerMeta(m: Pick<MetaPcm, 'sentido' | 'metaOficial'>, texto: string): { valor: number } | { erro: string } {
  const numero = Number(texto.trim().replace(',', '.'));
  if (texto.trim() === '' || !Number.isFinite(numero) || numero < 0) {
    return { erro: 'Digite um número maior ou igual a zero.' };
  }
  if (m.sentido === 'menor-melhor') {
    return Number.isInteger(numero) ? { valor: numero } : { erro: 'Digite uma contagem inteira.' };
  }
  if (numero > 100) {
    return { erro: 'Digite um percentual de 0 a 100.' };
  }
  const valor = Math.round(numero * 100) / 10000;
  return m.metaOficial !== null && valor < m.metaOficial
    ? { erro: `A meta interna não pode ser mais frouxa que a oficial (${metaParaTexto(m, m.metaOficial)}%).` }
    : { valor };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function fapiValido(texto: string): boolean {
  return UUID.test(texto.trim());
}

/** O resultado do MQD em palavras, com a cor. */
export function resultadoDoMqd(resultado: string | null | undefined): { texto: string; cor: Cor } {
  if (resultado === 'valid') {
    return { texto: 'Resposta válida', cor: 'verde' };
  }
  if (resultado === 'invalid') {
    return { texto: 'Resposta inválida', cor: 'vermelho' };
  }
  return resultado === 'not_validated' ? { texto: 'Não validada', cor: 'cinza' } : { texto: 'Sem validação no MQD', cor: 'cinza' };
}

/** "1 ocorrência aberta", "12 ocorrências abertas" ou "mais de 100 ocorrências abertas" quando a lista tem outra página. */
export function ocorrenciasAbertas(quantas: number, haMais: boolean): string {
  if (haMais) {
    return `mais de ${milhar(quantas)} ocorrências abertas`;
  }
  return quantas === 1 ? '1 ocorrência aberta' : `${milhar(quantas)} ocorrências abertas`;
}
