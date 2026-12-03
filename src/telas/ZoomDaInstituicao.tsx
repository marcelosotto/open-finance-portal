import { useState, type ReactNode } from 'react';
import { Carregando, Copiar, ProblemaNaTela, Semaforo, Topo, useBff, type EstadoDoPedido } from '../componentes/Basicos';
import { diaEHora, milhar } from '../logica/datas';
import { consulta, contraparte, corDoMqd, corDoNivel, indicePercentual, nomeDaFamilia, nomeDaOrigem, nomeDoGatilho } from '../logica/mqd';
import { fraseDoPeriodo, mesmoPonto, resolucao, resolucoesPossiveis, rotuloDoPonto, type Granularidade } from '../logica/periodo';
import type { PerfilDeTeste } from '../logica/perfis';
import {
  LIMIARES_PADRAO,
  diferencaDasRegras,
  evidenciaEmTexto,
  explicacaoDoTipo,
  fraseDaNota,
  impacto,
  referenciaDaRegra,
  situacaoDoErro,
  valorNoCaminho,
  type ErroDaEvidencia,
  type Limiares,
  type LinhaDaNota,
  daFamilia,
  type NivelDoZoom,
} from '../logica/zoom';

interface Linha extends LinhaDaNota {
  periodo: string;
  contraparte?: string | null;
  contraparteNome?: string | null;
  family?: string | null;
  endpoint?: string | null;
  recebidas?: number;
  invalidasSchema?: number;
  invalidasTotal?: number;
}

interface Erro extends ErroDaEvidencia {
  chave: string;
  estado: string;
  contraparte?: string;
  contraparteNome?: string | null;
  primeiraEvidencia?: string;
  caminhoExemplo?: string;
  ocorrencias?: number;
}

interface Alerta {
  alertaId: string;
  gatilho: string;
  nivel: string;
  endpoint?: string | null;
  abertoEm?: string;
}

interface Corpo {
  fapiInteractionId: string;
  origem?: string;
  destaques?: string[];
  corpo?: unknown;
  disponivelAte?: string;
}

type Lista<T> = { itens: T[]; limiares?: Limiares };

/** O que cada número quer dizer, para quem abre a tela sem saber (pedido do usuário em 03/12/2026). */
export function ComoLer() {
  return (
    <details className="geral como-ler">
      <summary>Como ler esta tela</summary>
      <dl className="ficha">
        <dt>IC</dt>
        <dd>Índice de conformidade: das respostas validadas, quantas passaram no schema oficial do Open Finance. É o número que o regulador usa; abaixo de 95% a nota fica vermelha.</dd>
        <dt>Conformidade ampliada</dt>
        <dd>Como o IC, mas contando também as regras além do schema (cabeçalho, janela de datas, total de registros e transactionId repetido). Quando ela fica bem abaixo do IC, o problema não é o formato, é o conteúdo.</dd>
        <dt>Cobertura</dt>
        <dd>Das respostas que chegaram, quantas o MQD conseguiu validar.</dd>
        <dt>Situação</dt>
        <dd>Verde com IC de 99% ou mais; amarelo de 95% a 99%; vermelho abaixo de 95%. "Amostra insuficiente" quando há menos de 30 respostas validadas ou cobertura abaixo de 80%: ainda não dá para acusar o banco.</dd>
      </dl>
    </details>
  );
}

type Janela = { de: string; ate: string };

/** O papel do zoom: a outra instituição como transmissora (CLIENT, T12) ou a própria instituição (SERVER, T10). */
type Papel = 'CLIENT' | 'SERVER';

const filtroDoPapel = (papel: Papel, nivel: NivelDoZoom) => (papel === 'CLIENT' ? { role: 'CLIENT', contraparte: nivel.banco } : { role: 'SERVER' });

