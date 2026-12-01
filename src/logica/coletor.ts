import type { Cor, ReleituraDaLista } from '../api/tipos';
import { horaComSegundos } from './datas';

/** Os itens do Coletor no catálogo de configuração do BFF (T32, T33; spec 005 do BFF). */
export interface ItemDoColetor {
  chave: string;
  nome: string | null;
  versao: string | null;
  valor: Record<string, unknown> | null;
  ultimaMudanca?: { usuario: string; motivo: string; em: string } | null;
}

export const PREFIXO_DA_TRANSMISSORA = 'coletor.transmissoras.';

/** As seções da T32, na ordem do BFF. */
export function secoes(itens: readonly ItemDoColetor[]): ItemDoColetor[] {
  return itens.filter((i) => i.chave.startsWith('coletor.') && !i.chave.startsWith(PREFIXO_DA_TRANSMISSORA));
}

/** As transmissoras da T33. */
export function transmissoras(itens: readonly ItemDoColetor[]): ItemDoColetor[] {
  return itens.filter((i) => i.chave.startsWith(PREFIXO_DA_TRANSMISSORA));
}

/** O rótulo de cada campo, com a regra que a tela mostra (T32). */
const ROTULOS: Record<string, { rotulo: string; regra?: string }> = {
  tetoDaColetaPct: { rotulo: 'Teto da coleta (% da cota mensal)', regra: '1% a 100%, menor que a parada' },
  paradaPeloTotalPct: { rotulo: 'Parada pelo total (% da cota)', regra: '1% a 100%' },
  metodos: { rotulo: 'Métodos', regra: 'Ao menos um' },
  statusDe: { rotulo: 'Status de', regra: '100 a 599' },
  statusAte: { rotulo: 'Status até', regra: '100 a 599' },
  corpoNaoVazio: { rotulo: 'Só com corpo' },
  soEndpointDoCatalogo: { rotulo: 'Só endpoint do catálogo' },
  ligados: { rotulo: 'Fluxos ligados', regra: 'Vale em até 30 segundos' },
  periodicidadeDeRecursos: { rotulo: 'Periodicidade da lista de recursos' },
  versoesDesligadas: { rotulo: 'Versões desligadas' },
  vermelhoAtrasoMinutos: { rotulo: 'Vermelho com atraso de (min)', regra: 'Maior que o amarelo' },
  amareloAtrasoMinutos: { rotulo: 'Amarelo com atraso de (min)', regra: 'Menor que o vermelho' },
  amareloTaxaDeErroPct: { rotulo: 'Amarelo com taxa de erro de (%)', regra: '0% a 100%' },
  leaseSegundos: { rotulo: 'Lease (s)' },
  tetoPorClaim: { rotulo: 'Teto por claim', regra: 'Ao menos 1' },
  fracaoDoTpm: { rotulo: 'Fração do TPM', regra: 'Maior que 0, até 1' },
  timeoutSegundos: { rotulo: 'Timeout (s)', regra: '1 a 15 (F07)' },
  vermelho: { rotulo: 'Canais do vermelho' },
  amarelo: { rotulo: 'Canais do amarelo' },
  informativo: { rotulo: 'Canais do informativo' },
};

export function rotulo(campo: string): string {
  return ROTULOS[campo]?.rotulo ?? campo;
}

export function regra(campo: string): string {
  return ROTULOS[campo]?.regra ?? '';
}

/** Os métodos que o filtro do MQD aceita (contrato do Coletor). */
export const METODOS = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'] as const;

interface FluxoLigado {
  familia: string;
  fluxo: string;
  periodicidade: string;
}

export function fluxo(f: FluxoLigado): string {
  return `${f.familia} · ${f.fluxo} (${f.periodicidade})`;
}

/** O valor de um campo como a leitura mostra. */
export function mostrar(valor: unknown): string {
  if (valor === null || valor === undefined) {
    return '—';
  }
  if (typeof valor === 'boolean') {
    return valor ? 'Sim' : 'Não';
  }
  if (Array.isArray(valor)) {
    return valor.length === 0 ? '—' : valor.map((v) => (typeof v === 'object' ? fluxo(v as FluxoLigado) : String(v))).join(', ');
  }
  return typeof valor === 'object' ? JSON.stringify(valor) : String(valor);
}

/** O tipo do campo no formulário (T32: número, caixas de marcar ou texto; nunca texto livre onde há lista). */
export type TipoDeCampo = 'numero' | 'marcar' | 'metodos' | 'fluxos' | 'lista' | 'texto';

export function tipoDoCampo(campo: string, valor: unknown): TipoDeCampo {
  if (campo === 'metodos') {
    return 'metodos';
  }
  if (campo === 'ligados') {
    return 'fluxos';
  }
  if (typeof valor === 'number') {
    return 'numero';
  }
  if (typeof valor === 'boolean') {
    return 'marcar';
  }
  return Array.isArray(valor) ? 'lista' : 'texto';
}

