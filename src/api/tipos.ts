// Tipos das respostas do BFF, copiados de open-finance-backoffice/openapi/bff.yaml (specs 001 a 003 do BFF).

export type Cor = 'verde' | 'amarelo' | 'vermelho' | 'cinza';

export type CodigoDoPerfil = 'atendimento' | 'configuracao' | 'engenharia';

export interface Problema {
  type: string;
  title: string;
  status: number;
  correlationId?: string;
  detail?: string;
  errors?: { campo: string; mensagem: string }[];
}

export interface TelaDoMenu {
  codigo: string;
  nome: string;
  acoes: ('ver' | 'fazer' | 'alterar')[];
}

export interface Menu {
  codigo: string;
  nome: string;
  telas: TelaDoMenu[];
}

export interface Eu {
  usuario: { id: string; nome: string };
  perfis: CodigoDoPerfil[];
  modoLocal: boolean;
  menus: Menu[];
}

export interface FraseDaSituacao {
  codigo: string;
  texto: string;
}

export interface SituacaoDaPlataforma {
  atualizadoEm: string;
  cor: Cor;
  informacaoFaltando: boolean;
  frase: FraseDaSituacao;
  blocos: { codigo: string; nome: string; cor: Cor; frase: FraseDaSituacao; desde: string | null }[];
  bancos: { banco: string; cor: Cor; frase: FraseDaSituacao }[];
  oQueDizer: FraseDaSituacao;
  resumoParaCopiar: string;
  versaoDoCatalogo: string;
}

export interface Frase {
  codigo: string;
  texto: string;
  quando: string;
  cor?: Cor;
  banco: string;
  produto: string;
}

export interface ProdutoDoResultado {
  produto: string;
  cor: Cor;
  motivo: Frase | null;
}

export interface ResultadoDoCliente {
  buscaId: string;
  criterioMascarado: string;
  periodo: { de: string; ate: string };
  corGeral: Cor;
  informacaoFaltando: boolean;
  secoes: { direcao: 'trouxe' | 'levou'; bancos: { banco: string; cor: Cor; produtos: ProdutoDoResultado[] }[] }[];
  linhaDoTempo: Frase[];
  temMais: boolean;
  oQueDizer: { codigo: string; texto: string };
  versaoDoCatalogo: string;
  avisos: { modulo: string; texto: string }[];
}

export interface TransmissoraNaSaude {
  nome: string;
  cor?: Cor;
  vencidos?: number;
  atrasoMinutos?: number;
  coletasUltimaHora?: number;
  respostas429?: number;
  respostas423?: number;
  respostas529?: number;
  taxaDeErro?: number;
  emQuarentena?: number;
  bloqueados?: number;
}

export interface SaudeDoColetor {
  semaforo: Cor;
  motivo?: string;
  atualizadoEm?: string;
  transmissoras: TransmissoraNaSaude[];
  captura?: { chamadasPorResultado?: Record<string, number> };
  envio?: {
    aceitesPorDestino?: Record<string, number>;
    recusasPorDestino?: Record<string, number>;
    descartesPorMotivo?: Record<string, number>;
    bufferTamanho?: number;
    bufferIdadeMaisAntigoSegundos?: number;
  };
  baseDeTransacoes?: { gravadosUltimaHora?: number; falhasUltimaHora?: number };
  instancias?: { ativas?: number; paradas?: number };
  alertasAbertos?: { nivel: string; tipo: string; abertoEm: string; banco: string | null; detalhe: string }[];
  releitura?: ReleituraDaLista | null;
}

/** A última releitura da lista de consentimentos (RN81a do Coletor); o motivo da falha só vem para a Engenharia. */
export interface ReleituraDaLista {
  ultima: {
    tipo: 'mudancas' | 'inteira';
    inicio: string;
    fim: string | null;
    resultado: 'ok' | 'falha';
    lidos: number;
    gravados: number;
    falha?: string | null;
  } | null;
  ultimaComSucessoEm: string | null;
}

export interface Fluxo {
  fluxoId: string;
  transmissora: string;
  consentId: string;
  resourceId: string;
  familia: string;
  estado: string;
  falhasSeguidas: number;
  ultimoDesfecho: string;
  ultimoCodigoDeErro: string | null;
  ultimaColetaEm: string | null;
}

export interface NovaBusca {
  tipo: 'cpf' | 'cnpj' | 'consentimento' | 'protocolo';
  valor: string;
  periodoDias: 7 | 30 | 90;
}