/** A trilha do zoom: cada nível volta ao anterior com o período e os filtros de cima. */
function Trilha({ nivel, banco, ir }: { nivel: NivelDoZoom; banco: string; ir: (n: NivelDoZoom) => void }) {
  const passos: { rotulo: string; destino: NivelDoZoom | null }[] = [
    { rotulo: 'Outras instituições', destino: { periodo: nivel.periodo } },
    { rotulo: banco, destino: nivel.endpoint || nivel.erro ? { periodo: nivel.periodo, banco: nivel.banco } : null },
  ];
  if (nivel.endpoint) {
    passos.push({ rotulo: nivel.endpoint, destino: nivel.erro ? { periodo: nivel.periodo, banco: nivel.banco, endpoint: nivel.endpoint } : null });
  }
  if (nivel.erro) {
    passos.push({ rotulo: 'Erro', destino: null });
  }
  return (
    <nav aria-label="Trilha" className="trilha">
      {passos.map((p, i) => (
        <span key={p.rotulo}>
          {i > 0 && ' › '}
          {p.destino ? (
            <button type="button" className="link" onClick={() => ir(p.destino!)}>
              {p.rotulo}
            </button>
          ) : (
            <strong aria-current="page">{p.rotulo}</strong>
          )}
        </span>
      ))}
    </nav>
  );
}

/** O zoom da T12: do banco até a resposta que derruba a nota, com os filtros no endereço. */
export function ZoomDaInstituicao({ perfil, nivel, ir, janela, manter = false, seletor }: { perfil: PerfilDeTeste; nivel: NivelDoZoom; ir: (n: NivelDoZoom) => void; janela: Janela; manter?: boolean; seletor?: ReactNode }) {
  const instituicoes = useBff<Lista<Linha>>(perfil, consulta('/v1/mqd/instituicoes', janela), undefined, manter);
  const resumo = instituicoes.estado.tipo === 'pronto' ? instituicoes.estado.dados.itens.find((l) => l.contraparte === nivel.banco) : undefined;
  const limiares = (instituicoes.estado.tipo === 'pronto' && instituicoes.estado.dados.limiares) || LIMIARES_PADRAO;
  const nome = resumo ? contraparte(resumo) : nivel.banco!;

  return (
    <section>
      <Trilha nivel={nivel} banco={nome} ir={ir} />
      {seletor}
      {nivel.erro ? (
        <NivelDoErro perfil={perfil} nivel={nivel} banco={nome} janela={janela} papel="CLIENT" />
      ) : nivel.endpoint ? (
        <NivelDoEndpoint perfil={perfil} nivel={nivel} banco={nome} limiares={limiares} ir={ir} janela={janela} manter={manter} papel="CLIENT" />
      ) : (
        <NivelDoBanco perfil={perfil} nivel={nivel} nome={nome} resumo={resumo} carregando={instituicoes.estado.tipo === 'carregando'} limiares={limiares} ir={ir} janela={janela} manter={manter} />
      )}
    </section>
  );
}

function Nota({ linha, limiares }: { linha: LinhaDaNota; limiares: Limiares }) {
  const frase = fraseDaNota(linha, limiares);
  const diferenca = diferencaDasRegras(linha);
  return (
    <div className={`geral releitura-${frase.cor === 'amarelo' ? 'cinza' : frase.cor}`} role="status" aria-label="Por que esta nota">
      <p>
        <Semaforo cor={frase.cor} /> {frase.texto}
      </p>
      {diferenca && <p>{diferenca}</p>}
    </div>
  );
}

