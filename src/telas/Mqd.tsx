import { useEffect, useState } from 'react';
import { pedir } from '../api/bff';
import type { Problema } from '../api/tipos';
import { Carregando, PainelLateral, ProblemaNaTela, Semaforo, Topo, useBff } from '../componentes/Basicos';
import { diaEHora, milhar } from '../logica/datas';
import {
  ESTADOS_DO_ALERTA,
  ESTADOS_DO_ERRO,
  FAMILIAS_DO_MQD,
  classificacao,
  conferirArquivo,
  conferirMotivoDoMqd,
  consulta,
  contraparte,
  corDoMqd,
  corDoNivel,
  indice,
  indicePercentual,
  mesCorrente,
  nomeDaFamilia,
  nomeDaOrigem,
  nomeDoGatilho,
  nomeDoMes,
  nomeDoPapel,
  periodoDoReprocessamento,
  situacaoDoReprocessamento,
} from '../logica/mqd';
import { MOTIVO_PADRAO, motivoParaEnviar } from '../logica/motivo';
import type { PerfilDeTeste } from '../logica/perfis';
import { Recusa } from './Simulador';
import { ComoLer, ZoomDaInstituicao, ZoomDaPropria } from './ZoomDaInstituicao';
import { nivelDoZoom, parametrosDoZoom, type NivelDoZoom } from '../logica/zoom';
import { periodoGuardado, useSeletorDePeriodo } from '../componentes/SeletorDePeriodo';
import { fraseDoPeriodo, lerPeriodo, parametrosDoPeriodo, resolucao, resolucoesPossiveis, rotuloDoPonto, type Granularidade, type Periodo } from '../logica/periodo';

interface FamiliaDaPrevia {
  family: string;
  ic?: number | null;
  ir?: number | null;
  fc?: number | null;
  fcNaoInformado?: boolean;
  iqf?: number | null;
  ia?: number | null;
  classificacao?: string | null;
}

interface PreviaIqd {
  mes: string;
  iqd?: number | null;
  classificacao?: string | null;
  riscoDeDesconformidade?: boolean;
  avisos?: string[];
  familias: FamiliaDaPrevia[];
}

interface SaudeDoMqd {
  cobertura?: number | null;
  atrasoDeIngestaoSegundos?: number | null;
  clienteOficial?: { metricasDisponiveis?: boolean; diasComRelatorio?: number | null; fcNaoInformado?: boolean; riscoDeDesconformidade?: boolean };
}

interface LinhaDeConformidade {
  periodo: string;
  role: string;
  contraparte?: string | null;
  contraparteNome?: string | null;
  family?: string | null;
  endpoint?: string | null;
  recebidas?: number;
  validadas?: number;
  invalidasSchema?: number;
  naoValidadas?: number;
  ic?: number | null;
  cobertura?: number | null;
  conformidadeAmpliada?: number | null;
  semaforo?: string;
  amostraInsuficiente?: boolean;
}

interface ErroMqd {
  chave: string;
  role: string;
  contraparte?: string;
  contraparteNome?: string | null;
  endpoint: string;
  origemRegra?: string;
  campo: string;
  tipoOficial: string;
  estado: string;
  primeiraVez?: string;
  ultimaVez?: string;
  primeiraEvidencia?: string;
  esperado?: string;
  valorMascarado?: string;
  caminhoExemplo?: string;
  respostas?: number;
  ocorrencias?: number;
  instituicoesAfetadas?: string[];
  interacoesPorHora?: { hora: string; fapiInteractionIds: string[] }[];
}

interface AlertaMqd {
  alertaId: string;
  gatilho: string;
  nivel: string;
  estado: string;
  role?: string;
  contraparte?: string | null;
  contraparteNome?: string | null;
  endpoint?: string | null;
  abertoEm?: string;
  atualizadoEm?: string;
  versao: string;
}

interface RetornoOficial {
  id: string;
  tipo: string;
  periodo?: string;
  sha256?: string;
  nomeDoArquivo?: string;
  tamanho?: number;
  linhas?: number;
  registradoPor?: string;
  em?: string;
}

interface Reprocessamento {
  id: string;
  estado: string;
  de?: string;
  ate?: string;
  reguaId?: string;
  lidas?: number;
  gravadas?: number;
  erro?: string | null;
}

type Lista<T> = { itens: T[]; proximoCursor?: string | null };

/** O campo do motivo das ações do MQD: opcional, até 500 caracteres. */
function MotivoDaAcao({ motivo, mudar }: { motivo: string; mudar: (m: string) => void }) {
  const erro = conferirMotivoDoMqd(motivo);
  return (
    <>
      <label className="campo">
        Motivo
        <textarea value={motivo} onChange={(e) => mudar(e.target.value)} rows={2} maxLength={500} />
      </label>
      <span className="explicacao">Opcional. Sem motivo, o portal registra "{MOTIVO_PADRAO}"</span>
      {erro && <span className="erro-do-campo">{erro}</span>}
    </>
  );
}

/**
 * T10 — Prévia do IQD: como o IQD da instituição deve fechar no mês, com a saúde do Validador MQD. "Investigar" numa
 * família abre o zoom da própria instituição (spec 013), no papel SERVER, com a família e o período no endereço.
 */
