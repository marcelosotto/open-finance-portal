import { PRODUTOS } from './simulador';

/** O público atendido por um banco simulado (T40), com o código do Simulador por trás. */
export const PUBLICOS = [
  { codigo: 'PF', rotulo: 'Pessoa física' },
  { codigo: 'PJ', rotulo: 'Pessoa jurídica' },
  { codigo: 'ambos', rotulo: 'Os dois' },
] as const;

/** Os perfis de comportamento prontos, com o rótulo e a descrição (T40, T41). */
export const PERFIS_DE_COMPORTAMENTO: Record<string, { rotulo: string; descricao: string }> = {
  estavel: { rotulo: 'Estável', descricao: 'Responde rápido e quase sem erro.' },
  lento: { rotulo: 'Lento', descricao: 'Responde devagar; às vezes passa do tempo.' },
  instavel: { rotulo: 'Instável', descricao: 'Erra com frequência, com 500 e 504.' },
  timeout: { rotulo: 'Timeout', descricao: 'Demora tanto que a chamada termina sem resposta.' },
  restritivo: { rotulo: 'Restritivo', descricao: 'Limita as chamadas e responde 429 cedo.' },
};

/** Os tipos de lançamento da T41, pelo código oficial de transactionType. */
export const LANCAMENTOS = [
  { codigo: 'PIX', rotulo: 'Pix' },
  { codigo: 'TED', rotulo: 'TED' },
  { codigo: 'BOLETO', rotulo: 'Boleto' },
  { codigo: 'CARTAO', rotulo: 'Cartão' },
  { codigo: 'DEPOSITO', rotulo: 'Depósito' },
  { codigo: 'SAQUE', rotulo: 'Saque' },
  { codigo: 'FOLHA_PAGAMENTO', rotulo: 'Folha' },
  { codigo: 'TARIFA_SERVICOS_AVULSOS', rotulo: 'Tarifas' },
  { codigo: 'RENDIMENTO_APLIC_FINANCEIRA', rotulo: 'Rendimento' },
  { codigo: 'OUTROS', rotulo: 'Outros' },
] as const;

/** Os tipos de efeito da regra de cenário (T42). */
export const TIPOS_DE_EFEITO = [
  { codigo: 'status', rotulo: 'Forçar status' },
  { codigo: 'indisponibilidade', rotulo: 'Janela de indisponibilidade' },
  { codigo: 'latencia', rotulo: 'Atraso extra' },
  { codigo: 'defeito', rotulo: 'Defeito de dado' },
  { codigo: 'transporte', rotulo: 'Falha de transporte' },
] as const;

export const INDISPONIBILIDADES = [
  { codigo: '503', rotulo: '503 fora do ar' },
  { codigo: '504', rotulo: '504 sem resposta a tempo' },
  { codigo: 'corte', rotulo: 'Conexão cortada' },
] as const;

export const FALHAS = [
  { codigo: 'conexao-cortada', rotulo: 'Conexão cortada' },
  { codigo: 'corpo-truncado', rotulo: 'Corpo truncado' },
  { codigo: 'json-invalido', rotulo: 'JSON inválido' },
] as const;

/** As anomalias de protocolo, em português (T42). */
export const ANOMALIAS: Record<string, string> = {
  'revogado-com-403': 'Revogado com 403',
  'chave-recusada-com-422': 'Chave de paginação recusada com 422',
  'interacao-diferente': 'x-fapi-interaction-id diferente',
};

/** O rótulo de um código num catálogo, ou o próprio código se ele não estiver lá. */
export function rotulo(catalogo: readonly { codigo: string; rotulo: string }[], codigo: string | null | undefined): string {
  return catalogo.find((c) => c.codigo === codigo)?.rotulo ?? codigo ?? '—';
}

/** O nome do perfil de comportamento em português. */
export function nomeDoComportamento(codigo: string): string {
  return PERFIS_DE_COMPORTAMENTO[codigo]?.rotulo ?? codigo;
}

/** Os produtos em palavras, ou "nenhum". */
export function produtosEmPalavras(codigos: readonly string[] | null | undefined): string {
  const lista = (codigos ?? []).map((c) => rotulo(PRODUTOS, c));
  return lista.length === 0 ? 'nenhum' : lista.join(', ');
}

/** Os códigos marcados, na ordem do catálogo, depois de marcar ou desmarcar um. */
export function marcar(catalogo: readonly { codigo: string }[], marcados: readonly string[], codigo: string, ligado: boolean): string[] {
  const conjunto = new Set(marcados);
  if (ligado) {
    conjunto.add(codigo);
  } else {
    conjunto.delete(codigo);
  }
  return catalogo.map((c) => c.codigo).filter((c) => conjunto.has(c));
}

/** Nome de perfil de dados ou de regra: minúsculas, números e hífen. */
export function nomeValido(nome: string): boolean {
  return /^[a-z0-9][a-z0-9-]{0,62}$/.test(nome);
}

/** O nome da cópia de um perfil: "{nome}-copia", e um número se já existir. */
export function nomeDaCopia(nome: string, existentes: readonly string[]): string {
  const base = `${nome}-copia`;
  let candidato = base;
  for (let n = 2; existentes.includes(candidato); n++) {
    candidato = `${base}-${n}`;
  }
  return candidato;
}

interface Comportamento {
  taxaDeErroPct?: number;
  latenciaPorClasse?: Record<string, { tipicoMs?: number }>;
}

