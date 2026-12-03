import type { Cor } from '../api/tipos';

/** As famílias do Validador MQD pelo nome da API (`family`), com o nome que a tela mostra. */
export const FAMILIAS_DO_MQD = [
  { codigo: 'accounts', rotulo: 'Contas' },
  { codigo: 'credit-cards-accounts', rotulo: 'Cartão de crédito' },
  { codigo: 'loans', rotulo: 'Empréstimos' },
  { codigo: 'financings', rotulo: 'Financiamentos' },
  { codigo: 'invoice-financings', rotulo: 'Direitos creditórios descontados' },
  { codigo: 'unarranged-accounts-overdraft', rotulo: 'Adiantamento a depositantes' },
  { codigo: 'bank-fixed-incomes', rotulo: 'Renda fixa bancária' },
  { codigo: 'credit-fixed-incomes', rotulo: 'Renda fixa crédito' },
  { codigo: 'variable-incomes', rotulo: 'Renda variável' },
  { codigo: 'treasure-titles', rotulo: 'Títulos do Tesouro' },
  { codigo: 'funds', rotulo: 'Fundos de investimento' },
  { codigo: 'exchanges', rotulo: 'Câmbio' },
  { codigo: 'resources', rotulo: 'Recursos' },
  { codigo: 'consents', rotulo: 'Consentimentos' },
  { codigo: 'customers', rotulo: 'Dados cadastrais' },
] as const;

/** O nome da família na tela; uma família nova aparece com o nome da API. */
export function nomeDaFamilia(codigo: string | null | undefined): string {
  if (!codigo) {
    return 'Todas';
  }
  return FAMILIAS_DO_MQD.find((f) => f.codigo === codigo)?.rotulo ?? codigo;
}

/** "97,8%" para um índice de 0 a 1, com uma casa; sem valor, "—". */
export function indicePercentual(valor: number | null | undefined): string {
  if (valor === null || valor === undefined) {
    return '—';
  }
  return `${(valor * 100).toFixed(1).replace('.', ',')}%`;
}

/** "0,962" para o IQD e o IQF, com três casas; sem valor, "—". */
export function indice(valor: number | null | undefined): string {
  if (valor === null || valor === undefined) {
    return '—';
  }
  return valor.toFixed(3).replace('.', ',');
}

/** A cor do semáforo do MQD; "cinza" e qualquer valor desconhecido ficam cinza. */
export function corDoMqd(semaforo: string | null | undefined): Cor {
  return semaforo === 'verde' || semaforo === 'amarelo' || semaforo === 'vermelho' ? semaforo : 'cinza';
}

/** A classificação do IQD em palavras e cor (RN54 do MQD). */
export function classificacao(valor: string | null | undefined): { texto: string; cor: Cor } {
  switch (valor) {
    case 'CONFORME':
      return { texto: 'Conforme', cor: 'verde' };
    case 'NAO_CONFORME':
      return { texto: 'Não conforme', cor: 'vermelho' };
    default:
      return { texto: 'Sem dado no mês', cor: 'cinza' };
  }
}

/** O que cada gatilho de alerta quer dizer (RN65 do MQD). */
export const GATILHOS: Record<string, string> = {
  A1: 'IC de um endpoint, como transmissora, abaixo do amarelo na última hora',
  A2: 'Erro novo de schema, como transmissora',
  A3: 'Prévia do IQF de uma família abaixo de 0,95 no mês',
  A4: 'IC de uma transmissora, como receptora, abaixo do amarelo',
  A5: 'Cliente oficial sem reporte, cobertura baixa ou ingestão atrasada',
};

export function nomeDoGatilho(gatilho: string | null | undefined): string {
  return (gatilho && GATILHOS[gatilho]) ?? gatilho ?? '—';
}

/** O nível do alerta em cor: vermelho, amarelo e informativo (cinza). */
export function corDoNivel(nivel: string | null | undefined): Cor {
  return nivel === 'vermelho' || nivel === 'amarelo' ? nivel : 'cinza';
}

