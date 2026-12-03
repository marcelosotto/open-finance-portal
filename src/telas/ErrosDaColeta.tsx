import { useState } from 'react';
import { pedir } from '../api/bff';
import type { ErrosDaColeta, EvolucaoDosErros, Fluxo, ItemDosErros, Problema, ResumoDosFluxos, UltimaFalhaDoFluxo } from '../api/tipos';
import { Carregando, Copiar, ProblemaNaTela as ProblemaComum, Semaforo, Topo, useBff } from '../componentes/Basicos';
import { desfecho, falhasSeguidas, nomeDoFluxo } from '../logica/agenda';
import { diaEHora, milhar, percentual } from '../logica/datas';
import {
  JANELAS,
  abrirErro,
  agruparPorErro,
  barrasDaEvolucao,
  caminhoDaEvolucao,
  caminhoDaFalha,
  caminhoDaQuarentena,
  caminhoDosErros,
  caminhoDosFluxosComFalha,
  corpoLegivel,
  esperaDoBackoff,
  etapa,
  falhasPorTipo,
  fraseDaEvolucao,
  motivoSemCorpo,
  ondeFalhou,
  parteDasColetas,
  rotuloDoErro,
  semErrosNoAmbiente,
  situacaoDoErro,
  subir,
  type ErroAgrupado,
  type NivelDosErros,
} from '../logica/erros';
import type { PerfilDeTeste } from '../logica/perfis';

type Ir = (nivel: NivelDosErros | null) => void;

/**
 * O erro de um pedido do zoom. Onde a base de transações do Coletor está desligada (produção, até o jurídico), o BFF diz
 * que os erros não estão disponíveis neste ambiente: um aviso, sem "Tentar de novo" (ADR-012 do Coletor).
 */
function ProblemaNaTela({ problema, tentar }: { problema: Problema; tentar?: () => void }) {
  if (semErrosNoAmbiente(problema)) {
    return (
      <div className="aviso neutro" role="status" aria-label="Erros indisponíveis">
        <p>{problema.title}</p>
        <p className="explicacao">Os erros e as chamadas ficam na base de transações do Coletor, que está desligada neste ambiente.</p>
      </div>
    );
  }
  return <ProblemaComum problema={problema} tentar={tentar} />;
}

const janelaEmPalavras = (horas: number) => (horas === 1 ? 'na última hora' : `nas últimas ${horas} horas`);