export function PreviaDoIqd({ perfil, parametros = {}, abrir }: { perfil: PerfilDeTeste; parametros?: Record<string, string>; abrir?: (parametros: Record<string, string>) => void }) {
  const [atuais, mudarParametros] = useParametros(parametros, abrir);
  const nivel = nivelDoZoom(atuais, periodoGuardado());
  const ir = (novo: NivelDoZoom) => mudarParametros(novo.familia ? parametrosDoZoom(novo) : {});
  if (nivel.familia) {
    return <ZoomDaPropriaComPeriodo perfil={perfil} nivel={nivel} ir={ir} />;
  }
  return <PreviaDoMes perfil={perfil} investigar={(mes, familia) => ir({ periodo: lerPeriodo({ mes })!, familia })} />;
}

function ZoomDaPropriaComPeriodo({ perfil, nivel, ir }: { perfil: PerfilDeTeste; nivel: NivelDoZoom; ir: (n: NivelDoZoom) => void }) {
  const { de, ate, manter, seletor } = useSeletorDePeriodo(nivel.periodo, (periodo: Periodo) => ir({ ...nivel, periodo }));
  return <ZoomDaPropria perfil={perfil} nivel={nivel} ir={ir} janela={{ de, ate }} manter={manter} seletor={seletor} />;
}

function PreviaDoMes({ perfil, investigar }: { perfil: PerfilDeTeste; investigar: (mes: string, familia: string) => void }) {
  const [mes, setMes] = useState(mesCorrente());
  const previa = useBff<PreviaIqd>(perfil, consulta('/v1/mqd/previa-iqd', { mes }));
  const saude = useBff<SaudeDoMqd>(perfil, '/v1/mqd/saude');

  return (
    <section>
      <Topo
        titulo="MQD › Prévia do IQD"
        explicacao="Como o IQD da instituição deve fechar no mês, antes do resultado oficial. Valores do mês em andamento são provisórios."
        extra={
          <label className="campo">
            Mês
            <input type="month" value={mes} onChange={(e) => e.target.value && setMes(e.target.value)} />
          </label>
        }
      />
      {previa.estado.tipo === 'carregando' && <Carregando />}
      {previa.estado.tipo === 'erro' && <ProblemaNaTela problema={previa.estado.problema} tentar={() => void previa.recarregar()} />}
      {previa.estado.tipo === 'pronto' && <Previa previa={previa.estado.dados} mes={mes} investigar={(familia) => investigar(mes, familia)} />}
      <h2>Saúde do Validador MQD</h2>
      {saude.estado.tipo === 'carregando' && <Carregando />}
      {saude.estado.tipo === 'erro' && <ProblemaNaTela problema={saude.estado.problema} tentar={() => void saude.recarregar()} />}
      {saude.estado.tipo === 'pronto' && (
        <dl className="ficha" aria-label="Saúde do Validador MQD">
          <dt>Cobertura</dt>
          <dd>{indicePercentual(saude.estado.dados.cobertura)}</dd>
          <dt>Atraso da ingestão</dt>
          <dd>{saude.estado.dados.atrasoDeIngestaoSegundos == null ? '—' : `${saude.estado.dados.atrasoDeIngestaoSegundos} s`}</dd>
          <dt>Cliente oficial</dt>
          <dd>{saude.estado.dados.clienteOficial?.metricasDisponiveis ? 'Métricas recebidas' : 'Sem as métricas do cliente oficial (FC não informado)'}</dd>
        </dl>
      )}
    </section>
  );
}

