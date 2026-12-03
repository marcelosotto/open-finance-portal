// Tipos das respostas do BFF, copiados de open-finance-backoffice/openapi/bff.yaml (specs 001 a 003 do BFF).

export type Cor = 'verde' | 'amarelo' | 'vermelho' | 'cinza';

export type CodigoDoPerfil = 'atendimento' | 'engenharia';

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

/** O resumo das coletas do produto pelo Coletor; nulo quando o Coletor não busca o produto. */
export interface ColetaDoProduto {
  ultimaColetaEm: string;
  dadosAte: string | null;
  deuCerto: boolean;
  falhasSeguidas: number;
  proximaTentativa: string | null;
}

export interface ProdutoDoResultado {
  produto: string;
  cor: Cor;
  motivo: Frase | null;
  /** A situação curta da tabela (catálogo de frases, "Situação curta"). */
  situacao?: string;
  coleta?: ColetaDoProduto | null;
  /** Os recursos coletados do produto, cada um com os fluxos dele; lista vazia se não houver (contrato T02). */
  recursos?: RecursoDoProduto[];
}

/** Um fluxo de coleta do recurso; só os fluxos de lista guardam o payload (temPayload). */
export interface FluxoDoRecurso {
  fluxoId: string;
  fluxo: string;
  nome: string;
  ultimaColetaEm: string | null;
  /** Nulo se o fluxo nunca coletou. */
  deuCerto: boolean | null;
  dadosAte: string | null;
  temPayload: boolean;
}

/** Um recurso do produto (o resourceId do Open Finance), com o tipo e o status do consentimento. */
export interface RecursoDoProduto {
  resourceId: string;
  tipo: string | null;
  status: string | null;
  fluxos: FluxoDoRecurso[];
}

/** O payload guardado da última coleta de um fluxo (GET /v1/atendimento/buscas/{buscaId}/registros). */
export interface RegistrosDoFluxo {
  fluxoId: string;
  resourceId: string;
  fluxo: string;
  nome: string;
  coletadoEm: string | null;
  total: number;
  mostrados: number;
  registros: { pagina: number; registro: unknown }[];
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
  /** O id do Diretório, para juntar com o resumo dos fluxos (contrato da Agenda da coleta). */
  organisationId?: string;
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
  /** Campos da Agenda da coleta (T34); a T31 não depende deles. */
  organisationId?: string;
  fluxo?: string;
  motivo?: string | null;
  periodicidade?: string | null;
  dataCoberta?: string | null;
  proximoVencimento?: string | null;
  atrasoMinutos?: number | null;
  /** Do zoom dos erros (spec 014). */
  ultimoCorrelationId?: string | null;
  ultimaFalhaEm?: string | null;
  faltamParaQuarentena?: number | null;
}

/** Um erro do zoom (GET /v1/coletor/erros): transmissora é o nome cadastrado, organisationId o id. */
export interface ItemDosErros {
  organisationId: string;
  transmissora: string;
  familia: string;
  fluxo: string;
  endpoint: string | null;
  desfecho: string;
  codigo: string | null;
  contaFalha: boolean;
  ocorrencias: number;
  coletasDoEndpoint: number;
  fluxosAfetados: number;
  ultimaEm: string | null;
  aindaAcontecendo: boolean;
  explicacao: string;
  regra: string;
}

export interface ErrosDaColeta {
  atualizadoEm: string;
  de: string;
  ate: string;
  horas: number;
  totais: { coletas: number; comFalha: number; semSucesso: number; taxaDeErro: number };
  itens: ItemDosErros[];
}

export interface EvolucaoDosErros {
  de: string;
  ate: string;
  horas: number;
  itens: { hora: string; coletas: number; comFalha: number; ocorrencias: number }[];
  inicioDoProblema: string | null;
  comecouAntesDaJanela: boolean;
  ultimaEm: string | null;
  aindaAcontecendo: boolean;
}

export interface ChamadaQueFalhou {
  metodo: string;
  url: string;
  endpoint: string | null;
  status: number | null;
  timeout: boolean;
  fapiInteractionId: string;
  fapiRecebido: string | null;
  correlationId: string;
  repeticoes: number;
  inicioEm: string;
  duracaoMs: number | null;
  errosOficiais: string[];
  corpo: string | null;
  corpoTruncado: boolean;
  motivoSemCorpo: string | null;
}

/** GET /v1/coletor/fluxos/falha: o fluxo e a última falha guardada nele (RN96 do Coletor). */
export interface UltimaFalhaDoFluxo {
  fluxoId: string;
  transmissora: string;
  organisationId: string;
  consentId: string;
  resourceId: string | null;
  familia: string;
  fluxo: string;
  estado: string;
  falhasSeguidas: number;
  faltamParaQuarentena: number | null;
  proximoVencimento: string | null;
  ultimaFalha: { em: string; desfecho: string; codigo: string | null; explicacao: string; regra: string; chamada: ChamadaQueFalhou | null } | null;
}

/** Contagem dos fluxos por estado, no resumo (GET /v1/coletor/fluxos/resumo). */
export interface ContagemDosFluxos {
  total: number;
  ativos: number;
  desligados: number;
  emQuarentena: number;
  bloqueados: number;
  vencidos: number;
}

export interface TransmissoraNoResumo extends ContagemDosFluxos {
  organisationId: string;
  nome: string;
  ativa?: boolean;
  vencidoMaisAntigoEm?: string | null;
  atrasoMinutos?: number | null;
  ultimaColetaEm?: string | null;
  familias?: (ContagemDosFluxos & { familia: string })[];
}

export interface ResumoDosFluxos {
  atualizadoEm?: string;
  totais: ContagemDosFluxos;
  itens: TransmissoraNoResumo[];
}

export interface NovaBusca {
  tipo: 'cpf' | 'cnpj' | 'consentimento' | 'protocolo';
  valor: string;
  periodoDias: 7 | 30 | 90;
}