/** Como o perfil se comporta, em uma linha: erro e latência típica da classe média (T41). */
export function resumoDoComportamento(comportamento: Comportamento | null | undefined): string {
  const erro = comportamento?.taxaDeErroPct;
  const tipico = comportamento?.latenciaPorClasse?.media?.tipicoMs;
  const partes = [
    erro === undefined ? null : `erro ${String(erro).replace('.', ',')}%`,
    tipico === undefined ? null : `latência típica ${tipico} ms`,
  ].filter((p): p is string => p !== null);
  return partes.length === 0 ? '—' : partes.join(' · ');
}

export interface Efeito {
  tipo: string;
  status?: number;
  resultado?: string;
  latenciaMs?: number;
  defeito?: string;
  falha?: string;
}

/** O efeito da regra em palavras, para a lista da T42. */
export function descreverEfeito(efeito: Efeito | null | undefined): string {
  switch (efeito?.tipo) {
    case 'status':
      return `Forçar ${efeito.status}`;
    case 'indisponibilidade':
      return `Indisponível: ${rotulo(INDISPONIBILIDADES, efeito.resultado)}`;
    case 'latencia':
      return `Atraso de ${efeito.latenciaMs} ms${(efeito.latenciaMs ?? 0) > 15000 ? ' (termina em 504)' : ''}`;
    case 'defeito':
      return `Defeito: ${efeito.defeito}`;
    case 'transporte':
      return `Falha: ${rotulo(FALHAS, efeito.falha)}`;
    default:
      return efeito?.tipo ?? '—';
  }
}

/** Os campos do formulário do efeito (texto, como nos campos da tela). */
export interface CamposDoEfeito {
  tipo: string;
  status: string;
  resultado: string;
  latenciaMs: string;
  defeito: string;
  falha: string;
}

/** Os campos do formulário a partir do efeito gravado; sem efeito, um atraso vazio. */
export function camposDoEfeito(efeito: Efeito | null | undefined): CamposDoEfeito {
  return {
    tipo: efeito?.tipo ?? 'latencia',
    status: efeito?.status === undefined ? '' : String(efeito.status),
    resultado: efeito?.resultado ?? '503',
    latenciaMs: efeito?.latenciaMs === undefined ? '' : String(efeito.latenciaMs),
    defeito: efeito?.defeito ?? '',
    falha: efeito?.falha ?? 'conexao-cortada',
  };
}

/** O efeito a mandar: só o campo do tipo escolhido. */
export function efeitoDosCampos(campos: CamposDoEfeito): Efeito {
  switch (campos.tipo) {
    case 'status':
      return { tipo: 'status', status: Number(campos.status) };
    case 'indisponibilidade':
      return { tipo: 'indisponibilidade', resultado: campos.resultado };
    case 'latencia':
      return { tipo: 'latencia', latenciaMs: Number(campos.latenciaMs) };
    case 'defeito':
      return { tipo: 'defeito', defeito: campos.defeito };
    default:
      return { tipo: 'transporte', falha: campos.falha };
  }
}

/** O efeito preenchido o bastante para salvar: status de 400 a 599 (ou 200), atraso de 0 para cima, defeito escolhido. */
export function efeitoCompleto(campos: CamposDoEfeito): boolean {
  switch (campos.tipo) {
    case 'status': {
      const status = Number(campos.status);
      return campos.status !== '' && Number.isInteger(status) && (status === 200 || (status >= 400 && status <= 599));
    }
    case 'latencia':
      return campos.latenciaMs !== '' && Number(campos.latenciaMs) >= 0;
    case 'defeito':
      return campos.defeito !== '';
    default:
      return true;
  }
}

interface Alcance {
  instituicao?: string | null;
  endpoint?: string | null;
  cliente?: string | null;
}

/** O alcance da regra em palavras: banco, endpoint e cliente fictício. */
export function descreverAlcance(regra: Alcance, nomeDoBanco: (endereco: string) => string): string {
  const partes = [
    regra.instituicao ? nomeDoBanco(regra.instituicao) : null,
    regra.endpoint ?? null,
    regra.cliente ? `cliente ${regra.cliente}` : null,
  ].filter((p): p is string => p !== null);
  return partes.length === 0 ? 'todos' : partes.join(' · ');
}

/** O valor do campo de data e hora (UTC) a partir do instante ISO; vazio se não houver. */
export function campoDeData(iso: string | null | undefined): string {
  return iso ? new Date(iso).toISOString().slice(0, 16) : '';
}

/** O instante ISO em UTC a partir do campo de data e hora; nulo se vazio. */
export function dataDoCampo(campo: string): string | null {
  return campo === '' ? null : `${campo}:00Z`;
}

/** O período da regra em palavras (UTC); sem período, vale até desligar. */
export function descreverPeriodo(inicio: string | null | undefined, fim: string | null | undefined): string {
  const formatar = (iso: string) => campoDeData(iso).replace('T', ' ');
  if (!inicio && !fim) {
    return 'até desligar';
  }
  return `${inicio ? formatar(inicio) : '…'} a ${fim ? formatar(fim) : '…'} UTC`;
}

/** Fim depois do início, quando os dois existem. */
export function periodoValido(inicio: string, fim: string): boolean {
  return inicio === '' || fim === '' || inicio < fim;
}

/** Os bancos que usam cada perfil de comportamento (T41). */
export function bancosPorPerfil(bancos: readonly { nome: string; perfil: string }[]): Record<string, string[]> {
  const mapa: Record<string, string[]> = {};
  for (const b of bancos) {
    (mapa[b.perfil] ??= []).push(b.nome);
  }
  return mapa;
}

/** O valor em reais, com duas casas, para a lista dos perfis de dados. */
export function reais(valor: number | null | undefined): string {
  return valor === null || valor === undefined ? '—' : `R$ ${valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
