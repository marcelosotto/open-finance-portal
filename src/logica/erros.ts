import type { Cor, EvolucaoDosErros, ItemDosErros, Problema } from '../api/tipos';
import { desfecho, nomeDoFluxo } from './agenda';
import { diaEHora, milhar } from './datas';

/**
 * Os níveis do zoom dos erros dentro da Saúde (T30), lidos do endereço:
 * #T30?erros=1 (todos os bancos) ou #T30?banco=… → os erros; com o erro (desfecho, código, família, fluxo e endpoint)
 * → a evolução e os fluxos; com o fluxoId → a chamada que falhou.
 */
export interface NivelDosErros {
  banco?: string;
  horas: number;
  familia?: string;
  fluxo?: string;
  endpoint?: string;
  desfecho?: string;
  codigo?: string;
  fluxoId?: string;
  /** A janela da evolução, em horas (24 sem escolha). */
  evolucao?: number;
}

export const JANELAS = [1, 6, 24, 48] as const;

const CAMPOS = ['banco', 'familia', 'fluxo', 'endpoint', 'desfecho', 'codigo', 'fluxoId'] as const;

function horasValidas(texto: string | undefined, padrao: number): number {
  const n = Number(texto);
  return Number.isInteger(n) && n >= 1 && n <= 48 ? n : padrao;
}

/** O nível pedido no endereço da T30; nulo é a Saúde de sempre. */
export function nivelDosErros(parametros: Record<string, string>): NivelDosErros | null {
  if (!parametros.erros && !parametros.banco && !parametros.fluxoId) {
    return null;
  }
  const nivel: NivelDosErros = { horas: horasValidas(parametros.horas, 1) };
  for (const campo of CAMPOS) {
    if (parametros[campo]) {
      nivel[campo] = parametros[campo];
    }
  }
  if (parametros.evolucao) {
    nivel.evolucao = horasValidas(parametros.evolucao, 24);
  }
  return nivel;
}

/** Os parâmetros do endereço para um nível: só o que está preenchido; sem banco, "erros=1" diz que é o zoom. */
export function parametrosDosErros(nivel: NivelDosErros): Record<string, string> {
  const parametros: Record<string, string> = nivel.banco ? {} : { erros: '1' };
  for (const campo of CAMPOS) {
    if (nivel[campo]) {
      parametros[campo] = nivel[campo]!;
    }
  }
  if (nivel.horas !== 1) {
    parametros.horas = String(nivel.horas);
  }
  if (nivel.evolucao) {
    parametros.evolucao = String(nivel.evolucao);
  }
  return parametros;
}

/** Em que nível o zoom está. */
export function etapa(nivel: NivelDosErros): 'erros' | 'erro' | 'chamada' {
  if (nivel.fluxoId) {
    return 'chamada';
  }
  return nivel.desfecho ? 'erro' : 'erros';
}

/** O mesmo nível sem os de baixo: voltar pela trilha mantém o banco e a janela. */
export function subir(nivel: NivelDosErros, para: 'erros' | 'erro'): NivelDosErros {
  const { fluxoId: _fluxo, ...semFluxo } = nivel;
  if (para === 'erro') {
    return semFluxo;
  }
  const { familia: _f, fluxo: _fl, endpoint: _e, desfecho: _d, codigo: _c, evolucao: _ev, ...soBanco } = semFluxo;
  return soBanco;
}

/** O nível do erro de um item do resumo, sem perder o banco e a janela de cima. */
export function abrirErro(nivel: NivelDosErros, item: Pick<ItemDosErros, 'familia' | 'fluxo' | 'endpoint' | 'desfecho' | 'codigo'>): NivelDosErros {
  const alvo: NivelDosErros = { ...subir(nivel, 'erros'), familia: item.familia, fluxo: item.fluxo, desfecho: item.desfecho };
  if (item.endpoint) {
    alvo.endpoint = item.endpoint;
  }
  if (item.codigo) {
    alvo.codigo = item.codigo;
  }
  return alvo;
}

function consulta(base: string, filtros: Record<string, string | undefined>): string {
  const partes = Object.entries(filtros).filter((par): par is [string, string] => Boolean(par[1]));
  return partes.length === 0 ? base : `${base}?${new URLSearchParams(partes).toString()}`;
}

export function caminhoDosErros(nivel: NivelDosErros): string {
  return consulta('/v1/coletor/erros', { transmissora: nivel.banco, horas: nivel.horas === 1 ? undefined : String(nivel.horas) });
}

export function caminhoDaEvolucao(nivel: NivelDosErros): string {
  return consulta('/v1/coletor/erros/evolucao', {
    transmissora: nivel.banco,
    familia: nivel.familia,
    fluxo: nivel.fluxo,
    endpoint: nivel.endpoint,
    desfecho: nivel.desfecho,
    codigo: nivel.codigo,
    horas: String(nivel.evolucao ?? 24),
  });
}

