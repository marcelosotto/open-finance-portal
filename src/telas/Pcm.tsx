import { useCallback, useEffect, useState } from 'react';
import { pedir } from '../api/bff';
import type { Problema } from '../api/tipos';
import { Carregando, Copiar, ProblemaNaTela, Semaforo, Topo, useBff } from '../componentes/Basicos';
import { dataCompleta, diaEHora, milhar } from '../logica/datas';
import {
  INDICADORES,
  fapiValido,
  hojeUtc,
  lerMeta,
  linhasPorBanco,
  metaParaTexto,
  metasDoIndicador,
  ocorrenciasAbertas,
  resultadoDoMqd,
  resumoDasCores,
  valorDoIndicador,
  type IndicadorPcm,
  type MetaPcm,
} from '../logica/metas';
import { cabecalhoDoMotivo } from '../logica/motivo';
import { consulta } from '../logica/mqd';
import { corDoNivel, nomeDaValidacao, nomeDoEstado, type OcorrenciaPcm } from '../logica/ocorrencias';
import type { PerfilDeTeste } from '../logica/perfis';
import { CampoDoMotivo, Recusa } from './Simulador';

type Ir = (codigo: string, parametros: Record<string, string>) => void;
type Aviso = { modulo?: string; texto: string };

/** T20 — Visão geral: os indicadores do dia por banco, com a meta interna e a oficial (P-04), e as ocorrências abertas. */
export function VisaoGeralDoPcm({ perfil, parametros = {}, ir }: { perfil: PerfilDeTeste; parametros?: Record<string, string>; ir: Ir }) {
  const dia = parametros.dia ?? hojeUtc();
  const { estado, recarregar } = useBff<{ itens: IndicadorPcm[] }>(perfil, consulta('/v1/pcm/indicadores', { dia }));
  const abertas = useBff<{ itens: OcorrenciaPcm[]; proximoCursor?: string | null }>(perfil, '/v1/pcm/ocorrencias?estado=ABERTA');
  const linhas = estado.tipo === 'pronto' ? linhasPorBanco(estado.dados.itens) : [];
  const provisorio = estado.tipo === 'pronto' && estado.dados.itens.some((i) => i.situacao === 'provisorio');
  return (
    <section>
      <Topo
        titulo="PCM › Visão geral"
        explicacao="Indicadores do dia por banco, pela medição da instituição. Verde dentro da meta interna; amarelo entre a interna e a oficial; vermelho além da oficial. O dia de hoje é provisório."
      />
      <div className="filtros">
        <label className="campo">
          Dia (UTC)
          <input type="date" value={dia} onChange={(e) => ir('T20', { dia: e.target.value })} />
        </label>
        {provisorio && <span className="explicacao">provisório: o dia ainda está aberto</span>}
      </div>
      {abertas.estado.tipo === 'pronto' && (
        <p>
          <button type="button" className="link" onClick={() => ir('T22', { estado: 'ABERTA' })}>
            {ocorrenciasAbertas(abertas.estado.dados.itens.length, Boolean(abertas.estado.dados.proximoCursor))}
          </button>
          {abertas.estado.dados.itens.length > 0 &&
            ` (${abertas.estado.dados.proximoCursor ? 'entre as primeiras, ' : ''}${abertas.estado.dados.itens.filter((o) => o.nivel === 'vermelho').length} no vermelho)`}
        </p>
      )}
      {estado.tipo === 'carregando' && <Carregando />}
      {estado.tipo === 'erro' && <ProblemaNaTela problema={estado.problema} tentar={() => void recarregar()} />}
      {estado.tipo === 'pronto' && linhas.length === 0 && <p className="vazio">Nenhuma chamada medida em {dataCompleta(dia)}.</p>}
      {linhas.length > 0 && (
        <>
          <p>{resumoDasCores(linhas)}</p>
          <table className="tabela" aria-label="Indicadores por banco">
            <thead>
              <tr>
                <th>Banco</th>
                {INDICADORES.map((i) => (
                  <th key={i.codigo}>{i.nome}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.organizacao}>
                  <td>
                    <button type="button" className="link" onClick={() => ir('T27', { banco: l.organizacao, mes: dia.slice(0, 7) })}>
                      {l.nome}
                    </button>
                  </td>
                  {INDICADORES.map((i) => {
                    const valor = l.por[i.codigo];
                    return (
                      <td key={i.codigo} className="sem-quebra" title={valor ? metasDoIndicador(valor) : undefined}>
                        {valor ? <Semaforo cor={valor.cor} palavra={valorDoIndicador(i.codigo, valor.valor)} /> : '—'}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="explicacao">Passe o mouse no valor para ver as metas. O nome do banco abre o desempenho do mês (T27).</p>
        </>
      )}
    </section>
  );
}

type Medicao = {
  eventId?: string;
  role: string;
  source?: string;
  timestamp: string;
  endpoint?: string | null;
  httpMethod?: string;
  statusCode?: number | null;
  processTimespan?: number;
  outcome?: string;
  attempt?: number;
  errorCodes?: string[];
};

type Detalhe = {
  fapiInteractionId: string;
  medicoes: Medicao[];
  ocorrencias: OcorrenciaPcm[];
  mqd: { resultado?: string; motivo?: string | null; regua?: { versaoSpec?: string }; erros?: { campo: string; tipoOficial?: string }[] } | null;
  avisos?: Aviso[];
};

/** T23 — Investigar chamada: o que o PCM mediu, as ocorrências em que ela é exemplo e a validação do MQD (RN42). */
export function InvestigarChamada({ perfil, parametros = {}, ir }: { perfil: PerfilDeTeste; parametros?: Record<string, string>; ir: Ir }) {
  const [texto, setTexto] = useState(parametros.fapi ?? '');
  const fapi = parametros.fapi && fapiValido(parametros.fapi) ? parametros.fapi.trim().toLowerCase() : null;
  const { estado } = useBff<Detalhe>(perfil, fapi ? `/v1/engenharia/chamadas/${encodeURIComponent(fapi)}` : null);
  return (
    <section>
      <Topo
        titulo="PCM › Investigar chamada"
        explicacao="Cole o fapiInteractionId para ver cada tentativa medida, as ocorrências em que a chamada é exemplo e a validação da resposta no Validador MQD."
      />
      <form
        className="filtros"
        onSubmit={(e) => {
          e.preventDefault();
          ir('T23', { fapi: texto.trim() });
        }}
      >
        <label className="campo">
          fapiInteractionId
          <input value={texto} onChange={(e) => setTexto(e.target.value)} size={40} />
        </label>
        <button type="submit" disabled={!fapiValido(texto)}>
          Investigar
        </button>
      </form>
      {parametros.fapi && !fapi && <p className="erro-do-campo">O fapiInteractionId é um UUID, como 6f1c2d3e-0000-4000-8000-000000000001.</p>}
      {fapi && estado.tipo === 'carregando' && <Carregando />}
      {fapi && estado.tipo === 'erro' && <ProblemaNaTela problema={estado.problema} />}
      {fapi && estado.tipo === 'pronto' && <DetalheDaChamada d={estado.dados} ir={ir} />}
    </section>
  );
}

function DetalheDaChamada({ d, ir }: { d: Detalhe; ir: Ir }) {
  const mqd = resultadoDoMqd(d.mqd?.resultado);
  return (
    <>
      {(d.avisos ?? []).map((a) => (
        <div key={a.texto} className="aviso neutro" role="status">
          {a.texto}
        </div>
      ))}
      <p>
        <code>{d.fapiInteractionId}</code> <Copiar texto={d.fapiInteractionId} rotulo="Copiar o fapiInteractionId" />
      </p>
      <h3>Medições</h3>
      {d.medicoes.length === 0 ? (
        <p className="vazio">O Validador PCM não mediu esta chamada nos últimos 90 dias.</p>
      ) : (
        <table className="tabela" aria-label="Medições">
          <thead>
            <tr>
              <th>Quando</th>
              <th>Papel</th>
              <th>Chamada</th>
              <th>Status</th>
              <th>Tempo</th>
              <th>Desfecho</th>
              <th>Tentativa</th>
              <th>Códigos de erro</th>
            </tr>
          </thead>
          <tbody>
            {d.medicoes.map((m) => (
              <tr key={m.eventId ?? `${m.timestamp}-${m.attempt}`}>
                <td className="sem-quebra">{diaEHora(m.timestamp)}</td>
                <td>{m.role === 'SERVER' ? 'Transmissora' : 'Receptora'}</td>
                <td>
                  {m.httpMethod} {m.endpoint ?? 'endpoint desconhecido'}
                </td>
                <td>{m.statusCode ?? '—'}</td>
                <td className="sem-quebra">{m.processTimespan !== undefined ? `${milhar(m.processTimespan)} ms` : '—'}</td>
                <td>{m.outcome ?? '—'}</td>
                <td>{m.attempt ?? '—'}</td>
                <td>{(m.errorCodes ?? []).join(', ') || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <h3>Ocorrências</h3>
      {d.ocorrencias.length === 0 ? (
        <p className="vazio">A chamada não é exemplo de nenhuma ocorrência.</p>
      ) : (
        <ul>
          {d.ocorrencias.map((o) => (
            <li key={o.ocorrenciaId}>
              <Semaforo cor={corDoNivel(o.nivel)} palavra={nomeDoEstado(o.estado)} />{' '}
              <button type="button" className="link" onClick={() => ir('T22', { estado: '', ocorrencia: o.ocorrenciaId })}>
                {nomeDaValidacao(o.validacao)}
              </button>
            </li>
          ))}
        </ul>
      )}
      <h3>Validação no MQD</h3>
      <p>
        <Semaforo cor={mqd.cor} palavra={mqd.texto} />
        {d.mqd?.motivo ? ` · ${d.mqd.motivo}` : ''}
        {d.mqd?.regua?.versaoSpec ? ` · spec ${d.mqd.regua.versaoSpec}` : ''}
      </p>
      {(d.mqd?.erros ?? []).length > 0 && (
        <ul>
          {d.mqd!.erros!.map((e) => (
            <li key={e.campo}>
              <code>{e.campo}</code> {e.tipoOficial ?? ''}
            </li>
          ))}
        </ul>
      )}
      <p className="explicacao">O item do lote e a resposta oficial aparecem quando o lote do fornecedor de Open Finance chegar ao Validador PCM.</p>
    </>
  );
}

type ItemDasMetas = { versao: string | null; valor: { itens: MetaPcm[] }; ultimaMudanca?: { usuario: string; motivo: string; em: string } | null };

const ITEM_DAS_METAS = '/v1/configuracao/itens/pcm.metas';

/** T25 — Regras e metas do PCM: a meta oficial (só leitura) e a interna de cada indicador, mudada com motivo (RN61, P-09). */
export function MetasDoPcm({ perfil, podeAlterar }: { perfil: PerfilDeTeste; podeAlterar: boolean }) {
  const [lido, setLido] = useState<{ etag?: string; item?: ItemDasMetas; problema?: Problema } | null>(null);
  const [textos, setTextos] = useState<Record<string, string>>({});
  const [motivo, setMotivo] = useState('');
  const [recusa, setRecusa] = useState<Problema | null>(null);
  const [feito, setFeito] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const carregar = useCallback(async () => {
    const resposta = await pedir<ItemDasMetas>(perfil, ITEM_DAS_METAS);
    if (resposta.ok) {
      setLido({ etag: resposta.etag, item: resposta.dados });
      setTextos(Object.fromEntries(resposta.dados.valor.itens.map((m) => [m.indicador, metaParaTexto(m, m.metaInterna)])));
    } else {
      setLido({ problema: resposta.problema });
    }
  }, [perfil]);
  useEffect(() => {
    void carregar();
  }, [carregar]);

  const metas = lido?.item?.valor.itens ?? [];
  const lidas = metas.map((m) => ({ m, lida: lerMeta(m, textos[m.indicador] ?? '') }));
  const mudadas = lidas.filter(({ m, lida }) => 'valor' in lida && lida.valor !== m.metaInterna);
  const comErro = lidas.some(({ lida }) => 'erro' in lida);

  const salvar = async () => {
    setEnviando(true);
    setRecusa(null);
    setFeito(false);
    const resposta = await pedir(perfil, ITEM_DAS_METAS, {
      metodo: 'PUT',
      corpo: { valor: { itens: mudadas.map(({ m, lida }) => ({ indicador: m.indicador, metaInterna: (lida as { valor: number }).valor })) } },
      cabecalhos: { 'If-Match': lido?.etag ?? '', 'X-Motivo': cabecalhoDoMotivo(motivo) },
    });
    setEnviando(false);
    if (!resposta.ok) {
      setRecusa(resposta.problema);
      return;
    }
    setFeito(true);
    setMotivo('');
    await carregar();
  };

  return (
    <section>
      <Topo
        titulo="PCM › Regras e metas"
        explicacao="A meta oficial vem da regra da PCM e não muda aqui. A meta interna é a régua do plantão: nunca mais frouxa que a oficial. Quem passa da interna fica amarelo; quem passa da oficial, vermelho."
      />
      {lido === null && <Carregando />}
      {lido?.problema && <ProblemaNaTela problema={lido.problema} tentar={() => void carregar()} />}
      {lido?.item && (
        <>
          <table className="tabela" aria-label="Metas">
            <thead>
              <tr>
                <th>Indicador</th>
                <th>Meta oficial</th>
                <th>Meta interna</th>
              </tr>
            </thead>
            <tbody>
              {lidas.map(({ m, lida }) => (
                <tr key={m.indicador}>
                  <td>{m.nome}</td>
                  <td>{m.metaOficial === null ? 'sem meta oficial' : valorDoIndicador(m.indicador, m.metaOficial)}</td>
                  <td>
                    {podeAlterar ? (
                      <label className="campo">
                        <span className="sr">{`Meta interna de ${m.nome}`}</span>
                        <span className="sem-quebra">
                          <input
                            aria-label={`Meta interna de ${m.nome}`}
                            value={textos[m.indicador] ?? ''}
                            onChange={(e) => setTextos({ ...textos, [m.indicador]: e.target.value })}
                            size={6}
                          />{' '}
                          {m.sentido === 'menor-melhor' ? 'por dia, no máximo' : '%'}
                        </span>
                        {'erro' in lida && <span className="erro-do-campo">{lida.erro}</span>}
                      </label>
                    ) : (
                      valorDoIndicador(m.indicador, m.metaInterna)
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="explicacao">
            versão {lido.item.versao ?? '—'}
            {lido.item.ultimaMudanca ? ` · última mudança: ${lido.item.ultimaMudanca.usuario}, ${diaEHora(lido.item.ultimaMudanca.em)} · ${lido.item.ultimaMudanca.motivo}` : ' · sem mudança pelo portal'}
          </p>
          {podeAlterar && (
            <div className="acao">
              <CampoDoMotivo motivo={motivo} mudar={setMotivo} />
              <div className="acoes">
                <button type="button" disabled={enviando || comErro || mudadas.length === 0} onClick={() => void salvar()}>
                  Salvar as metas
                </button>
              </div>
            </div>
          )}
          {feito && (
            <div className="aviso neutro" role="status">
              Metas salvas. A cor dos indicadores e a VAL-69 seguem a nova meta na próxima rodada do PCM.
            </div>
          )}
          {recusa && <Recusa problema={recusa} />}
        </>
      )}
    </section>
  );
}