function NivelDoBanco({ perfil, nivel, nome, resumo, carregando, limiares, ir, janela, manter }: { perfil: PerfilDeTeste; nivel: NivelDoZoom; nome: string; resumo?: Linha; carregando: boolean; limiares: Limiares; ir: (n: NivelDoZoom) => void; janela: Janela; manter: boolean }) {
  const filtro = { role: 'CLIENT', contraparte: nivel.banco, ...janela };
  const frase = fraseDoPeriodo(nivel.periodo);
  const familias = useBff<Lista<Linha>>(perfil, consulta('/v1/mqd/conformidade', { ...filtro, agrupar: 'familia' }), undefined, manter);
  const endpoints = useBff<Lista<Linha>>(perfil, consulta('/v1/mqd/conformidade', { ...filtro, agrupar: 'endpoint' }), undefined, manter);
  const erros = useBff<Lista<Erro>>(perfil, consulta('/v1/mqd/erros', { ...filtro, ordem: 'impacto', limite: '10' }), undefined, manter);
  const alertas = useBff<Lista<Alerta>>(perfil, consulta('/v1/mqd/alertas', { estado: 'aberto', contraparte: nivel.banco }), undefined, manter);

  return (
    <>
      <Topo titulo={`MQD › ${nome}`} explicacao={`A qualidade dos dados que ${nome} entregou à instituição ${frase}: a nota, onde ela cai e o que mais a derruba.`} />
      <ComoLer />
      {carregando && <Carregando />}
      {resumo && (
        <>
          <div className="blocos" aria-label="A nota do banco">
            <Cartao titulo="IC" valor={indicePercentual(resumo.ic)} />
            <Cartao titulo="Conformidade ampliada" valor={indicePercentual(resumo.conformidadeAmpliada)} />
            <Cartao titulo="Cobertura" valor={indicePercentual(resumo.cobertura)} />
            <Cartao titulo="Respostas validadas" valor={`${milhar(resumo.validadas ?? 0)} de ${milhar(resumo.recebidas ?? 0)}`} />
          </div>
          <Nota linha={resumo} limiares={limiares} />
        </>
      )}
      {!carregando && !resumo && <p className="vazio">Este banco não tem respostas validadas {frase}.</p>}

      <h2>O que mais derruba a nota</h2>
      <p className="explicacao">Os erros do período, do que mais respostas tirou da nota para o que menos tirou. Uma resposta com vários registros errados tira uma resposta só.</p>
      <ListaDeErros estado={erros.estado} abrir={(e) => ir({ ...nivel, endpoint: e.endpoint, erro: e.chave })} />

      <h2>Onde a nota cai</h2>
      <h3>Por família</h3>
      <TabelaDaNota estado={familias.estado} rotulo="Por família" primeira={(l) => nomeDaFamilia(l.family)} />
      <h3>Por endpoint</h3>
      <p className="explicacao">Abra um endpoint para ver desde quando a nota cai e os erros dele.</p>
      <TabelaDaNota estado={endpoints.estado} rotulo="Por endpoint" primeira={(l) => l.endpoint ?? '—'} abrir={(l) => ir({ ...nivel, endpoint: l.endpoint ?? undefined })} />

      <h2>Alertas abertos</h2>
      {alertas.estado.tipo === 'carregando' && <Carregando />}
      {alertas.estado.tipo === 'erro' && <ProblemaNaTela problema={alertas.estado.problema} />}
      {alertas.estado.tipo === 'pronto' && alertas.estado.dados.itens.length === 0 && <p className="vazio">Nenhum alerta aberto para este banco.</p>}
      {alertas.estado.tipo === 'pronto' && alertas.estado.dados.itens.length > 0 && (
        <ul className="linha-do-tempo" aria-label="Alertas do banco">
          {alertas.estado.dados.itens.map((a) => (
            <li key={a.alertaId}>
              <Semaforo cor={corDoNivel(a.nivel)} palavra={a.nivel} /> {a.gatilho} · {nomeDoGatilho(a.gatilho)}
              {a.abertoEm && <span className="explicacao"> · desde {diaEHora(a.abertoEm)}</span>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Cartao({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <article className="bloco" aria-label={titulo}>
      <h2>{titulo}</h2>
      <strong className="numero">{valor}</strong>
    </article>
  );
}

function TabelaDaNota({ estado, rotulo, primeira, abrir }: { estado: EstadoDoPedido<Lista<Linha>>; rotulo: string; primeira: (l: Linha) => string; abrir?: (l: Linha) => void }) {
  if (estado.tipo === 'carregando') {
    return <Carregando />;
  }
  if (estado.tipo === 'erro') {
    return <ProblemaNaTela problema={estado.problema} />;
  }
  const itens = [...estado.dados.itens].sort((a, b) => (a.ic ?? 2) - (b.ic ?? 2));
  if (itens.length === 0) {
    return <p className="vazio">Sem respostas validadas no período.</p>;
  }
  return (
    <table className="tabela" aria-label={rotulo}>
      <thead>
        <tr>
          <th>{rotulo === 'Por família' ? 'Família' : 'Endpoint'}</th>
          <th>IC</th>
          <th>Conformidade ampliada</th>
          <th>Validadas</th>
          <th>Situação</th>
          {abrir && <th>Ações</th>}
        </tr>
      </thead>
      <tbody>
        {itens.map((l) => (
          <tr key={primeira(l)}>
            <td>{primeira(l)}</td>
            <td>
              <span className="barra" style={{ width: `${Math.round((l.ic ?? 0) * 100)}%` }} aria-hidden="true" /> {indicePercentual(l.ic)}
            </td>
            <td>{indicePercentual(l.conformidadeAmpliada)}</td>
            <td>{milhar(l.validadas ?? 0)}</td>
            <td>
              <Semaforo cor={corDoMqd(l.semaforo)} />
              {l.amostraInsuficiente && <span className="explicacao"> · amostra insuficiente</span>}
            </td>
            {abrir && (
              <td>
                <button type="button" aria-label={`Abrir ${primeira(l)}`} onClick={() => abrir(l)}>
                  Abrir
                </button>
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ListaDeErros({ estado, abrir, comEndpoint = true }: { estado: EstadoDoPedido<Lista<Erro>>; abrir: (e: Erro) => void; comEndpoint?: boolean }) {
  if (estado.tipo === 'carregando') {
    return <Carregando />;
  }
  if (estado.tipo === 'erro') {
    return <ProblemaNaTela problema={estado.problema} />;
  }
  if (estado.dados.itens.length === 0) {
    return <p className="vazio">Nenhum erro no período.</p>;
  }
  return (
    <table className="tabela" aria-label="Erros que derrubam a nota">
      <thead>
        <tr>
          <th>Impacto</th>
          <th>O problema</th>
          <th>Campo</th>
          {comEndpoint && <th>Endpoint</th>}
          <th>Origem</th>
          <th>Ações</th>
        </tr>
      </thead>
      <tbody>
        {estado.dados.itens.map((e) => (
          <tr key={e.chave}>
            <td>{impacto(e)}</td>
            <td>
              {explicacaoDoTipo(e.tipoOficial)} <span className="explicacao">({e.tipoOficial})</span>
            </td>
            <td>{e.campo}</td>
            {comEndpoint && <td>{e.endpoint}</td>}
            <td>{nomeDaOrigem(e.origemRegra)}</td>
            <td>
              <button type="button" aria-label={`Investigar ${e.campo} (${e.tipoOficial})`} onClick={() => abrir(e)}>
                Investigar
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function NivelDoEndpoint({ perfil, nivel, banco, limiares, ir, janela, manter, papel }: { perfil: PerfilDeTeste; nivel: NivelDoZoom; banco: string; limiares: Limiares; ir: (n: NivelDoZoom) => void; janela: Janela; manter: boolean; papel: Papel }) {
  const filtro = { ...filtroDoPapel(papel, nivel), endpoint: nivel.endpoint, ...janela };
  const [escolhida, setGranularidade] = useState<Granularidade | null>(null);
  const possiveis = resolucoesPossiveis(janela.de, janela.ate);
  const granularidade = escolhida && possiveis.includes(escolhida) ? escolhida : resolucao(janela.de, janela.ate);
  const serie = useBff<Lista<Linha>>(perfil, consulta('/v1/mqd/conformidade', { ...filtro, granularidade }), undefined, manter);
  const erros = useBff<Lista<Erro>>(perfil, consulta('/v1/mqd/erros', { ...filtro, ordem: 'impacto' }), undefined, manter);
  const primeiras = erros.estado.tipo === 'pronto' ? erros.estado.dados.itens.map((e) => e.primeiraVez).filter((x): x is string => Boolean(x)).sort() : [];
  const ultimas = erros.estado.tipo === 'pronto' ? erros.estado.dados.itens.map((e) => e.ultimaVez).filter((x): x is string => Boolean(x)).sort() : [];
  const inicio = primeiras[0];
  const situacao = situacaoDoErro(ultimas.at(-1));
  const total = serie.estado.tipo === 'pronto' ? serie.estado.dados.itens : [];

  return (
    <>
      <Topo titulo={`MQD › ${banco} › endpoint`} explicacao={`${nivel.endpoint} ${fraseDoPeriodo(nivel.periodo)}: desde quando a nota cai e quais erros a derrubam.`} />
      <div className="geral" role="status" aria-label="Quando começou">
        <p>{inicio ? `Primeira ocorrência de erro no período: ${diaEHora(inicio)}.` : 'Nenhum erro neste endpoint no período.'}</p>
        <p>
          <Semaforo cor={situacao.cor} palavra={situacao.texto} />
        </p>
      </div>
      <h2>A nota ao longo do período</h2>
      <div className="abas" role="tablist">
        {possiveis.map((g) => (
          <button key={g} type="button" role="tab" aria-selected={g === granularidade} onClick={() => setGranularidade(g)}>
            Por {g}
          </button>
        ))}
      </div>
      {serie.estado.tipo === 'carregando' && <Carregando />}
      {serie.estado.tipo === 'erro' && <ProblemaNaTela problema={serie.estado.problema} />}
      {serie.estado.tipo === 'pronto' && total.length === 0 && <p className="vazio">Sem respostas validadas no período.</p>}
      {total.length > 0 && (
        <table className="tabela" aria-label="A nota ao longo do período">
          <thead>
            <tr>
              <th>{granularidade === 'dia' ? 'Dia (UTC)' : granularidade === 'hora' ? 'Hora' : 'Minuto'}</th>
              <th>IC</th>
              <th>Conformidade ampliada</th>
              <th>Validadas</th>
              <th>Situação</th>
            </tr>
          </thead>
          <tbody>
            {total.map((l) => {
              const rotulo = rotuloDoPonto(l.periodo, granularidade);
              const comeca = inicio !== undefined && mesmoPonto(inicio, l.periodo, granularidade);
              return (
                <tr key={l.periodo} className={comeca ? 'marcada' : undefined}>
                  <td>
                    {rotulo}
                    {comeca && <span className="explicacao"> · primeira ocorrência</span>}
                  </td>
                  <td>
                    <span className="barra" style={{ width: `${Math.round((l.ic ?? 0) * 100)}%` }} aria-hidden="true" /> {indicePercentual(l.ic)}
                  </td>
                  <td>{indicePercentual(l.conformidadeAmpliada)}</td>
                  <td>{milhar(l.validadas ?? 0)}</td>
                  <td>
                    <Semaforo cor={fraseDaNota(l, limiares).cor} />
                    {l.amostraInsuficiente && <span className="explicacao"> · amostra insuficiente</span>}
                    {(l.cobertura ?? 1) < limiares.coberturaMinima && <span className="explicacao"> · cobertura baixa</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <h2>Os erros deste endpoint</h2>
      <ListaDeErros estado={erros.estado} comEndpoint={false} abrir={(e) => ir({ ...nivel, erro: e.chave })} />
    </>
  );
}

function NivelDoErro({ perfil, nivel, banco, janela, papel }: { perfil: PerfilDeTeste; nivel: NivelDoZoom; banco: string; janela: Janela; papel: Papel }) {
  const { estado } = useBff<Erro>(perfil, consulta(`/v1/mqd/erros/${encodeURIComponent(nivel.erro!)}`, janela));
  const [fapi, setFapi] = useState<string | null>(null);
  if (estado.tipo === 'carregando') {
    return <Carregando />;
  }
  if (estado.tipo === 'erro') {
    return estado.problema.status === 404 ? <p className="vazio">Este erro não aconteceu {fraseDoPeriodo(nivel.periodo)}. Escolha um período maior para ver a evidência.</p> : <ProblemaNaTela problema={estado.problema} />;
  }
  const e = estado.dados;
  const situacao = situacaoDoErro(e.ultimaVez);
  const texto = evidenciaEmTexto(banco, e);
  const ids = (e.interacoesPorHora ?? []).flatMap((h) => h.fapiInteractionIds);

  return (
    <>
      <Topo titulo={`MQD › ${banco} › ${e.campo}`} explicacao={`${explicacaoDoTipo(e.tipoOficial)} Endpoint ${e.endpoint}.`} />
      <dl className="ficha" aria-label="O erro">
        <dt>O problema</dt>
        <dd>
          {explicacaoDoTipo(e.tipoOficial)} <span className="explicacao">({e.tipoOficial})</span>
        </dd>
        <dt>A regra quebrada</dt>
        <dd>{referenciaDaRegra(e.origemRegra, e.tipoOficial)}</dd>
        <dt>Campo</dt>
        <dd>{e.campo}</dd>
        <dt>O que a regra pede</dt>
        <dd>
          <code>{e.esperado || '—'}</code>
        </dd>
        <dt>O que veio (mascarado)</dt>
        <dd>
          <code>{e.valorMascarado || '—'}</code>
        </dd>
        <dt>Caminho de exemplo</dt>
        <dd>
          <code>{e.caminhoExemplo || '—'}</code>
        </dd>
        <dt>Impacto</dt>
        <dd>
          {impacto(e)} · {milhar(e.ocorrencias ?? 0)} ocorrências
        </dd>
        <dt>Desde</dt>
        <dd>{e.primeiraVez ? diaEHora(e.primeiraVez) : '—'}</dd>
        <dt>Agora</dt>
        <dd>
          <Semaforo cor={situacao.cor} palavra={situacao.texto} />
        </dd>
      </dl>

      <h2>Evidência para levar ao banco</h2>
      <p className="explicacao">Sem dado de cliente: o valor e o corpo vêm mascarados pelo Validador MQD. Uso interno, com a evidência pronta para mandar ao banco.</p>
      <div className="acoes">
        <Copiar texto={texto} rotulo="Copiar a evidência" />
        <a className="botao" download={`evidencia-${e.campo}.json`} href={`data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify({ banco, ...e }, null, 2))}`}>
          Baixar a evidência (JSON)
        </a>
      </div>
      <h3>Respostas com o erro</h3>
      {ids.length === 0 ? (
        <p className="vazio">Sem interações guardadas nas últimas 24 horas do erro.</p>
      ) : (
        <ul className="linha-do-tempo" aria-label="Respostas com o erro">
          {(e.interacoesPorHora ?? []).map((h) => (
            <li key={h.hora}>
              <strong>{diaEHora(h.hora)}</strong>
              <ul>
                {h.fapiInteractionIds.map((id) => (
                  <li key={id}>
                    <code>{id}</code>{' '}
                    <button type="button" aria-label={`${fapi === id ? 'Fechar' : 'Ver'} a resposta ${id}`} aria-expanded={fapi === id} onClick={() => setFapi(fapi === id ? null : id)}>
                      {fapi === id ? 'Fechar a resposta' : 'Ver a resposta'}
                    </button>
                    {fapi === id && <RespostaMascarada perfil={perfil} fapi={id} papel={papel} />}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function RespostaMascarada({ perfil, fapi, papel }: { perfil: PerfilDeTeste; fapi: string; papel: Papel }) {
  const { estado } = useBff<Corpo>(perfil, `/v1/engenharia/chamadas/${encodeURIComponent(fapi)}/corpo?role=${papel}`);
  return (
    <section aria-label="A resposta mascarada" className="embutido">
      <h3>A resposta {fapi}</h3>
      {estado.tipo === 'carregando' && <Carregando />}
      {estado.tipo === 'erro' && <ProblemaNaTela problema={estado.problema} />}
      {estado.tipo === 'pronto' && (
        <>
          <ul aria-label="Onde está o erro">
            {(estado.dados.destaques ?? []).map((d) => (
              <li key={d}>
                <code>{d}</code>: veio <code>{JSON.stringify(valorNoCaminho(estado.dados.corpo, d)) ?? '—'}</code>
              </li>
            ))}
          </ul>
          <pre className="corpo">{JSON.stringify(estado.dados.corpo, null, 2)}</pre>
          {estado.dados.disponivelAte && <p className="explicacao">Disponível até {diaEHora(estado.dados.disponivelAte)}.</p>}
        </>
      )}
    </section>
  );
}

/** O nome da própria instituição nas telas e na evidência. */
export const NOME_DA_PROPRIA = 'A própria instituição';

/**
 * O zoom da T10 (spec 013 do portal): da família da prévia do IQD até a resposta que derruba a nota, no papel
 * SERVER, com os mesmos níveis do zoom da T12.
 */
export function ZoomDaPropria({ perfil, nivel, ir, janela, manter = false, seletor }: { perfil: PerfilDeTeste; nivel: NivelDoZoom; ir: (n: NivelDoZoom) => void; janela: Janela; manter?: boolean; seletor?: ReactNode }) {
  const familia = nomeDaFamilia(nivel.familia);
  const passos: { rotulo: string; destino: NivelDoZoom | null }[] = [
    { rotulo: 'Prévia do IQD', destino: { periodo: nivel.periodo } },
    { rotulo: familia, destino: nivel.endpoint || nivel.erro ? { periodo: nivel.periodo, familia: nivel.familia } : null },
  ];
  if (nivel.endpoint) {
    passos.push({ rotulo: nivel.endpoint, destino: nivel.erro ? { periodo: nivel.periodo, familia: nivel.familia, endpoint: nivel.endpoint } : null });
  }
  if (nivel.erro) {
    passos.push({ rotulo: 'Erro', destino: null });
  }
  const resumo = useBff<Lista<Linha>>(perfil, consulta('/v1/mqd/conformidade', { role: 'SERVER', familia: nivel.familia, ...janela, agrupar: 'familia' }), undefined, manter);
  const limiares = (resumo.estado.tipo === 'pronto' && resumo.estado.dados.limiares) || LIMIARES_PADRAO;
  return (
    <section>
      <nav aria-label="Trilha" className="trilha">
        {passos.map((p, i) => (
          <span key={p.rotulo}>
            {i > 0 && ' › '}
            {p.destino ? (
              <button type="button" className="link" onClick={() => ir(p.destino!)}>
                {p.rotulo}
              </button>
            ) : (
              <strong aria-current="page">{p.rotulo}</strong>
            )}
          </span>
        ))}
      </nav>
      {seletor}
      {nivel.erro ? (
        <NivelDoErro perfil={perfil} nivel={nivel} banco={NOME_DA_PROPRIA} janela={janela} papel="SERVER" />
      ) : nivel.endpoint ? (
        <NivelDoEndpoint perfil={perfil} nivel={nivel} banco={familia} limiares={limiares} ir={ir} janela={janela} manter={manter} papel="SERVER" />
      ) : (
        <NivelDaFamilia perfil={perfil} nivel={nivel} familia={familia} resumo={resumo.estado} limiares={limiares} ir={ir} janela={janela} manter={manter} />
      )}
    </section>
  );
}

function NivelDaFamilia({ perfil, nivel, familia, resumo, limiares, ir, janela, manter }: { perfil: PerfilDeTeste; nivel: NivelDoZoom; familia: string; resumo: EstadoDoPedido<Lista<Linha>>; limiares: Limiares; ir: (n: NivelDoZoom) => void; janela: Janela; manter: boolean }) {
  const frase = fraseDoPeriodo(nivel.periodo);
  const endpoints = useBff<Lista<Linha>>(perfil, consulta('/v1/mqd/conformidade', { role: 'SERVER', familia: nivel.familia, ...janela, agrupar: 'endpoint' }), undefined, manter);
  // A lista de erros não filtra por família: os da família saem pelo endpoint, que traz a família no caminho.
  const todos = useBff<Lista<Erro>>(perfil, consulta('/v1/mqd/erros', { role: 'SERVER', ...janela, ordem: 'impacto', limite: '200' }), undefined, manter);
  const erros: EstadoDoPedido<Lista<Erro>> =
    todos.estado.tipo === 'pronto' ? { tipo: 'pronto', dados: { itens: todos.estado.dados.itens.filter((e) => daFamilia(e.endpoint, nivel.familia)).slice(0, 10) } } : todos.estado;
  const linha = resumo.tipo === 'pronto' ? resumo.dados.itens[0] : undefined;
  return (
    <>
      <Topo titulo={`MQD › ${familia}`} explicacao={`A qualidade dos dados que a própria instituição entregou às receptoras em ${familia}, ${frase}: a nota, onde ela cai e o que mais a derruba.`} />
      <ComoLer />
      {resumo.tipo === 'carregando' && <Carregando />}
      {resumo.tipo === 'erro' && <ProblemaNaTela problema={resumo.problema} />}
      {linha && (
        <>
          <div className="blocos" aria-label="A nota da família">
            <Cartao titulo="IC" valor={indicePercentual(linha.ic)} />
            <Cartao titulo="Conformidade ampliada" valor={indicePercentual(linha.conformidadeAmpliada)} />
            <Cartao titulo="Cobertura" valor={indicePercentual(linha.cobertura)} />
            <Cartao titulo="Respostas validadas" valor={`${milhar(linha.validadas ?? 0)} de ${milhar(linha.recebidas ?? 0)}`} />
          </div>
          <Nota linha={linha} limiares={limiares} />
        </>
      )}
      {resumo.tipo === 'pronto' && !linha && <p className="vazio">Nenhuma resposta da própria instituição em {familia} foi validada {frase}.</p>}
      <p className="explicacao">A prévia do IQD conta só o tráfego de produção nos endpoints do escopo oficial; aqui entra tudo o que o Validador MQD recebeu da família no período.</p>

      <h2>O que mais derruba a nota</h2>
      <ListaDeErros estado={erros} abrir={(e) => ir({ ...nivel, endpoint: e.endpoint, erro: e.chave })} />

      <h2>Onde a nota cai</h2>
      <p className="explicacao">Abra um endpoint para ver desde quando a nota cai e os erros dele.</p>
      <TabelaDaNota estado={endpoints.estado} rotulo="Por endpoint" primeira={(l) => l.endpoint ?? '—'} abrir={(l) => ir({ ...nivel, endpoint: l.endpoint ?? undefined })} />
    </>
  );
}