/** Os fluxos que estão agora com esse último desfecho e código, da falha mais recente para a mais antiga. */
export function caminhoDosFluxosComFalha(nivel: NivelDosErros, cursor?: string | null): string {
  return consulta('/v1/coletor/fluxos', {
    transmissora: nivel.banco,
    familia: nivel.familia,
    fluxo: nivel.fluxo,
    desfecho: nivel.desfecho,
    codigo: nivel.codigo,
    ordem: 'ultimaFalha',
    cursor: cursor ?? undefined,
  });
}

export function caminhoDaFalha(fluxoId: string): string {
  return `/v1/coletor/fluxos/falha?fluxoId=${encodeURIComponent(fluxoId)}`;
}

/**
 * O erro em poucas palavras: o status quando o código é HTTP ("500 · falha passageira", "202 · lista em
 * preparação"), senão o desfecho ("O banco não respondeu (timeout)", "Recurso indisponível por enquanto").
 */
export function rotuloDoErro(codigoDoDesfecho: string, codigo: string | null | undefined): string {
  const palavras = desfecho(codigoDoDesfecho).texto;
  if (codigo && /^\d{3}$/.test(codigo)) {
    return `${codigo} · ${palavras}`;
  }
  const frase = palavras.charAt(0).toUpperCase() + palavras.slice(1);
  return codigo && codigo !== codigoDoDesfecho && !codigo.startsWith('STATUS_') ? `${frase} (${codigo})` : frase;
}

/** "Transações da conta" e o endpoint, para a coluna do que falhou. */
export function ondeFalhou(item: Pick<ItemDosErros, 'familia' | 'fluxo' | 'endpoint'>): { nome: string; endpoint: string } {
  return { nome: nomeDoFluxo(item.familia, item.fluxo), endpoint: item.endpoint ?? '—' };
}

/** Um erro de vários bancos juntos (o zoom de todos os bancos, a partir do cartão). */
export interface ErroAgrupado extends Pick<ItemDosErros, 'familia' | 'fluxo' | 'endpoint' | 'desfecho' | 'codigo' | 'contaFalha' | 'explicacao' | 'regra'> {
  ocorrencias: number;
  coletasDoEndpoint: number;
  fluxosAfetados: number;
  aindaAcontecendo: boolean;
  ultimaEm: string | null;
  /** Os nomes e os organisationId dos bancos, na mesma ordem. */
  bancos: string[];
  organisationIds: string[];
}

/** Junta os itens do mesmo erro e endpoint de bancos diferentes, na ordem de ocorrências. */
export function agruparPorErro(itens: readonly ItemDosErros[]): ErroAgrupado[] {
  const grupos = new Map<string, ErroAgrupado>();
  for (const i of itens) {
    const chave = [i.familia, i.fluxo, i.endpoint, i.desfecho, i.codigo].join('|');
    const grupo = grupos.get(chave);
    if (!grupo) {
      grupos.set(chave, {
        familia: i.familia,
        fluxo: i.fluxo,
        endpoint: i.endpoint,
        desfecho: i.desfecho,
        codigo: i.codigo,
        contaFalha: i.contaFalha,
        explicacao: i.explicacao,
        regra: i.regra,
        ocorrencias: i.ocorrencias,
        coletasDoEndpoint: i.coletasDoEndpoint,
        fluxosAfetados: i.fluxosAfetados,
        aindaAcontecendo: i.aindaAcontecendo,
        ultimaEm: i.ultimaEm ?? null,
        bancos: [i.transmissora],
        organisationIds: [i.organisationId],
      });
      continue;
    }
    grupo.ocorrencias += i.ocorrencias;
    grupo.coletasDoEndpoint += i.coletasDoEndpoint;
    grupo.fluxosAfetados += i.fluxosAfetados;
    grupo.aindaAcontecendo ||= i.aindaAcontecendo;
    if (i.ultimaEm && (!grupo.ultimaEm || i.ultimaEm > grupo.ultimaEm)) {
      grupo.ultimaEm = i.ultimaEm;
    }
    grupo.bancos.push(i.transmissora);
    grupo.organisationIds.push(i.organisationId);
  }
  return [...grupos.values()].sort((a, b) => b.ocorrencias - a.ocorrencias);
}

/** As falhas por tipo de coleta, da que mais falha para a que menos falha (só o que conta falha). */
export function falhasPorTipo(itens: readonly ItemDosErros[]): { nome: string; familia: string; fluxo: string; falhas: number }[] {
  const tipos = new Map<string, { nome: string; familia: string; fluxo: string; falhas: number }>();
  for (const i of itens.filter((x) => x.contaFalha)) {
    const chave = `${i.familia}:${i.fluxo}`;
    const tipo = tipos.get(chave) ?? { nome: nomeDoFluxo(i.familia, i.fluxo), familia: i.familia, fluxo: i.fluxo, falhas: 0 };
    tipo.falhas += i.ocorrencias;
    tipos.set(chave, tipo);
  }
  return [...tipos.values()].sort((a, b) => b.falhas - a.falhas);
}