/** O valor do formulário de volta ao tipo do Coletor: número, lista separada por vírgula ou texto. */
export function converter(tipo: TipoDeCampo, texto: string): unknown {
  if (tipo === 'numero') {
    const numero = Number(texto.replace(',', '.'));
    return texto.trim() === '' || Number.isNaN(numero) ? texto : numero;
  }
  if (tipo === 'lista') {
    return texto
      .split(',')
      .map((t) => t.trim())
      .filter((t) => t.length > 0);
  }
  return texto;
}

/** O texto do campo no formulário. */
export function paraTexto(valor: unknown): string {
  return Array.isArray(valor) ? valor.join(', ') : valor === null || valor === undefined ? '' : String(valor);
}

/** O organisationId abreviado da lista (T33). */
export function abreviar(id: string): string {
  return id.length > 13 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id;
}

/** O organisationId do Diretório: 36 caracteres, no formato UUID. */
export function organisationIdValido(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id.trim());
}

/** As famílias da coleta ativa, com o código do Coletor por trás (T31). */
export const FAMILIAS = [
  { codigo: 'recursos', rotulo: 'Recursos' },
  { codigo: 'contas', rotulo: 'Contas' },
  { codigo: 'cartao', rotulo: 'Cartão de crédito' },
  { codigo: 'emprestimo', rotulo: 'Empréstimos' },
] as const;

/** O caminho da lista de fluxos com os filtros e a página (T31); filtro vazio fica de fora. */
export function caminhoDosFluxos(estado: string, filtros: { transmissora: string; familia: string }, cursor?: string | null): string {
  const partes = [`estado=${encodeURIComponent(estado)}`];
  if (filtros.transmissora) {
    partes.push(`transmissora=${encodeURIComponent(filtros.transmissora)}`);
  }
  if (filtros.familia) {
    partes.push(`familia=${encodeURIComponent(filtros.familia)}`);
  }
  if (cursor) {
    partes.push(`cursor=${encodeURIComponent(cursor)}`);
  }
  return `/v1/coletor/fluxos?${partes.join('&')}`;
}

/** Uma contagem por chave em uma linha ("ok 10 · erro 2"), ou "nenhum". */
export function contagens(mapa: Record<string, number> | null | undefined): string {
  const pares = Object.entries(mapa ?? {});
  return pares.length === 0 ? 'nenhum' : pares.map(([chave, n]) => `${chave} ${n}`).join(' · ');
}

interface AlertaDoColetor {
  nivel: string;
  banco: string | null;
  detalhe: string;
}

/** O alerta mais grave para o topo da T30 ("Banco Lento: atraso de 2 h (e mais 1)"); nulo sem alerta. */
export function alertaPrincipal(alertas: readonly AlertaDoColetor[] | null | undefined): string | null {
  const lista = alertas ?? [];
  if (lista.length === 0) {
    return null;
  }
  const peso = (a: AlertaDoColetor) => (a.nivel === 'vermelho' ? 0 : a.nivel === 'amarelo' ? 1 : 2);
  const primeiro = [...lista].sort((a, b) => peso(a) - peso(b))[0]!;
  return `${primeiro.banco ?? 'Coletor'}: ${primeiro.detalhe}${lista.length > 1 ? ` (e mais ${lista.length - 1})` : ''}`;
}

/** O que muda entre o valor atual e o rascunho, campo a campo, para "Ver antes e depois" (T32). */
export function diferencas(antes: Record<string, unknown>, depois: Record<string, unknown>): { campo: string; antes: string; depois: string }[] {
  const campos = [...new Set([...Object.keys(antes), ...Object.keys(depois)])];
  return campos
    .map((campo) => ({ campo, antes: mostrar(antes[campo]), depois: mostrar(depois[campo]) }))
    .filter((d) => d.antes !== d.depois);
}

/**
 * A linha da última releitura da lista na T30 (RN81a do Coletor): verde quando deu certo, vermelha quando falhou,
 * cinza antes da primeira. Nula quando o Coletor não manda a releitura.
 */
export function fraseDaReleitura(releitura: ReleituraDaLista | null | undefined): { cor: Cor; texto: string } | null {
  if (!releitura) {
    return null;
  }
  const ultima = releitura.ultima;
  if (!ultima) {
    return { cor: 'cinza', texto: 'O Coletor ainda não releu a lista de consentimentos.' };
  }
  const qual = ultima.tipo === 'inteira' ? 'Releitura da lista inteira' : 'Releitura da lista';
  const hora = horaComSegundos(ultima.inicio);
  if (ultima.resultado === 'ok') {
    return { cor: 'verde', texto: `✓ ${qual} às ${hora}: deu certo · ${ultima.lidos} lidos, ${ultima.gravados} gravados` };
  }
  const certa = releitura.ultimaComSucessoEm ? `A última que deu certo foi às ${horaComSegundos(releitura.ultimaComSucessoEm)}.` : 'Nenhuma deu certo ainda.';
  const motivo = ultima.falha ? ` Motivo: ${ultima.falha}` : '';
  return { cor: 'vermelho', texto: `✕ ${qual} falhou às ${hora}. ${certa}${motivo}` };
}
