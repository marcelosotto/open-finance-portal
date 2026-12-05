import type { Cor } from '../api/tipos';

/** Uma ocorrência do Validador PCM pelo BFF (P-06; spec 015 do back-office). */
export interface OcorrenciaPcm {
  ocorrenciaId: string;
  validacao: string;
  severidade: string;
  nivel?: string;
  estado: string;
  organizacao: string;
  organizacaoNome?: string | null;
  endpoint: string;
  httpMethod: string;
  apiVersion?: string;
  descricao?: string;
  dia: string;
  primeiroDia?: string;
  dias?: { dia: string; contagem: number }[];
  contagem: number;
  evidencias: string[];
  alertas?: { quando: string; nivel: string; destinos: string[] }[];
  abertaEm?: string;
  atualizadaEm?: string;
  historico?: { quando: string; usuario: string; motivo: string; antes?: string | null; depois: string }[];
}

export const ESTADOS: { codigo: string; rotulo: string }[] = [
  { codigo: 'ABERTA', rotulo: 'Aberta' },
  { codigo: 'EM_TRATAMENTO', rotulo: 'Em tratamento' },
  { codigo: 'RESOLVIDA', rotulo: 'Resolvida' },
  { codigo: 'ACEITA', rotulo: 'Risco aceito' },
  { codigo: 'FALSO_POSITIVO', rotulo: 'Falso positivo' },
  { codigo: 'RESOLVIDA_POR_DADO_ATRASADO', rotulo: 'Resolvida pelo dado atrasado' },
  { codigo: 'SUPERADA_POR_NOVA_VERSAO', rotulo: 'Superada por nova versão' },
];

export const SEVERIDADES: { codigo: string; rotulo: string }[] = [
  { codigo: 'critica', rotulo: 'Crítica' },
  { codigo: 'alta', rotulo: 'Alta' },
  { codigo: 'media', rotulo: 'Média' },
  { codigo: 'baixa', rotulo: 'Baixa' },
];

/** O que cada validação aponta, em palavras (catálogo de validações do PCM). */
const VALIDACOES: Record<string, string> = {
  'VAL-65': 'Dia não conforme no tempo de resposta',
  'VAL-66': 'Mês em risco no tempo de resposta',
  'VAL-67': 'Disponibilidade do dia abaixo de 95%',
  'VAL-68': 'Disponibilidade de 90 dias abaixo de 99,5%',
  'VAL-69': 'Limites recebidos acima da meta interna',
};

export function nomeDaValidacao(validacao: string): string {
  return VALIDACOES[validacao] ? `${validacao} · ${VALIDACOES[validacao]}` : validacao;
}

export function nomeDoEstado(estado: string): string {
  return ESTADOS.find((e) => e.codigo === estado)?.rotulo ?? estado;
}

export function nomeDaSeveridade(severidade: string): string {
  return SEVERIDADES.find((s) => s.codigo === severidade)?.rotulo ?? severidade;
}

/** A cor do nível do alerta (RN73 do PCM): vermelho, amarelo ou informativo (cinza). */
export function corDoNivel(nivel: string | undefined): Cor {
  return nivel === 'vermelho' ? 'vermelho' : nivel === 'amarelo' ? 'amarelo' : 'cinza';
}

/** As transições que uma pessoa pode pedir em cada estado (RN72 do PCM); os encerrados não têm. */
export function transicoesDe(estado: string): { codigo: string; rotulo: string }[] {
  const por: Record<string, string[]> = {
    ABERTA: ['EM_TRATAMENTO', 'RESOLVIDA', 'ACEITA', 'FALSO_POSITIVO'],
    EM_TRATAMENTO: ['RESOLVIDA', 'ACEITA', 'FALSO_POSITIVO', 'ABERTA'],
  };
  return (por[estado] ?? []).map((codigo) => ({ codigo, rotulo: codigo === 'ABERTA' ? 'Devolver para aberta' : codigo === 'EM_TRATAMENTO' ? 'Assumir' : nomeDoEstado(codigo) }));
}

/** "Banco Alfa · GET /x (v2)"; a validação da transmissora inteira não tem endpoint. */
export function ondeAconteceu(o: Pick<OcorrenciaPcm, 'organizacao' | 'organizacaoNome' | 'endpoint' | 'httpMethod' | 'apiVersion'>): string {
  const banco = o.organizacaoNome ?? o.organizacao;
  if (!o.endpoint && !o.httpMethod) {
    return `${banco} · todos os endpoints`;
  }
  return `${banco} · ${o.httpMethod} ${o.endpoint || 'endpoint desconhecido'}${o.apiVersion ? ` (${o.apiVersion})` : ''}`;
}

/** Os destinos do alerta em palavras. */
export function nomeDosDestinos(destinos: readonly string[]): string {
  const nomes: Record<string, string> = { painel: 'painel', chat: 'chat do time', incidentes: 'ferramenta de incidentes', conformidade: 'conformidade' };
  const partes = destinos.map((d) => nomes[d] ?? d);
  return partes.length <= 1 ? (partes[0] ?? '—') : `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}`;
}