function Previa({ previa, mes, investigar }: { previa: PreviaIqd; mes: string; investigar: (familia: string) => void }) {
  const c = classificacao(previa.classificacao);
  return (
    <>
      <div className="geral">
        <strong>{nomeDoMes(mes)} · provisório</strong>
        <p>
          IQD {indice(previa.iqd)} <Semaforo cor={c.cor} palavra={c.texto} />
        </p>
        {previa.riscoDeDesconformidade && <p className="aviso alerta">Risco de não conformidade no mês.</p>}
        {(previa.avisos ?? []).map((a) => (
          <p key={a} className="explicacao">
            {a}
          </p>
        ))}
      </div>
      {previa.familias.length === 0 ? (
        <p className="vazio">Ainda não há respostas validadas neste mês.</p>
      ) : (
        <table className="tabela" aria-label="Famílias">
          <thead>
            <tr>
              <th>Família</th>
              <th>IC</th>
              <th>IR</th>
              <th>FC</th>
              <th>IQF</th>
              <th>IA</th>
              <th>Classificação</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody>
            {previa.familias.map((f) => {
              const cf = classificacao(f.classificacao);
              return (
                <tr key={f.family}>
                  <td>{nomeDaFamilia(f.family)}</td>
                  <td>{indicePercentual(f.ic)}</td>
                  <td>{indice(f.ir)}</td>
                  <td>{f.fcNaoInformado ? 'não informado' : indice(f.fc)}</td>
                  <td>{indice(f.iqf)}</td>
                  <td>{indicePercentual(f.ia)}</td>
                  <td>
                    <Semaforo cor={cf.cor} palavra={cf.texto} />
                  </td>
                  <td>
                    <button type="button" aria-label={`Investigar ${nomeDaFamilia(f.family)}`} onClick={() => investigar(f.family)}>
                      Investigar
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}

/** A tabela da conformidade (T11) e das outras instituições (T12). */
function TabelaDeConformidade({ itens, rotulo, primeira, investigar, granularidade = 'hora' }: { itens: LinhaDeConformidade[]; rotulo: string; primeira: 'periodo' | 'instituicao'; investigar?: (l: LinhaDeConformidade) => void; granularidade?: Granularidade }) {
  return (
    <table className="tabela" aria-label={rotulo}>
      <thead>
        <tr>
          <th>{primeira === 'periodo' ? (granularidade === 'dia' ? 'Dia (UTC)' : granularidade === 'hora' ? 'Hora' : 'Minuto') : 'Transmissora'}</th>
          <th>Validadas</th>
          <th>IC</th>
          <th>Cobertura</th>
          <th>Conformidade ampliada</th>
          <th>Situação</th>
          {investigar && <th>Ações</th>}
        </tr>
      </thead>
      <tbody>
        {itens.map((l) => (
          <tr key={`${l.periodo}|${l.contraparte ?? ''}|${l.family ?? ''}|${l.endpoint ?? ''}`}>
            <td>{primeira === 'periodo' ? rotuloDoPonto(l.periodo, granularidade) : contraparte(l)}</td>
            <td>
              {milhar(l.validadas ?? 0)} de {milhar(l.recebidas ?? 0)}
            </td>
            <td>{indicePercentual(l.ic)}</td>
            <td>{indicePercentual(l.cobertura)}</td>
            <td>{indicePercentual(l.conformidadeAmpliada)}</td>
            <td>
              <Semaforo cor={corDoMqd(l.semaforo)} />
              {l.amostraInsuficiente && <span className="explicacao"> · amostra insuficiente</span>}
            </td>
            {investigar && (
              <td>
                <button type="button" aria-label={`Investigar ${contraparte(l)}`} onClick={() => investigar(l)}>
                  Investigar
                </button>
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Os parâmetros da tela no endereço (com `abrir`) ou só na tela (nos testes de componente, sem `abrir`). */
function useParametros(parametros: Record<string, string>, abrir?: (parametros: Record<string, string>) => void): [Record<string, string>, (novos: Record<string, string>) => void] {
  const [local, setLocal] = useState<Record<string, string>>(parametros);
  return abrir ? [parametros, abrir] : [local, setLocal];
}

/** A resolução da série: a escolhida, se cabe na janela, ou a automática. */
function useResolucao(de: string, ate: string): [Granularidade, Granularidade[], (g: Granularidade | null) => void, Granularidade | null] {
  const [escolhida, setEscolhida] = useState<Granularidade | null>(null);
  const possiveis = resolucoesPossiveis(de, ate);
  return [escolhida && possiveis.includes(escolhida) ? escolhida : resolucao(de, ate), possiveis, setEscolhida, escolhida];
}

const NOMES_DA_RESOLUCAO: Record<Granularidade, string> = { minuto: 'Minuto', hora: 'Hora', dia: 'Dia' };

/** O resumo da T11: uma linha por endpoint no período inteiro, do pior IC para o melhor. */
function ResumoPorEndpoint({ itens, investigar }: { itens: LinhaDeConformidade[]; investigar: (endpoint: string) => void }) {
  const ordenados = [...itens].sort((x, y) => (x.ic ?? 2) - (y.ic ?? 2));
  return (
    <table className="tabela" aria-label="Por endpoint">
      <thead>
        <tr>
          <th>Endpoint</th>
          <th>Validadas</th>
          <th>IC</th>
          <th>Cobertura</th>
          <th>Conformidade ampliada</th>
          <th>Situação</th>
          <th>Ações</th>
        </tr>
      </thead>
      <tbody>
        {ordenados.map((l) => (
          <tr key={l.endpoint ?? ''}>
            <td>{l.endpoint ?? '—'}</td>
            <td>
              {milhar(l.validadas ?? 0)} de {milhar(l.recebidas ?? 0)}
            </td>
            <td>{indicePercentual(l.ic)}</td>
            <td>{indicePercentual(l.cobertura)}</td>
            <td>{indicePercentual(l.conformidadeAmpliada)}</td>
            <td>
              <Semaforo cor={corDoMqd(l.semaforo)} />
              {l.amostraInsuficiente && <span className="explicacao"> · amostra insuficiente</span>}
            </td>
            <td>
              {l.endpoint && (
                <button type="button" aria-label={`Investigar ${l.endpoint}`} onClick={() => investigar(l.endpoint!)}>
                  Investigar
                </button>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * T11 — Conformidade por endpoint: o resumo de cada endpoint no período e, abaixo, IC, cobertura e semáforo ao longo do
 * período, por minuto, hora ou dia. "Investigar" num endpoint mostra a série só dele (spec 014 do portal); o papel, a
 * família, o endpoint e o período ficam no endereço para mandar o link a alguém.
 */
export function ConformidadeDoMqd({ perfil, parametros = {}, abrir }: { perfil: PerfilDeTeste; parametros?: Record<string, string>; abrir?: (parametros: Record<string, string>) => void }) {
  const [atuais, mudarParametros] = useParametros(parametros, abrir);
  const periodo = lerPeriodo(atuais) ?? periodoGuardado();
  const filtros = { role: atuais.role === 'CLIENT' ? 'CLIENT' : 'SERVER', familia: atuais.familia ?? '' };
  const endpoint = atuais.endpoint || null;
  const ir = (novos: { periodo?: Periodo; role?: string; familia?: string; endpoint?: string | null }) => {
    const proximo = { ...filtros, endpoint, ...novos };
    mudarParametros(
      Object.fromEntries(
        Object.entries({ ...parametrosDoPeriodo(novos.periodo ?? periodo), role: proximo.role === 'SERVER' ? '' : proximo.role, familia: proximo.familia, endpoint: proximo.endpoint ?? '' }).filter(([, v]) => v),
      ),
    );
  };
  const setFiltros = (novos: { role: string; familia: string }) => ir({ ...novos, endpoint: null });
  const { de, ate, manter, seletor } = useSeletorDePeriodo(periodo, (p) => ir({ periodo: p }));
  const [granularidade, possiveis, setGranularidade, escolhida] = useResolucao(de, ate);
  const resumo = useBff<Lista<LinhaDeConformidade>>(perfil, endpoint ? null : consulta('/v1/mqd/conformidade', { ...filtros, de, ate, agrupar: 'endpoint' }), undefined, manter);
  const { estado, recarregar } = useBff<Lista<LinhaDeConformidade>>(perfil, consulta('/v1/mqd/conformidade', { ...filtros, endpoint, de, ate, granularidade }), undefined, manter);
  return (
    <section>
      {endpoint && (
        <nav aria-label="Trilha" className="trilha">
          <button type="button" className="link" onClick={() => ir({ endpoint: null })}>
            Todos os endpoints
          </button>
          {' › '}
          <strong aria-current="page">{endpoint}</strong>
        </nav>
      )}
      <Topo
        titulo="MQD › Conformidade por endpoint"
        explicacao={
          endpoint
            ? `${endpoint}: quantas respostas o Validador MQD validou e quantas passaram no schema oficial (IC), ao longo do período escolhido.`
            : 'Quantas respostas o Validador MQD validou e quantas passaram no schema oficial (IC): cada endpoint no período inteiro e, abaixo, ao longo do período escolhido.'
        }
      />
      {seletor}
      <div className="filtros">
        <label className="campo">
          Papel
          <select value={filtros.role} onChange={(e) => setFiltros({ ...filtros, role: e.target.value })}>
            <option value="SERVER">{nomeDoPapel('SERVER')}</option>
            <option value="CLIENT">{nomeDoPapel('CLIENT')}</option>
          </select>
        </label>
        <label className="campo">
          Família
          <select value={filtros.familia} onChange={(e) => setFiltros({ ...filtros, familia: e.target.value })}>
            <option value="">Todas</option>
            {FAMILIAS_DO_MQD.map((f) => (
              <option key={f.codigo} value={f.codigo}>
                {f.rotulo}
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          Por
          <select value={escolhida ?? ''} onChange={(e) => setGranularidade((e.target.value || null) as Granularidade | null)}>
            <option value="">Automático ({NOMES_DA_RESOLUCAO[resolucao(de, ate)].toLowerCase()})</option>
            {possiveis.map((g) => (
              <option key={g} value={g}>
                {NOMES_DA_RESOLUCAO[g]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!endpoint && (
        <>
          <h2>Por endpoint</h2>
          <p className="explicacao">Cada endpoint no período inteiro, do pior IC para o melhor. Investigue um endpoint para ver a nota dele ao longo do período.</p>
          {resumo.estado.tipo === 'carregando' && <Carregando />}
          {resumo.estado.tipo === 'erro' && <ProblemaNaTela problema={resumo.estado.problema} tentar={() => void resumo.recarregar()} />}
          {resumo.estado.tipo === 'pronto' && resumo.estado.dados.itens.length === 0 && <p className="vazio">Nenhum endpoint com respostas validadas {fraseDoPeriodo(periodo)} com esses filtros.</p>}
          {resumo.estado.tipo === 'pronto' && resumo.estado.dados.itens.length > 0 && <ResumoPorEndpoint itens={resumo.estado.dados.itens} investigar={(e) => ir({ endpoint: e })} />}
          <h2>Ao longo do período</h2>
        </>
      )}
      {estado.tipo === 'carregando' && <Carregando />}
      {estado.tipo === 'erro' && <ProblemaNaTela problema={estado.problema} tentar={() => void recarregar()} />}
      {estado.tipo === 'pronto' && estado.dados.itens.length === 0 && <p className="vazio">Nenhuma resposta validada {fraseDoPeriodo(periodo)} com esses filtros.</p>}
      {estado.tipo === 'pronto' && estado.dados.itens.length > 0 && <TabelaDeConformidade itens={estado.dados.itens} rotulo="Conformidade" primeira="periodo" granularidade={granularidade} />}
    </section>
  );
}

/**
 * T12 — Outras instituições: a qualidade de cada transmissora no papel CLIENT, no período do seletor. "Investigar" abre o
 * zoom do banco (spec 011), com o período e o banco no endereço para mandar o link a alguém.
 */
export function OutrasInstituicoes({ perfil, parametros = {}, abrir }: { perfil: PerfilDeTeste; parametros?: Record<string, string>; abrir?: (parametros: Record<string, string>) => void }) {
  const [atuais, mudarParametros] = useParametros(parametros, abrir);
  const nivel = nivelDoZoom(atuais, periodoGuardado());
  const ir = (novo: NivelDoZoom) => mudarParametros(parametrosDoZoom(novo));
  const { de, ate, manter, seletor } = useSeletorDePeriodo(nivel.periodo, (periodo: Periodo) => ir({ ...nivel, periodo }));
  const { estado, recarregar } = useBff<Lista<LinhaDeConformidade>>(perfil, nivel.banco ? null : consulta('/v1/mqd/instituicoes', { de, ate }), undefined, manter);
  if (nivel.banco) {
    return <ZoomDaInstituicao perfil={perfil} nivel={nivel} ir={ir} janela={{ de, ate }} manter={manter} seletor={seletor} />;
  }
  return (
    <section>
      <Topo
        titulo="MQD › Outras instituições"
        explicacao="A qualidade dos dados que cada transmissora entrega à instituição (papel CLIENT). Uso interno, com a evidência pronta para levar ao banco."
      />
      {seletor}
      {estado.tipo === 'carregando' && <Carregando />}
      {estado.tipo === 'erro' && <ProblemaNaTela problema={estado.problema} tentar={() => void recarregar()} />}
      {estado.tipo === 'pronto' && estado.dados.itens.length === 0 && <p className="vazio">Nenhuma transmissora com respostas validadas {fraseDoPeriodo(nivel.periodo)}.</p>}
      <ComoLer />
      {estado.tipo === 'pronto' && estado.dados.itens.length > 0 && (
        <TabelaDeConformidade
          itens={[...estado.dados.itens].sort((x, y) => (x.ic ?? 2) - (y.ic ?? 2))}
          rotulo="Instituições"
          primeira="instituicao"
          investigar={(l) => l.contraparte && ir({ periodo: nivel.periodo, banco: l.contraparte })}
        />
      )}
    </section>
  );
}

/** T13 — Erros: cada regra quebrada por papel, instituição, endpoint, campo e tipo, com a evidência. */
export function ErrosDoMqd({ perfil, parametros = {}, abrir }: { perfil: PerfilDeTeste; parametros?: Record<string, string>; abrir?: (parametros: Record<string, string>) => void }) {
  const [atuais, ir] = useParametros(parametros, abrir);
  const periodo = lerPeriodo(atuais) ?? periodoGuardado();
  const { de, ate, manter, seletor } = useSeletorDePeriodo(periodo, (p) => ir(parametrosDoPeriodo(p)));
  const [filtros, setFiltros] = useState({ estado: '', role: '' });
  const caminho = consulta('/v1/mqd/erros', { ...filtros, de, ate });
  const { estado, recarregar } = useBff<Lista<ErroMqd>>(perfil, caminho, undefined, manter);
  const [mais, setMais] = useState<{ caminho: string; itens: ErroMqd[]; cursor: string | null } | null>(null);
  const [aberto, setAberto] = useState<string | null>(null);
  const extras = mais?.caminho === caminho ? mais : null;
  const itens = estado.tipo === 'pronto' ? [...estado.dados.itens, ...(extras?.itens ?? [])] : [];
  const proximo = extras ? extras.cursor : estado.tipo === 'pronto' ? (estado.dados.proximoCursor ?? null) : null;

  const carregarMais = async () => {
    const resposta = await pedir<Lista<ErroMqd>>(perfil, consulta('/v1/mqd/erros', { ...filtros, de, ate, cursor: proximo }));
    if (resposta.ok) {
      setMais({ caminho, itens: [...(extras?.itens ?? []), ...resposta.dados.itens], cursor: resposta.dados.proximoCursor ?? null });
    }
  };

  return (
    <section>
      <Topo titulo="MQD › Erros" explicacao="Os erros de qualidade que o Validador MQD achou no período, com o estado, a primeira e a última vez. Abra um erro para ver a evidência." />
      {seletor}
      <div className="filtros">
        <label className="campo">
          Estado
          <select value={filtros.estado} onChange={(e) => setFiltros({ ...filtros, estado: e.target.value })}>
            <option value="">Todos</option>
            {ESTADOS_DO_ERRO.map((e) => (
              <option key={e.codigo} value={e.codigo}>
                {e.rotulo}
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          Papel
          <select value={filtros.role} onChange={(e) => setFiltros({ ...filtros, role: e.target.value })}>
            <option value="">Todos</option>
            <option value="SERVER">{nomeDoPapel('SERVER')}</option>
            <option value="CLIENT">{nomeDoPapel('CLIENT')}</option>
          </select>
        </label>
      </div>
      {estado.tipo === 'carregando' && <Carregando />}
      {estado.tipo === 'erro' && <ProblemaNaTela problema={estado.problema} tentar={() => void recarregar()} />}
      {estado.tipo === 'pronto' && itens.length === 0 && <p className="vazio">Nenhum erro {fraseDoPeriodo(periodo)} com esses filtros.</p>}
      {estado.tipo === 'pronto' && itens.length > 0 && (
        <>
          <table className="tabela" aria-label="Erros">
            <thead>
              <tr>
                <th>Estado</th>
                <th>Instituição</th>
                <th>Endpoint</th>
                <th>Campo</th>
                <th>Tipo</th>
                <th>Ocorrências</th>
                <th>Última vez</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {itens.map((e) => (
                <tr key={e.chave}>
                  <td>{ESTADOS_DO_ERRO.find((x) => x.codigo === e.estado)?.rotulo ?? e.estado}</td>
                  <td>{contraparte(e)}</td>
                  <td>{e.endpoint}</td>
                  <td>{e.campo}</td>
                  <td>{e.tipoOficial}</td>
                  <td>{milhar(e.ocorrencias ?? 0)}</td>
                  <td>{e.ultimaVez ? diaEHora(e.ultimaVez) : '—'}</td>
                  <td>
                    <button type="button" aria-label={`Ver o erro em ${e.campo}`} onClick={() => setAberto(e.chave)}>
                      Ver
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {proximo && (
            <div className="acoes">
              <button type="button" onClick={() => void carregarMais()}>
                Mais erros
              </button>
            </div>
          )}
        </>
      )}
      {aberto && <DetalheDoErro perfil={perfil} chave={aberto} janela={{ de, ate }} fechar={() => setAberto(null)} />}
    </section>
  );
}

function DetalheDoErro({ perfil, chave, janela, fechar }: { perfil: PerfilDeTeste; chave: string; janela: { de: string; ate: string }; fechar: () => void }) {
  const { estado } = useBff<ErroMqd>(perfil, consulta(`/v1/mqd/erros/${encodeURIComponent(chave)}`, janela));
  return (
    <PainelLateral titulo="Detalhe do erro" role="dialog" fechar={fechar}>
      <h2>Detalhe do erro</h2>
      {estado.tipo === 'carregando' && <Carregando />}
      {estado.tipo === 'erro' && <ProblemaNaTela problema={estado.problema} />}
      {estado.tipo === 'pronto' && (
        <>
          <dl className="ficha">
            <dt>Origem</dt>
            <dd>{nomeDaOrigem(estado.dados.origemRegra)}</dd>
            <dt>Papel</dt>
            <dd>{nomeDoPapel(estado.dados.role)}</dd>
            <dt>Instituição</dt>
            <dd>{contraparte(estado.dados)}</dd>
            <dt>Endpoint</dt>
            <dd>{estado.dados.endpoint}</dd>
            <dt>Campo</dt>
            <dd>{estado.dados.campo}</dd>
            <dt>Tipo</dt>
            <dd>{estado.dados.tipoOficial}</dd>
            <dt>O que a régua pede</dt>
            <dd>{estado.dados.esperado || '—'}</dd>
            <dt>Valor recebido (mascarado)</dt>
            <dd>{estado.dados.valorMascarado || '—'}</dd>
            <dt>Caminho de exemplo</dt>
            <dd>{estado.dados.caminhoExemplo || '—'}</dd>
            <dt>Primeira evidência</dt>
            <dd>{estado.dados.primeiraEvidencia || '—'}</dd>
            <dt>Respostas com o erro</dt>
            <dd>{milhar(estado.dados.respostas ?? 0)}</dd>
          </dl>
          <h3>Interações por hora</h3>
          {(estado.dados.interacoesPorHora ?? []).length === 0 ? (
            <p className="vazio">Sem interações guardadas.</p>
          ) : (
            <ul className="linha-do-tempo" aria-label="Interações por hora">
              {estado.dados.interacoesPorHora!.map((h) => (
                <li key={h.hora}>
                  <strong>{diaEHora(h.hora)}</strong>: {h.fapiInteractionIds.length} {h.fapiInteractionIds.length === 1 ? 'interação' : 'interações'}
                  <ul>
                    {h.fapiInteractionIds.map((id) => (
                      <li key={id}>
                        <code>{id}</code>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <div className="acoes">
        <button type="button" onClick={fechar}>
          Fechar
        </button>
      </div>
    </PainelLateral>
  );
}

/** T14 — Alertas: por estado; reconhecer pede motivo e vai com a versão lida (If-Match). */
export function AlertasDoMqd({ perfil, podeReconhecer = false }: { perfil: PerfilDeTeste; podeReconhecer?: boolean }) {
  const [aba, setAba] = useState<string>(ESTADOS_DO_ALERTA[0].codigo);
  const { estado, recarregar } = useBff<Lista<AlertaMqd>>(perfil, consulta('/v1/mqd/alertas', { estado: aba }));
  const [paraReconhecer, setParaReconhecer] = useState<AlertaMqd | null>(null);
  const [motivo, setMotivo] = useState('');
  const [problema, setProblema] = useState<Problema | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [feito, setFeito] = useState<string | null>(null);

  const reconhecer = async () => {
    setEnviando(true);
    const resposta = await pedir<AlertaMqd>(perfil, `/v1/mqd/alertas/${encodeURIComponent(paraReconhecer!.alertaId)}/reconhecimento`, {
      metodo: 'POST',
      corpo: { motivo: motivoParaEnviar(motivo) },
      cabecalhos: { 'If-Match': paraReconhecer!.versao },
    });
    setEnviando(false);
    if (!resposta.ok) {
      setProblema(resposta.problema);
      return;
    }
    setFeito(`Alerta reconhecido: ${nomeDoGatilho(resposta.dados.gatilho)}.`);
    setParaReconhecer(null);
    await recarregar();
  };

  return (
    <section>
      <Topo titulo="MQD › Alertas" explicacao="Os alertas do Validador MQD por nível e estado. Reconhecer diz que alguém está cuidando; o alerta encerra sozinho quando a qualidade volta." />
      <div className="abas" role="tablist">
        {ESTADOS_DO_ALERTA.map((a) => (
          <button key={a.codigo} type="button" role="tab" aria-selected={a.codigo === aba} onClick={() => setAba(a.codigo)}>
            {a.rotulo}
          </button>
        ))}
      </div>
      {feito && (
        <div className="aviso neutro" role="status">
          {feito}
        </div>
      )}
      {estado.tipo === 'carregando' && <Carregando />}
      {estado.tipo === 'erro' && <ProblemaNaTela problema={estado.problema} tentar={() => void recarregar()} />}
      {estado.tipo === 'pronto' && estado.dados.itens.length === 0 && <p className="vazio">Nenhum alerta neste estado.</p>}
      {estado.tipo === 'pronto' && estado.dados.itens.length > 0 && (
        <table className="tabela" aria-label="Alertas">
          <thead>
            <tr>
              <th>Nível</th>
              <th>O que aconteceu</th>
              <th>Papel</th>
              <th>Instituição</th>
              <th>Endpoint</th>
              <th>Aberto em</th>
              {podeReconhecer && aba === 'aberto' && <th>Ações</th>}
            </tr>
          </thead>
          <tbody>
            {estado.dados.itens.map((a) => (
              <tr key={a.alertaId}>
                <td>
                  <Semaforo cor={corDoNivel(a.nivel)} palavra={a.nivel} />
                </td>
                <td>
                  {a.gatilho} · {nomeDoGatilho(a.gatilho)}
                </td>
                <td>{nomeDoPapel(a.role)}</td>
                <td>{contraparte(a)}</td>
                <td>{a.endpoint ?? 'Todos'}</td>
                <td>{a.abertoEm ? diaEHora(a.abertoEm) : '—'}</td>
                {podeReconhecer && aba === 'aberto' && (
                  <td>
                    <button
                      type="button"
                      aria-label={`Reconhecer o alerta ${a.alertaId}`}
                      onClick={() => {
                        setParaReconhecer(a);
                        setMotivo('');
                        setProblema(null);
                        setFeito(null);
                      }}
                    >
                      Reconhecer
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {paraReconhecer && (
        <PainelLateral titulo="Reconhecer o alerta" role="dialog" fechar={() => setParaReconhecer(null)}>
          <h2>Reconhecer o alerta</h2>
          <p className="explicacao">
            {paraReconhecer.gatilho} · {nomeDoGatilho(paraReconhecer.gatilho)} ({contraparte(paraReconhecer)})
          </p>
          <MotivoDaAcao motivo={motivo} mudar={setMotivo} />
          <div className="acoes">
            <button type="button" onClick={() => setParaReconhecer(null)}>
              Cancelar
            </button>
            <button type="button" disabled={conferirMotivoDoMqd(motivo) !== null || enviando} onClick={() => void reconhecer()}>
              Reconhecer
            </button>
          </div>
          {problema && <Recusa problema={problema} />}
        </PainelLateral>
      )}
    </section>
  );
}

/** T15 — Retorno oficial: carregar o arquivo de tickets ou do IQD como veio, e ver as cargas. */
export function RetornoOficialDoMqd({ perfil }: { perfil: PerfilDeTeste }) {
  const { estado, recarregar } = useBff<Lista<RetornoOficial>>(perfil, '/v1/mqd/retornos-oficiais');
  const [tipo, setTipo] = useState('iqd');
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [motivo, setMotivo] = useState('');
  const [problema, setProblema] = useState<Problema | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [registrado, setRegistrado] = useState<RetornoOficial | null>(null);
  // Troca a chave do campo do arquivo depois de carregar, para ele voltar a "nenhum arquivo escolhido".
  const [campoDoArquivo, setCampoDoArquivo] = useState(0);
  const erroDoArquivo = conferirArquivo(arquivo);

  const enviar = async () => {
    const formulario = new FormData();
    formulario.append('tipo', tipo);
    formulario.append('motivo', motivoParaEnviar(motivo));
    formulario.append('arquivo', arquivo!, arquivo!.name);
    setEnviando(true);
    setProblema(null);
    const resposta = await pedir<RetornoOficial>(perfil, '/v1/mqd/retornos-oficiais', { metodo: 'POST', formulario });
    setEnviando(false);
    if (!resposta.ok) {
      setProblema(resposta.problema);
      return;
    }
    setRegistrado(resposta.dados);
    setArquivo(null);
    setCampoDoArquivo((n) => n + 1);
    setMotivo('');
    await recarregar();
  };

  return (
    <section>
      <Topo titulo="MQD › Retorno oficial" explicacao="O arquivo dos tickets semanais ou do IQD mensal, guardado como veio. No IQD, o Validador MQD concilia o mês com a prévia." />
      <form className="formulario" aria-label="Carregar o retorno oficial" onSubmit={(e) => e.preventDefault()}>
        <label className="campo">
          Tipo
          <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="iqd">IQD mensal</option>
            <option value="tickets">Tickets semanais</option>
          </select>
        </label>
        <label className="campo">
          Arquivo (CSV, até 5 MB)
          <input key={campoDoArquivo} type="file" accept=".csv,text/csv" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} />
        </label>
        {arquivo && erroDoArquivo && <span className="erro-do-campo">{erroDoArquivo}</span>}
        <MotivoDaAcao motivo={motivo} mudar={setMotivo} />
        <div className="acoes">
          <button type="button" disabled={erroDoArquivo !== null || conferirMotivoDoMqd(motivo) !== null || enviando} onClick={() => void enviar()}>
            Carregar
          </button>
        </div>
        {problema && <Recusa problema={problema} />}
      </form>
      {registrado && (
        <div className="aviso neutro" role="status">
          Arquivo {registrado.nomeDoArquivo} registrado ({registrado.linhas ?? 0} {registrado.linhas === 1 ? 'linha' : 'linhas'}, período {registrado.periodo ?? '—'}). SHA-256 {registrado.sha256}.
        </div>
      )}
      <h2>Cargas</h2>
      {estado.tipo === 'carregando' && <Carregando />}
      {estado.tipo === 'erro' && <ProblemaNaTela problema={estado.problema} tentar={() => void recarregar()} />}
      {estado.tipo === 'pronto' && estado.dados.itens.length === 0 && <p className="vazio">Nenhum retorno oficial carregado.</p>}
      {estado.tipo === 'pronto' && estado.dados.itens.length > 0 && (
        <table className="tabela" aria-label="Cargas">
          <thead>
            <tr>
              <th>Quando</th>
              <th>Tipo</th>
              <th>Período</th>
              <th>Arquivo</th>
              <th>Linhas</th>
              <th>Quem</th>
            </tr>
          </thead>
          <tbody>
            {estado.dados.itens.map((r) => (
              <tr key={r.id}>
                <td>{r.em ? diaEHora(r.em) : '—'}</td>
                <td>{r.tipo === 'iqd' ? 'IQD mensal' : 'Tickets semanais'}</td>
                <td>{r.periodo ?? '—'}</td>
                <td>{r.nomeDoArquivo}</td>
                <td>{r.linhas ?? 0}</td>
                <td>{r.registradoPor}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

/** T16 — Reprocessar: período, régua e motivo; acompanha o progresso até o fim. */
export function ReprocessarNoMqd({ perfil, intervaloMs = 5000 }: { perfil: PerfilDeTeste; intervaloMs?: number }) {
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  const [reguaId, setReguaId] = useState('');
  const [motivo, setMotivo] = useState('');
  const [problema, setProblema] = useState<Problema | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [pedido, setPedido] = useState<Reprocessamento | null>(null);
  const periodo = periodoDoReprocessamento(de, ate);
  const situacao = situacaoDoReprocessamento(pedido?.estado);

  useEffect(() => {
    if (!pedido || situacao.terminou) {
      return undefined;
    }
    const relogio = setInterval(async () => {
      const resposta = await pedir<Reprocessamento>(perfil, `/v1/mqd/reprocessamentos/${encodeURIComponent(pedido.id)}`);
      if (resposta.ok) {
        setPedido(resposta.dados);
      }
    }, intervaloMs);
    return () => clearInterval(relogio);
  }, [perfil, pedido, situacao.terminou, intervaloMs]);

  const pedir_ = async () => {
    setEnviando(true);
    setProblema(null);
    const resposta = await pedir<Reprocessamento>(perfil, '/v1/mqd/reprocessamentos', {
      metodo: 'POST',
      corpo: { ...periodo, reguaId: reguaId.trim(), motivo: motivoParaEnviar(motivo) },
    });
    setEnviando(false);
    if (!resposta.ok) {
      setProblema(resposta.problema);
      return;
    }
    setPedido(resposta.dados);
  };

  return (
    <section>
      <Topo titulo="MQD › Reprocessar" explicacao="Valida de novo as respostas de um período com outra régua. Os resultados antigos ficam marcados como substituídos, e nenhum alerta é disparado." />
      <form className="formulario" aria-label="Pedir reprocessamento" onSubmit={(e) => e.preventDefault()}>
        <label className="campo">
          De (UTC)
          <input type="date" value={de} onChange={(e) => setDe(e.target.value)} />
        </label>
        <label className="campo">
          Até (UTC, sem incluir o dia)
          <input type="date" value={ate} onChange={(e) => setAte(e.target.value)} />
        </label>
        {de && ate && !periodo && <span className="erro-do-campo">O fim do período precisa ser depois do início.</span>}
        <label className="campo">
          Régua (reguaId)
          <input type="text" value={reguaId} maxLength={64} onChange={(e) => setReguaId(e.target.value)} />
        </label>
        <MotivoDaAcao motivo={motivo} mudar={setMotivo} />
        <div className="acoes">
          <button type="button" disabled={!periodo || reguaId.trim() === '' || conferirMotivoDoMqd(motivo) !== null || enviando} onClick={() => void pedir_()}>
            Reprocessar
          </button>
        </div>
        {problema && <Recusa problema={problema} />}
      </form>
      {pedido && (
        <div className="geral" role="status" aria-label="Reprocessamento">
          <p>
            Reprocessamento {pedido.id}: <Semaforo cor={situacao.cor} palavra={situacao.texto} />
          </p>
          <p className="explicacao">
            {milhar(pedido.lidas ?? 0)} respostas lidas, {milhar(pedido.gravadas ?? 0)} gravadas.
          </p>
          {pedido.erro && <p className="erro-do-campo">{pedido.erro}</p>}
        </div>
      )}
    </section>
  );
}