/** "140 de 200 coletas (70%)". */
export function parteDasColetas(ocorrencias: number, coletas: number): string {
  if (coletas <= 0) {
    return milhar(ocorrencias);
  }
  return `${milhar(ocorrencias)} de ${milhar(coletas)} coletas (${Math.round((ocorrencias / coletas) * 100)}%)`;
}

/** Se o erro ainda está acontecendo, em palavras e na cor. */
export function situacaoDoErro(aindaAcontecendo: boolean, ultimaEm: string | null | undefined): { texto: string; cor: Cor } {
  if (aindaAcontecendo) {
    return { texto: `Ainda acontecendo${ultimaEm ? ` (última vez ${diaEHora(ultimaEm)})` : ''}`, cor: 'vermelho' };
  }
  if (ultimaEm) {
    return { texto: `Parou: última vez ${diaEHora(ultimaEm)}`, cor: 'verde' };
  }
  return { texto: 'Sem ocorrência nas últimas 2 horas', cor: 'cinza' };
}

/** A frase do começo do problema na evolução. */
export function fraseDaEvolucao(e: Pick<EvolucaoDosErros, 'horas' | 'inicioDoProblema' | 'comecouAntesDaJanela' | 'aindaAcontecendo' | 'ultimaEm'>): { texto: string; cor: Cor } {
  if (!e.inicioDoProblema) {
    return { texto: `Nenhuma ocorrência nas últimas ${e.horas} horas.`, cor: 'verde' };
  }
  const comeco = e.comecouAntesDaJanela ? `Começou antes das últimas ${e.horas} horas` : `Começou em ${diaEHora(e.inicioDoProblema)}`;
  const agora = situacaoDoErro(e.aindaAcontecendo, e.ultimaEm);
  return { texto: `${comeco}. ${agora.texto}.`, cor: e.aindaAcontecendo ? 'vermelho' : 'amarelo' };
}

/** As barras da evolução: a altura pelas coletas da hora mais cheia, e quanto delas é o erro. */
export function barrasDaEvolucao(itens: EvolucaoDosErros['itens']): { hora: string; coletas: number; ocorrencias: number; altura: number; parteDoErro: number; comeco: boolean }[] {
  const maior = Math.max(1, ...itens.map((h) => Math.max(h.coletas, h.ocorrencias)));
  return itens.map((h, i) => ({
    hora: h.hora,
    coletas: h.coletas,
    ocorrencias: h.ocorrencias,
    altura: Math.round((Math.max(h.coletas, h.ocorrencias) / maior) * 100),
    parteDoErro: h.coletas > 0 ? Math.min(100, Math.round((h.ocorrencias / h.coletas) * 100)) : h.ocorrencias > 0 ? 100 : 0,
    comeco: h.ocorrencias > 0 && (i === 0 || itens[i - 1]!.ocorrencias === 0),
  }));
}

const PASSOS = ['5 min', '30 min', '2 h', '6 h', '24 h'];

/** A espera do backoff que levou à próxima tentativa (RN50): a da falha que acabou de acontecer. */
export function esperaDoBackoff(falhasSeguidas: number): string | null {
  return falhasSeguidas > 0 ? PASSOS[Math.min(falhasSeguidas, PASSOS.length) - 1]! : null;
}

/** "faltam 3 falhas" / "a próxima falha leva à quarentena" / "já em quarentena"; nulo quando não anda para lá. */
export function caminhoDaQuarentena(faltam: number | null | undefined, estado?: string): { texto: string; cor: Cor } | null {
  if (estado === 'em_quarentena') {
    return { texto: 'em quarentena: só volta por reativação', cor: 'vermelho' };
  }
  if (faltam === null || faltam === undefined) {
    return null;
  }
  if (faltam <= 1) {
    return { texto: 'a próxima falha leva à quarentena', cor: 'vermelho' };
  }
  return { texto: `faltam ${faltam} falhas para a quarentena`, cor: 'amarelo' };
}

const SEM_CORPO: Record<string, string> = {
  sem_resposta: 'Não houve resposta do banco (timeout ou rede).',
  vazio: 'O banco respondeu sem corpo.',
  fora_do_envelope: 'O corpo não é o envelope de erro oficial; o Coletor não guarda corpo de dados.',
  acima_do_teto: 'O corpo passou do teto da captura e não foi guardado.',
};

/** Por que o corpo não foi guardado (RN96 do Coletor). */
export function motivoSemCorpo(motivo: string | null | undefined): string {
  return motivo ? (SEM_CORPO[motivo] ?? motivo) : 'O corpo não foi guardado.';
}

/** O corpo guardado com recuo, quando é JSON; senão, como veio. */
export function corpoLegivel(corpo: string): string {
  try {
    return JSON.stringify(JSON.parse(corpo), null, 2);
  } catch {
    return corpo;
  }
}

/** Se o BFF disse que os erros da coleta não estão disponíveis neste ambiente (a base de transações do Coletor desligada). */
export function semErrosNoAmbiente(problema: Pick<Problema, 'type' | 'status'>): boolean {
  return problema.status === 503 && problema.type === 'urn:backoffice:sem-erros-da-coleta';
}
