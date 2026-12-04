import type { ReactNode } from 'react';
import { Carregando, Copiar, ProblemaNaTela, Semaforo, Topo, useBff, type EstadoDoPedido } from '../componentes/Basicos';
import { dataCompleta, diaEHora, milhar } from '../logica/datas';
import {
  TIPOS_DO_ERRO,
  chaveDoErro,
  comVazios,
  diaEscolhido,
  disponibilidade,
  filtroDaEvidencia,
  grupoDoEndpoint,
  janelaDoDia,
  mesCorrente,
  mesesDoSeletor,
  nivelDoDesempenho,
  nomeDoEndpoint,
  nomeDoErro,
  nomeDoMes,
  parametrosDoDesempenho,
  situacaoNaTela,
  tempo,
  type BancoDoMes,
  type ChamadaDeExemplo,
  type DiaDoEndpoint,
  type EndpointDoMes,
  type ErroDoDesempenho,
  type HoraDoEndpoint,
  type Limites,
  type ListaDoDesempenho,
  type NivelDoDesempenho,
} from '../logica/desempenho';
import type { PerfilDeTeste } from '../logica/perfis';

type Ir = (nivel: NivelDoDesempenho) => void;

function Situacao({ valor }: { valor: string | null | undefined }) {
  const s = situacaoNaTela(valor);
  return <Semaforo cor={s.cor} palavra={s.palavra} />;
}

function QuadroDeLimites({ limites }: { limites: Limites }) {
  return (
    <span title="429: limite por minuto · 423: limite do mês · 529: transmissora sobrecarregada · 202: em preparação">
      {milhar(limites['429'])} · {milhar(limites['423'])} · {milhar(limites['529'])}
    </span>
  );
}

function Estado<T>({ estado, children }: { estado: EstadoDoPedido<T>; children: (dados: T) => ReactNode }) {
  if (estado.tipo === 'carregando') {
    return <Carregando />;
  }
  if (estado.tipo === 'erro') {
    return <ProblemaNaTela problema={estado.problema} />;
  }
  return <>{children(estado.dados)}</>;
}

/** O que cada número quer dizer, pela regra oficial da PCM (RN51 a RN55 do Validador PCM). */
function ComoLer() {
  return (
    <details className="geral como-ler">
      <summary>Como ler esta tela</summary>
      <dl className="ficha">
        <dt>Pela medição da instituição</dt>
        <dd>
          O número oficial de cada banco junta o que todas as receptoras reportam. Aqui está a parte da instituição: as chamadas que ela fez ao banco, pelo
          tráfego e pela coleta. É o mesmo cálculo da PCM oficial, feito antes.
        </dd>
        <dt>Disponibilidade</dt>
        <dd>A cada minuto, sucessos (2XX) ÷ (sucessos + 408 + 5XX + 422 + falha de conexão). O dia é a média dos minutos; o mínimo é 95% no dia e 99,5% em 90 dias.</dd>
        <dt>P95 e SLA</dt>
        <dd>
          O tempo em que 95 de cada 100 chamadas 2XX do dia terminaram, contra o SLA da classe do endpoint (1.500 ms, 2.000 ms ou 4.000 ms). Até o SLA, conforme; até 20%
          acima, dentro da tolerância; acima disso, não conforme.
        </dd>
        <dt>Mês</dt>
        <dd>Conforme com pelo menos 90% dos dias conformes e nenhum não conforme. "Em risco" avisa, com o mês aberto, que os dias na tolerância já passam de 10%.</dd>
        <dt>Limites (429 · 423 · 529)</dt>
        <dd>Quando o banco limita a instituição: não entram na taxa de erro, ficam à parte.</dd>
      </dl>
    </details>
  );
}