/** A trilha do zoom: cada passo volta ao nível de cima com o banco e a janela. */
function Trilha({ nivel, banco, ir }: { nivel: NivelDosErros; banco: string | null; ir: Ir }) {
  const onde = etapa(nivel);
  const passos: { rotulo: string; destino: (() => void) | null }[] = [
    { rotulo: 'Saúde', destino: () => ir(null) },
    { rotulo: banco ? `Erros · ${banco}` : 'Erros · todos os bancos', destino: onde === 'erros' ? null : () => ir(subir(nivel, 'erros')) },
  ];
  if (nivel.desfecho) {
    passos.push({
      rotulo: `${rotuloDoErro(nivel.desfecho, nivel.codigo)} em ${nomeDoFluxo(nivel.familia, nivel.fluxo)}`,
      destino: onde === 'chamada' ? () => ir(subir(nivel, 'erro')) : null,
    });
  }
  if (nivel.fluxoId) {
    passos.push({ rotulo: 'A chamada que falhou', destino: null });
  }
  return (
    <nav aria-label="Trilha" className="trilha">
      {passos.map((p, i) => (
        <span key={p.rotulo}>
          {i > 0 && ' › '}
          {p.destino ? (
            <button type="button" className="link" onClick={p.destino}>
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

/**
 * O zoom dos erros dentro da Saúde (T30): do cartão ou do banco até a chamada que falhou, com o nível no endereço.
 * Os fluxos e a chamada são da Engenharia (as rotas técnicas do BFF); quem não as vê para na evolução.
 */
export function ZoomDosErros({ perfil, nivel, ir, verFluxos, abrirAgenda }: { perfil: PerfilDeTeste; nivel: NivelDosErros; ir: Ir; verFluxos: boolean; abrirAgenda?: (parametros: Record<string, string>) => void }) {
  const resumo = useBff<ResumoDosFluxos>(perfil, nivel.banco ? '/v1/coletor/fluxos/resumo' : null);
  const banco = nivel.banco ? (resumo.estado.tipo === 'pronto' ? (resumo.estado.dados.itens.find((t) => t.organisationId === nivel.banco)?.nome ?? nivel.banco) : nivel.banco) : null;
  const onde = etapa(nivel);
  return (
    <section>
      <Trilha nivel={nivel} banco={banco} ir={ir} />
      {onde === 'erros' && <NivelDosErrosDaJanela perfil={perfil} nivel={nivel} banco={banco} ir={ir} abrirAgenda={abrirAgenda} />}
      {onde === 'erro' && <NivelDoErro perfil={perfil} nivel={nivel} banco={banco} ir={ir} verFluxos={verFluxos} />}
      {onde === 'chamada' && <NivelDaChamada perfil={perfil} nivel={nivel} abrirAgenda={abrirAgenda} />}
    </section>
  );
}

function SeletorDeJanela({ horas, mudar, rotulo }: { horas: number; mudar: (h: number) => void; rotulo: string }) {
  return (
    <div className="abas" role="group" aria-label={rotulo}>
      {JANELAS.map((h) => (
        <button key={h} type="button" aria-pressed={h === horas} onClick={() => mudar(h)}>
          {h === 1 ? 'Última hora' : `${h} h`}
        </button>
      ))}
    </div>
  );
}

function NivelDosErrosDaJanela({ perfil, nivel, banco, ir, abrirAgenda }: { perfil: PerfilDeTeste; nivel: NivelDosErros; banco: string | null; ir: Ir; abrirAgenda?: (parametros: Record<string, string>) => void }) {
  const { estado, recarregar } = useBff<ErrosDaColeta>(perfil, caminhoDosErros(nivel), 60_000, true);
  const titulo = banco ? `Coletor › Erros da coleta › ${banco}` : 'Coletor › Erros da coleta';
  return (
    <>
      <Topo
        titulo={titulo}
        explicacao={`As coletas que não deram certo ${janelaEmPalavras(nivel.horas)}${banco ? ` no ${banco}` : ', em todos os bancos'}, do erro que mais aconteceu para o que menos aconteceu.`}
      />
      <SeletorDeJanela horas={nivel.horas} rotulo="Janela dos erros" mudar={(horas) => ir({ ...nivel, horas })} />
      {estado.tipo === 'carregando' && <Carregando />}
      {estado.tipo === 'erro' && <ProblemaNaTela problema={estado.problema} tentar={() => void recarregar()} />}
      {estado.tipo === 'pronto' && <ListaDosErros dados={estado.dados} nivel={nivel} todos={!banco} ir={ir} />}
      {banco && abrirAgenda && (
        <p className="nota">
          <button type="button" className="link" onClick={() => abrirAgenda({ transmissora: nivel.banco!, desfecho: 'com_falha' })}>
            Ver os fluxos com falha deste banco na agenda da coleta
          </button>
        </p>
      )}
    </>
  );
}

function ListaDosErros({ dados, nivel, todos, ir }: { dados: ErrosDaColeta; nivel: NivelDosErros; todos: boolean; ir: Ir }) {
  const linhas: (ErroAgrupado | (ItemDosErros & { bancos?: undefined }))[] = todos ? agruparPorErro(dados.itens) : dados.itens;
  const tipos = falhasPorTipo(dados.itens);
  return (
    <>
      <div className="blocos" aria-label="Os números da janela">
        <article className="bloco" aria-label="Coletas">
          <h2>Coletas</h2>
          <strong className="numero">{milhar(dados.totais.coletas)}</strong>
        </article>
        <article className={`bloco ${dados.totais.comFalha > 0 ? 'borda-amarelo' : ''}`} aria-label="Com erro">
          <h2>Com erro</h2>
          <strong className="numero">{milhar(dados.totais.comFalha)}</strong>
          <p className="nota">{percentual(dados.totais.taxaDeErro)} das coletas · contam para a quarentena</p>
        </article>
        <article className="bloco" aria-label="Sem sucesso, sem contar falha">
          <h2>Sem sucesso, sem contar falha</h2>
          <strong className="numero">{milhar(dados.totais.semSucesso - dados.totais.comFalha)}</strong>
          <p className="nota">sem cota, 429, recurso indisponível, lista em preparação</p>
        </article>
      </div>
      {tipos.length > 0 && (
        <p className="geral" aria-label="Onde mais falha">
          Onde mais falha: {tipos.map((t) => `${t.nome} (${milhar(t.falhas)})`).join(' · ')}
        </p>
      )}
      {linhas.length === 0 ? (
        <p className="vazio">Nenhuma coleta sem sucesso {janelaEmPalavras(nivel.horas)}.</p>
      ) : (
        <table className="tabela" aria-label="Erros da coleta">
          <thead>
            <tr>
              <th scope="col">O erro</th>
              <th scope="col">Onde</th>
              {todos && <th scope="col">Bancos</th>}
              <th scope="col">Quantas vezes</th>
              <th scope="col">Fluxos com esse erro agora</th>
              <th scope="col">Situação</th>
              <th scope="col">Ações</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((l) => {
              const onde = ondeFalhou(l);
              const rotulo = rotuloDoErro(l.desfecho, l.codigo);
              const agora = situacaoDoErro(l.aindaAcontecendo, l.ultimaEm);
              const chave = [l.bancos ? 'todos' : (l as ItemDosErros).organisationId, l.familia, l.fluxo, l.endpoint, l.desfecho, l.codigo].join('|');
              return (
                <tr key={chave}>
                  <td>
                    <strong>{rotulo}</strong>
                    {!l.contaFalha && <span className="linha-de-baixo cor-cinza">não conta falha</span>}
                    <small className="explicacao">
                      {l.explicacao} ({l.regra})
                    </small>
                  </td>
                  <td>
                    {onde.nome}
                    <small className="miudo">{onde.endpoint}</small>
                  </td>
                  {todos && <td>{l.bancos ? l.bancos.length : 1}</td>}
                  <td>{parteDasColetas(l.ocorrencias, l.coletasDoEndpoint)}</td>
                  <td>{milhar(l.fluxosAfetados)}</td>
                  <td>
                    <span className={`cor-${agora.cor}`}>{agora.texto}</span>
                  </td>
                  <td>
                    <button
                      type="button"
                      aria-label={`Investigar ${rotulo} em ${onde.nome}${l.bancos ? '' : ` no ${(l as ItemDosErros).transmissora}`}`}
                      onClick={() => ir(abrirErro(todos && l.bancos?.length === 1 ? { ...nivel, banco: (l as ErroAgrupado).organisationIds[0] } : nivel, l))}
                    >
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

function NivelDoErro({ perfil, nivel, banco, ir, verFluxos }: { perfil: PerfilDeTeste; nivel: NivelDosErros; banco: string | null; ir: Ir; verFluxos: boolean }) {
  const horas = nivel.evolucao ?? 24;
  const evolucao = useBff<EvolucaoDosErros>(perfil, caminhoDaEvolucao(nivel), 60_000, true);
  const erros = useBff<ErrosDaColeta>(perfil, caminhoDosErros(nivel), 60_000, true);
  const item = erros.estado.tipo === 'pronto' ? agruparPorErro(erros.estado.dados.itens).find((i) => i.desfecho === nivel.desfecho && (i.codigo ?? undefined) === nivel.codigo && i.familia === nivel.familia && i.fluxo === nivel.fluxo && (i.endpoint ?? undefined) === nivel.endpoint) : undefined;
  const rotulo = rotuloDoErro(nivel.desfecho!, nivel.codigo);
  const tipo = nomeDoFluxo(nivel.familia, nivel.fluxo);
  return (
    <>
      <Topo titulo={`Coletor › ${rotulo} em ${tipo}`} explicacao={`${nivel.endpoint ?? tipo}${banco ? ` no ${banco}` : ', em todos os bancos'}: por que acontece, desde quando e quais fluxos estão com esse erro agora.`} />
      {item && (
        <div className="geral" role="status" aria-label="Por que acontece">
          <p>{item.explicacao}</p>
          <p className="explicacao">
            Regra {item.regra} · {parteDasColetas(item.ocorrencias, item.coletasDoEndpoint)} {janelaEmPalavras(nivel.horas)}
          </p>
        </div>
      )}
      <h2>Evolução por hora</h2>
      <SeletorDeJanela horas={horas} rotulo="Janela da evolução" mudar={(h) => ir({ ...nivel, evolucao: h })} />
      {evolucao.estado.tipo === 'carregando' && <Carregando />}
      {evolucao.estado.tipo === 'erro' && <ProblemaNaTela problema={evolucao.estado.problema} />}
      {evolucao.estado.tipo === 'pronto' && <Evolucao dados={evolucao.estado.dados} />}
      <h2>Fluxos com esse erro agora</h2>
      {verFluxos ? <FluxosComFalha perfil={perfil} nivel={nivel} ir={ir} /> : <p className="nota">A lista de fluxos é da Engenharia.</p>}
    </>
  );
}

function Evolucao({ dados }: { dados: EvolucaoDosErros }) {
  const frase = fraseDaEvolucao(dados);
  const barras = barrasDaEvolucao(dados.itens);
  return (
    <>
      <p className={`geral releitura-${frase.cor === 'amarelo' ? 'cinza' : frase.cor}`} role="status" aria-label="Quando começou">
        <Semaforo cor={frase.cor} palavra="" /> {frase.texto}
      </p>
      <ol className="evolucao" aria-label="Coletas e erros por hora">
        {barras.map((b) => (
          <li key={b.hora} className={b.comeco ? 'comeco' : undefined} title={`${diaEHora(b.hora)}: ${milhar(b.ocorrencias)} com esse erro de ${milhar(b.coletas)} coletas`}>
            <span className="coluna" style={{ height: `${Math.max(b.altura, 2)}%` }} aria-hidden="true">
              <span className="parte-do-erro" style={{ height: `${b.parteDoErro}%` }} />
            </span>
            <span className="rotulo">{diaEHora(b.hora).slice(-5, -3)}h</span>
            <span className="sr">
              {diaEHora(b.hora)}: {milhar(b.ocorrencias)} de {milhar(b.coletas)}
              {b.comeco ? ' (começo)' : ''}
            </span>
          </li>
        ))}
      </ol>
      <p className="nota">Cada barra é uma hora: a altura são as coletas do endpoint, e a parte vermelha, as com esse erro. A barra marcada é o começo do problema.</p>
    </>
  );
}

type Pagina = { itens: Fluxo[]; proximoCursor?: string | null };

function FluxosComFalha({ perfil, nivel, ir }: { perfil: PerfilDeTeste; nivel: NivelDosErros; ir: Ir }) {
  const caminho = caminhoDosFluxosComFalha(nivel);
  const { estado, recarregar } = useBff<Pagina>(perfil, caminho);
  const [mais, setMais] = useState<{ caminho: string; itens: Fluxo[]; cursor: string | null } | null>(null);
  const [problema, setProblema] = useState<Problema | null>(null);
  const extras = mais?.caminho === caminho ? mais : null;
  const itens = estado.tipo === 'pronto' ? [...estado.dados.itens, ...(extras?.itens ?? [])] : [];
  const proximo = extras ? extras.cursor : estado.tipo === 'pronto' ? (estado.dados.proximoCursor ?? null) : null;

  const carregarMais = async () => {
    const resposta = await pedir<Pagina>(perfil, caminhoDosFluxosComFalha(nivel, proximo));
    if (!resposta.ok) {
      setProblema(resposta.problema);
      return;
    }
    setProblema(null);
    setMais({ caminho, itens: [...(extras?.itens ?? []), ...resposta.dados.itens], cursor: resposta.dados.proximoCursor ?? null });
  };

  if (estado.tipo === 'carregando') {
    return <Carregando />;
  }
  if (estado.tipo === 'erro') {
    return <ProblemaNaTela problema={estado.problema} tentar={() => void recarregar()} />;
  }
  if (itens.length === 0) {
    return <p className="vazio">Nenhum fluxo está agora com esse erro: as últimas coletas deles já deram outro resultado.</p>;
  }
  return (
    <>
      <table className="tabela" aria-label="Fluxos com esse erro">
        <thead>
          <tr>
            <th scope="col">Transmissora</th>
            <th scope="col">Consentimento e recurso</th>
            <th scope="col">Falhas seguidas</th>
            <th scope="col">Último código</th>
            <th scope="col">Próxima tentativa</th>
            <th scope="col">Quarentena</th>
            <th scope="col">Ações</th>
          </tr>
        </thead>
        <tbody>
          {itens.map((f) => {
            const quarentena = caminhoDaQuarentena(f.faltamParaQuarentena, f.estado);
            const espera = esperaDoBackoff(f.falhasSeguidas);
            return (
              <tr key={f.fluxoId}>
                <td>{f.transmissora || '—'}</td>
                <td>
                  {f.consentId}
                  <small className="miudo">{f.resourceId || '—'}</small>
                </td>
                <td>{falhasSeguidas(f.falhasSeguidas) ?? '0'}</td>
                <td>{f.ultimoCodigoDeErro ?? '—'}</td>
                <td>
                  {f.proximoVencimento ? diaEHora(f.proximoVencimento) : '—'}
                  {espera && f.estado === 'ativo' && <small className="miudo">espera de {espera} pelo backoff</small>}
                </td>
                <td>{quarentena ? <span className={`cor-${quarentena.cor}`}>{quarentena.texto}</span> : '—'}</td>
                <td>
                  {f.ultimaFalhaEm ? (
                    <button type="button" aria-label={`Ver a chamada de ${f.resourceId || f.fluxoId}`} onClick={() => ir({ ...nivel, fluxoId: f.fluxoId })}>
                      Ver a chamada
                    </button>
                  ) : (
                    <span className="explicacao" title="O Coletor guarda a chamada desde a versão 0.7.0; este fluxo ainda não falhou depois dela.">
                      sem chamada guardada
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="paginacao">
        <span className="nota">
          Mostrando {milhar(itens.length)} {itens.length === 1 ? 'fluxo' : 'fluxos'} · da falha mais recente para a mais antiga
        </span>
        {proximo && (
          <button type="button" onClick={() => void carregarMais()}>
            Carregar mais
          </button>
        )}
      </div>
      {problema && <ProblemaNaTela problema={problema} />}
    </>
  );
}

function NivelDaChamada({ perfil, nivel, abrirAgenda }: { perfil: PerfilDeTeste; nivel: NivelDosErros; abrirAgenda?: (parametros: Record<string, string>) => void }) {
  const { estado, recarregar } = useBff<UltimaFalhaDoFluxo>(perfil, caminhoDaFalha(nivel.fluxoId!));
  return (
    <>
      <Topo titulo="Coletor › A chamada que falhou" explicacao="A última coleta sem sucesso deste fluxo: o que o Coletor chamou, o que o banco respondeu e o que acontece agora." />
      {estado.tipo === 'carregando' && <Carregando />}
      {estado.tipo === 'erro' && <ProblemaNaTela problema={estado.problema} tentar={() => void recarregar()} />}
      {estado.tipo === 'pronto' && <Chamada dados={estado.dados} abrirAgenda={abrirAgenda} />}
    </>
  );
}

function Chamada({ dados, abrirAgenda }: { dados: UltimaFalhaDoFluxo; abrirAgenda?: (parametros: Record<string, string>) => void }) {
  const falha = dados.ultimaFalha;
  const quarentena = caminhoDaQuarentena(dados.faltamParaQuarentena, dados.estado);
  const c = falha?.chamada ?? null;
  return (
    <>
      <dl className="ficha bloco" aria-label="O fluxo">
        <dt>Transmissora</dt>
        <dd>{dados.transmissora}</dd>
        <dt>O que coleta</dt>
        <dd>{nomeDoFluxo(dados.familia, dados.fluxo)}</dd>
        <dt>Consentimento</dt>
        <dd>{dados.consentId}</dd>
        <dt>Recurso</dt>
        <dd>{dados.resourceId ?? '—'}</dd>
        <dt>Falhas seguidas</dt>
        <dd>
          {dados.falhasSeguidas}
          {quarentena && <span className={`cor-${quarentena.cor}`}> · {quarentena.texto}</span>}
        </dd>
        <dt>Próxima tentativa</dt>
        <dd>{dados.proximoVencimento && dados.estado === 'ativo' ? diaEHora(dados.proximoVencimento) : desfecho(dados.estado).texto}</dd>
      </dl>
      {!falha && <p className="vazio">Este fluxo não tem falha guardada: ele nunca falhou, ou falhou antes de o Coletor guardar a chamada.</p>}
      {falha && (
        <>
          <div className="geral" role="status" aria-label="Por que falhou">
            <p>
              <strong>{rotuloDoErro(falha.desfecho, falha.codigo)}</strong> em {diaEHora(falha.em)}
            </p>
            <p>
              {falha.explicacao} ({falha.regra})
            </p>
          </div>
          {!c && <p className="nota">Esta coleta terminou antes de chamar o banco: não há chamada para mostrar.</p>}
          {c && (
            <>
              <h2>A chamada</h2>
              <dl className="ficha bloco" aria-label="A chamada">
                <dt>URL</dt>
                <dd>
                  <code>
                    {c.metodo} {c.url}
                  </code>
                </dd>
                <dt>Endpoint</dt>
                <dd>{c.endpoint ?? '—'}</dd>
                <dt>Status</dt>
                <dd>{c.timeout ? 'sem resposta em 15 s (timeout, 408 na PCM)' : (c.status ?? 'sem resposta (rede)')}</dd>
                <dt>Quando</dt>
                <dd>
                  {diaEHora(c.inicioEm)}
                  {c.duracaoMs !== null && ` · ${milhar(c.duracaoMs)} ms`}
                </dd>
                <dt>Repetições</dt>
                <dd>{c.repeticoes === 0 ? 'nenhuma' : `${c.repeticoes} na mesma URL antes de desistir (RN44)`}</dd>
                <dt>correlationId</dt>
                <dd>
                  <code>{c.correlationId}</code> <Copiar texto={c.correlationId} rotulo="Copiar" />
                </dd>
                <dt>x-fapi-interaction-id</dt>
                <dd>
                  <code>{c.fapiInteractionId}</code>
                  {c.fapiRecebido && c.fapiRecebido !== c.fapiInteractionId && <small className="miudo">o banco devolveu {c.fapiRecebido}</small>}
                </dd>
                <dt>Códigos do banco</dt>
                <dd>{c.errosOficiais.length > 0 ? c.errosOficiais.join(', ') : '—'}</dd>
              </dl>
              <h2>O que o banco devolveu</h2>
              {c.corpo ? (
                <>
                  <pre className="corpo" aria-label="Corpo da resposta">
                    {corpoLegivel(c.corpo)}
                  </pre>
                  {c.corpoTruncado && <p className="nota">O corpo passou de 4 KB e foi cortado.</p>}
                </>
              ) : (
                <p className="nota">{motivoSemCorpo(c.motivoSemCorpo)}</p>
              )}
            </>
          )}
        </>
      )}
      {abrirAgenda && (
        <p className="nota">
          <button type="button" className="link" onClick={() => abrirAgenda({ transmissora: dados.organisationId, busca: dados.resourceId ?? dados.consentId })}>
            Ver este fluxo na agenda da coleta
          </button>
        </p>
      )}
    </>
  );
}