export const ESTADOS_DO_ERRO = [
  { codigo: 'novo', rotulo: 'Novo' },
  { codigo: 'ativo', rotulo: 'Ativo' },
  { codigo: 'reaberto', rotulo: 'Reaberto' },
  { codigo: 'resolvido', rotulo: 'Resolvido' },
] as const;

export const ESTADOS_DO_ALERTA = [
  { codigo: 'aberto', rotulo: 'Abertos' },
  { codigo: 'reconhecido', rotulo: 'Reconhecidos' },
  { codigo: 'encerrado', rotulo: 'Encerrados' },
] as const;

/** O papel da instituição em palavras: transmissora (SERVER) ou receptora (CLIENT). */
export function nomeDoPapel(role: string | null | undefined): string {
  return role === 'CLIENT' ? 'Receptora (CLIENT)' : 'Transmissora (SERVER)';
}

/** A origem da regra que reprovou: o schema oficial ou as regras além do MQD. */
export function nomeDaOrigem(origem: string | null | undefined): string {
  switch (origem) {
    case 'schema':
      return 'Schema oficial';
    case 'header':
      return 'Cabeçalho';
    case 'business':
      return 'Regra de negócio';
    default:
      return origem ?? '—';
  }
}

/** A contraparte pelo nome do cadastro do Coletor; sem cadastro, o organisationId; sem contraparte, "Todas". */
export function contraparte(item: { contraparte?: string | null; contraparteNome?: string | null }): string {
  return item.contraparteNome ?? item.contraparte ?? 'Todas';
}

/** O mês corrente em AAAA-MM, em UTC, como o MQD usa sem o parâmetro. */
export function mesCorrente(agora: Date = new Date()): string {
  return agora.toISOString().slice(0, 7);
}

/** "dezembro/2026" para o topo da T10. */
export function nomeDoMes(mes: string): string {
  const nomes = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const [ano, numero] = mes.split('-');
  return `${nomes[Number(numero) - 1] ?? numero}/${ano}`;
}

/** A consulta ao BFF com os filtros preenchidos, na ordem dada. */
export function consulta(base: string, filtros: Record<string, string | null | undefined>): string {
  const partes = Object.entries(filtros).filter((par): par is [string, string] => Boolean(par[1]));
  return partes.length === 0 ? base : `${base}?${new URLSearchParams(partes).toString()}`;
}

/** O MQD aceita até 500 caracteres de motivo; o portal completa o que faltar (motivo.ts). */
export const MOTIVO_LONGO_DO_MQD = 'O motivo passa de 500 caracteres';

export function conferirMotivoDoMqd(motivo: string): string | null {
  return motivo.trim().length <= 500 ? null : MOTIVO_LONGO_DO_MQD;
}

/** O arquivo do retorno oficial: até 5 MB, como no MQD. */
export const ARQUIVO_MAXIMO = 5 * 1024 * 1024;

export function conferirArquivo(arquivo: { size: number } | null | undefined): string | null {
  if (!arquivo || arquivo.size === 0) {
    return 'Escolha o arquivo do retorno oficial.';
  }
  return arquivo.size > ARQUIVO_MAXIMO ? 'O arquivo passa de 5 MB.' : null;
}

/** O período do reprocessamento: dois dias (AAAA-MM-DD), o fim depois do início; vai em UTC, à meia-noite. */
export function periodoDoReprocessamento(de: string, ate: string): { de: string; ate: string } | null {
  const valido = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00.000Z`));
  if (!valido(de) || !valido(ate) || ate <= de) {
    return null;
  }
  return { de: `${de}T00:00:00.000Z`, ate: `${ate}T00:00:00.000Z` };
}

/** A situação do reprocessamento em palavras e cor. */
export function situacaoDoReprocessamento(estado: string | null | undefined): { texto: string; cor: Cor; terminou: boolean } {
  switch (estado) {
    case 'concluido':
      return { texto: 'Concluído', cor: 'verde', terminou: true };
    case 'falhou':
      return { texto: 'Falhou', cor: 'vermelho', terminou: true };
    case 'em_andamento':
      return { texto: 'Em andamento', cor: 'amarelo', terminou: false };
    default:
      return { texto: 'Na fila', cor: 'cinza', terminou: false };
  }
}