/** A trilha do zoom (UI14): cada passo volta ao nível de cima, com o mês. */
function Trilha({ nivel, nome, ir }: { nivel: NivelDoDesempenho; nome: string; ir: Ir }) {
  const temEndpoint = nivel.metodo !== undefined;
  const passos: { rotulo: string; destino: NivelDoDesempenho | null }[] = [
    { rotulo: 'Desempenho', destino: { mes: nivel.mes } },
    { rotulo: nome, destino: temEndpoint ? { mes: nivel.mes, banco: nivel.banco } : null },
  ];
  if (temEndpoint) {
    const grupo = { mes: nivel.mes, banco: nivel.banco, endpoint: nivel.endpoint, metodo: nivel.metodo, versao: nivel.versao };
    passos.push({ rotulo: nomeDoEndpoint({ endpoint: nivel.endpoint ?? '', httpMethod: nivel.metodo ?? '', versao: nivel.versao ?? '' }), destino: nivel.erro ? { ...grupo, dia: nivel.dia } : null });
  }
  if (nivel.erro && nivel.dia) {
    passos.push({ rotulo: `${dataCompleta(nivel.dia)} › chamadas`, destino: null });
  }
  return (
    <nav aria-label="Trilha" className="trilha">
      {passos.map((p, i) => (
        <span key={`${i}-${p.rotulo}`}>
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

/** T27 — Desempenho das transmissoras (UI10 a UI14 do Validador PCM), com o zoom no endereço. */
export function DesempenhoDasTransmissoras({ perfil, parametros = {}, abrir }: { perfil: PerfilDeTeste; parametros?: Record<string, string>; abrir: (parametros: Record<string, string>) => void }) {
  const nivel = nivelDoDesempenho(parametros);
  const mes = nivel.mes ?? mesCorrente();
  const ir: Ir = (novo) => abrir(parametrosDoDesempenho(novo));
  const seletor = (
    <label className="campo">
      Mês
      <select value={mes} onChange={(e) => ir({ ...nivel, mes: e.target.value, dia: undefined, erro: undefined })}>
        {mesesDoSeletor().map((m) => (
          <option key={m} value={m}>
            {nomeDoMes(m)}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <section>
      <Topo
        titulo="PCM › Desempenho das transmissoras"
        explicacao="O que a PCM oficial vai apontar de cada banco, calculado antes: disponibilidade e tempo de resposta por endpoint, pela regra oficial. Pela medição da instituição."
        extra={seletor}
      />
      {nivel.banco ? <ZoomDoBanco perfil={perfil} nivel={{ ...nivel, mes }} ir={ir} /> : <Bancos perfil={perfil} mes={mes} ir={ir} />}
      <ComoLer />
    </section>
  );
}

function Bancos({ perfil, mes, ir }: { perfil: PerfilDeTeste; mes: string; ir: Ir }) {
  const { estado } = useBff<ListaDoDesempenho<BancoDoMes>>(perfil, `/v1/pcm/desempenho/transmissoras?mes=${mes}`);
  return (
    <Estado estado={estado}>
      {(dados) =>
        dados.itens.length === 0 ? (
          <p className="vazio">Nenhuma chamada medida em {nomeDoMes(mes)}.</p>
        ) : (
          <>
            {dados.situacao === 'provisorio' && <p className="explicacao">Mês aberto: os números de hoje e do mês são provisórios.</p>}
            <table className="tabela" aria-label="Bancos">
              <thead>
                <tr>
                  <th>Banco</th>
                  <th>Chamadas</th>
                  <th>Endpoints</th>
                  <th>Disponibilidade do mês</th>
                  <th>90 dias</th>
                  <th>Pior P95</th>
                  <th>Limites 429 · 423 · 529</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                {dados.itens.map((b) => {
                  const nome = b.nome ?? b.organisationId;
                  return (
                    <tr key={b.organisationId}>
                      <td>{nome}</td>
                      <td>{milhar(b.chamadas)}</td>
                      <td>
                        <Semaforo cor={b.naoConformes > 0 ? 'vermelho' : b.dentroDaTolerancia > 0 ? 'amarelo' : 'verde'} palavra={`${b.naoConformes} não conformes`} />
                        <span className="explicacao">
                          {' '}
                          · {b.dentroDaTolerancia} em risco · {b.conformes} conformes
                        </span>
                      </td>
                      <td>{disponibilidade(b.disponibilidadeDoMes)}</td>
                      <td>
                        {disponibilidade(b.disponibilidadeLonga)}
                        {b.situacaoDaDisponibilidadeLonga === 'nao-conforme' && <span className="explicacao"> · abaixo de 99,5%</span>}
                      </td>
                      <td>{b.piorP95 ? `${tempo(b.piorP95.p95)} (SLA ${tempo(b.piorP95.sla)})` : '—'}</td>
                      <td>
                        <QuadroDeLimites limites={b.limites} />
                      </td>
                      <td>
                        <button type="button" aria-label={`Abrir ${nome}`} onClick={() => ir({ mes, banco: b.organisationId })}>
                          Abrir
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </>
        )
      }
    </Estado>
  );
}

function ZoomDoBanco({ perfil, nivel, ir }: { perfil: PerfilDeTeste; nivel: NivelDoDesempenho; ir: Ir }) {
  const endpoints = useBff<ListaDoDesempenho<EndpointDoMes>>(perfil, comVazios('/v1/pcm/desempenho/endpoints', { mes: nivel.mes, transmissora: nivel.banco }));
  const nome = (endpoints.estado.tipo === 'pronto' && endpoints.estado.dados.nome) || nivel.banco!;
  return (
    <>
      <Trilha nivel={nivel} nome={nome} ir={ir} />
      {nivel.metodo === undefined ? (
        <Endpoints estado={endpoints.estado} nivel={nivel} ir={ir} />
      ) : nivel.erro ? (
        <Evidencias perfil={perfil} nivel={nivel} />
      ) : (
        <UmEndpoint perfil={perfil} nivel={nivel} ir={ir} />
      )}
    </>
  );
}

function Endpoints({ estado, nivel, ir }: { estado: EstadoDoPedido<ListaDoDesempenho<EndpointDoMes>>; nivel: NivelDoDesempenho; ir: Ir }) {
  return (
    <Estado estado={estado}>
      {(dados) =>
        dados.itens.length === 0 ? (
          <p className="vazio">Nenhuma chamada a este banco em {nomeDoMes(nivel.mes!)}.</p>
        ) : (
          <table className="tabela" aria-label="Endpoints">
            <thead>
              <tr>
                <th>Endpoint</th>
                <th>Mês</th>
                <th>Dias</th>
                <th>Chamadas</th>
                <th>Disponibilidade</th>
                <th>P95 do pior dia</th>
                <th>Limites 429 · 423 · 529</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {dados.itens.map((e) => (
                <tr key={nomeDoEndpoint(e)}>
                  <td>{nomeDoEndpoint(e)}</td>
                  <td>
                    <Situacao valor={e.situacaoDoMes} />
                  </td>
                  <td>
                    <span className="dias-do-mes" aria-label={`Dias de ${nomeDoEndpoint(e)}`}>
                      {e.dias.map((d) => {
                        const s = situacaoNaTela(d.situacaoDoTempo);
                        return <span key={d.dia} className={`quadrado cor-${s.cor}`} title={`${dataCompleta(d.dia)}: ${s.palavra}`} />;
                      })}
                    </span>
                  </td>
                  <td>{milhar(e.chamadas)}</td>
                  <td>{disponibilidade(e.disponibilidade)}</td>
                  <td>
                    {tempo(e.p95DoPiorDia)}
                    {e.sla !== null && <span className="explicacao"> · SLA {tempo(e.sla)}</span>}
                  </td>
                  <td>
                    <QuadroDeLimites limites={e.limites} />
                  </td>
                  <td>
                    <button type="button" aria-label={`Abrir ${nomeDoEndpoint(e)}`} onClick={() => ir({ mes: nivel.mes, banco: nivel.banco, endpoint: e.endpoint, metodo: e.httpMethod, versao: e.versao })}>
                      Abrir
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      }
    </Estado>
  );
}

function UmEndpoint({ perfil, nivel, ir }: { perfil: PerfilDeTeste; nivel: NivelDoDesempenho; ir: Ir }) {
  const grupo = grupoDoEndpoint(nivel);
  const { estado } = useBff<ListaDoDesempenho<DiaDoEndpoint>>(perfil, comVazios('/v1/pcm/desempenho/dias', { mes: nivel.mes, ...grupo }));
  return (
    <Estado estado={estado}>
      {(dados) => {
        const dia = diaEscolhido(dados.itens, nivel.dia);
        if (!dia) {
          return <p className="vazio">Nenhuma chamada a este endpoint em {nomeDoMes(nivel.mes!)}.</p>;
        }
        const doDia = { ...nivel, dia };
        return (
          <>
            <table className="tabela" aria-label="Dias">
              <thead>
                <tr>
                  <th>Dia</th>
                  <th>Chamadas</th>
                  <th>P95</th>
                  <th>Tempo de resposta</th>
                  <th>Disponibilidade</th>
                  <th>Erros · recusas</th>
                  <th>Validações</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                {dados.itens.map((d) => (
                  <tr key={d.dia} aria-current={d.dia === dia ? 'true' : undefined}>
                    <td>
                      {dataCompleta(d.dia)}
                      {d.situacao === 'provisorio' && <span className="explicacao"> · provisório</span>}
                    </td>
                    <td>{milhar(d.chamadas)}</td>
                    <td>
                      {tempo(d.p95)}
                      {d.sla !== null && <span className="explicacao"> · SLA {tempo(d.sla)}</span>}
                    </td>
                    <td>
                      <Situacao valor={d.situacaoDoTempo} />
                    </td>
                    <td>
                      {disponibilidade(d.disponibilidade)}
                      {d.situacaoDaDisponibilidade === 'nao-conforme' && <span className="explicacao"> · abaixo de 95%</span>}
                    </td>
                    <td>
                      {milhar(d.erros)} · {milhar(d.recusas)}
                    </td>
                    <td>{d.validacoes.join(', ') || '—'}</td>
                    <td>
                      <button type="button" aria-label={`Ver o dia ${dataCompleta(d.dia)}`} onClick={() => ir({ ...nivel, dia: d.dia })}>
                        Ver o dia
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <h2>{dataCompleta(dia)}</h2>
            <Horas perfil={perfil} nivel={doDia} />
            <ErrosDoDia perfil={perfil} nivel={doDia} ir={ir} />
          </>
        );
      }}
    </Estado>
  );
}

/** O dia por hora: chamadas, erros e P95, em barras (UI12). */
function Horas({ perfil, nivel }: { perfil: PerfilDeTeste; nivel: NivelDoDesempenho }) {
  const { estado } = useBff<ListaDoDesempenho<HoraDoEndpoint>>(perfil, comVazios('/v1/pcm/desempenho/horas', { dia: nivel.dia, ...grupoDoEndpoint(nivel) }));
  return (
    <Estado estado={estado}>
      {(dados) => {
        const maior = Math.max(1, ...dados.itens.map((h) => h.chamadas));
        return (
          <figure className="grafico-do-desempenho" aria-label="Chamadas por hora">
            <figcaption>Chamadas por hora (UTC); em vermelho, os erros. Passe o mouse para ver o P95 e a disponibilidade da hora.</figcaption>
            <div className="barras">
              {dados.itens.map((h) => (
                <div
                  key={h.hora}
                  className="barra-da-hora"
                  title={`${h.hora}h: ${milhar(h.chamadas)} chamadas, ${milhar(h.erros)} erros, P95 ${tempo(h.p95)}, disponibilidade ${disponibilidade(h.disponibilidade)}`}
                >
                  <span className="total" style={{ height: `${(h.chamadas / maior) * 100}%` }}>
                    <span className="erros" style={{ height: h.chamadas ? `${(h.erros / h.chamadas) * 100}%` : 0 }} />
                  </span>
                  <span className="hora">{h.hora}</span>
                </div>
              ))}
            </div>
          </figure>
        );
      }}
    </Estado>
  );
}

function ErrosDoDia({ perfil, nivel, ir }: { perfil: PerfilDeTeste; nivel: NivelDoDesempenho; ir: Ir }) {
  const { de, ate } = janelaDoDia(nivel.dia!);
  const { estado } = useBff<ListaDoDesempenho<ErroDoDesempenho>>(
    perfil,
    comVazios('/v1/pcm/desempenho/erros', { de, ate, transmissora: nivel.banco, endpoint: nivel.endpoint, metodo: nivel.metodo }),
  );
  return (
    <>
      <div className="acoes">
        <button type="button" onClick={() => ir({ ...nivel, erro: 'lentas' })}>
          Ver as 5 chamadas mais lentas do dia
        </button>
      </div>
      <Estado estado={estado}>
        {(dados) =>
          dados.itens.length === 0 ? (
            <p className="vazio">Nenhum erro, recusa ou limite neste dia.</p>
          ) : (
            <table className="tabela" aria-label="Erros do dia">
              <thead>
                <tr>
                  <th>Erro</th>
                  <th>Tipo</th>
                  <th>Ocorrências</th>
                  <th>Primeira</th>
                  <th>Última</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                {dados.itens.map((e) => (
                  <tr key={`${e.statusCode}-${e.errorCode}-${e.outcome}`}>
                    <td>
                      {nomeDoErro(e)}
                      {e.aindaAcontecendo && <strong> · ainda acontecendo</strong>}
                    </td>
                    <td>{TIPOS_DO_ERRO[e.tipo]}</td>
                    <td>{milhar(e.ocorrencias)}</td>
                    <td>{diaEHora(e.primeiraEm)}</td>
                    <td>{diaEHora(e.ultimaEm)}</td>
                    <td>
                      <button type="button" aria-label={`Ver chamadas de ${nomeDoErro(e)}`} onClick={() => ir({ ...nivel, erro: chaveDoErro(e) })}>
                        Ver chamadas
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        }
      </Estado>
    </>
  );
}

/** Até 5 chamadas de exemplo (UI13): o fapiInteractionId para levar ao banco ou abrir a investigação. */
function Evidencias({ perfil, nivel }: { perfil: PerfilDeTeste; nivel: NivelDoDesempenho }) {
  const { estado } = useBff<ListaDoDesempenho<ChamadaDeExemplo>>(
    perfil,
    comVazios('/v1/pcm/desempenho/evidencias', { dia: nivel.dia, ...grupoDoEndpoint(nivel), ...filtroDaEvidencia(nivel.erro!) }),
  );
  return (
    <Estado estado={estado}>
      {(dados) =>
        dados.itens.length === 0 ? (
          <p className="vazio">Nenhuma chamada com este filtro no dia.</p>
        ) : (
          <table className="tabela" aria-label="Chamadas de exemplo">
            <thead>
              <tr>
                <th>fapiInteractionId</th>
                <th>Quando</th>
                <th>Status</th>
                <th>Tempo</th>
                <th>Tentativa</th>
              </tr>
            </thead>
            <tbody>
              {dados.itens.map((c) => (
                <tr key={c.fapiInteractionId}>
                  <td>
                    <code>{c.fapiInteractionId}</code> <Copiar texto={c.fapiInteractionId} rotulo="Copiar o fapiInteractionId" />
                  </td>
                  <td>{diaEHora(c.timestamp)}</td>
                  <td>{c.statusCode ?? c.outcome}</td>
                  <td>{tempo(c.processTimespan)}</td>
                  <td>{c.attempt}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      }
    </Estado>
  );
}
