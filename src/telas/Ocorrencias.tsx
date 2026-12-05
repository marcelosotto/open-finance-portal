import { useCallback, useEffect, useState } from 'react';
import { pedir } from '../api/bff';
import type { Problema } from '../api/tipos';
import { Carregando, Copiar, ProblemaNaTela, Semaforo, Topo, useBff } from '../componentes/Basicos';
import { dataCompleta, diaEHora, milhar } from '../logica/datas';
import { consulta } from '../logica/mqd';
import { motivoParaEnviar } from '../logica/motivo';
import {
  ESTADOS,
  SEVERIDADES,
  corDoNivel,
  nomeDaSeveridade,
  nomeDaValidacao,
  nomeDoEstado,
  nomeDosDestinos,
  ondeAconteceu,
  transicoesDe,
  type OcorrenciaPcm,
} from '../logica/ocorrencias';
import type { PerfilDeTeste } from '../logica/perfis';

type Lista = { itens: OcorrenciaPcm[]; proximoCursor?: string | null };

/** T22 — Ocorrências: o que o Validador PCM apontou, com dono, destino e histórico (UC08 e UC09 do PCM). */
export function OcorrenciasDoPcm({
  perfil,
  parametros = {},
  abrir,
  podeTratar = false,
  investigar,
}: {
  perfil: PerfilDeTeste;
  parametros?: Record<string, string>;
  abrir: (p: Record<string, string>) => void;
  podeTratar?: boolean;
  investigar?: (fapi: string) => void;
}) {
  const filtros = { estado: parametros.estado ?? 'ABERTA', severidade: parametros.severidade ?? '' };
  const mudarFiltro = (novos: Partial<typeof filtros>) => abrir({ ...filtros, ...novos });
  const { estado, recarregar } = useBff<Lista>(perfil, consulta('/v1/pcm/ocorrencias', filtros));
  return (
    <section>
      <Topo
        titulo="PCM › Ocorrências"
        explicacao="Cada falha que o Validador PCM apontou vira uma ocorrência, com a regra, os dias, as chamadas de exemplo e quem cuidou. Abra uma para assumir, resolver ou aceitar o risco, sempre com motivo."
      />
      <div className="filtros">
        <label className="campo">
          Estado
          <select value={filtros.estado} onChange={(e) => mudarFiltro({ estado: e.target.value })}>
            <option value="">Todos</option>
            {ESTADOS.map((s) => (
              <option key={s.codigo} value={s.codigo}>
                {s.rotulo}
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          Severidade
          <select value={filtros.severidade} onChange={(e) => mudarFiltro({ severidade: e.target.value })}>
            <option value="">Todas</option>
            {SEVERIDADES.map((s) => (
              <option key={s.codigo} value={s.codigo}>
                {s.rotulo}
              </option>
            ))}
          </select>
        </label>
      </div>
      {estado.tipo === 'carregando' && <Carregando />}
      {estado.tipo === 'erro' && <ProblemaNaTela problema={estado.problema} tentar={() => void recarregar()} />}
      {estado.tipo === 'pronto' && estado.dados.itens.length === 0 && <p className="vazio">Nenhuma ocorrência com estes filtros.</p>}
      {estado.tipo === 'pronto' && estado.dados.itens.length > 0 && (
        <table className="tabela" aria-label="Ocorrências">
          <thead>
            <tr>
              <th>Nível</th>
              <th>Validação</th>
              <th>Onde</th>
              <th>Dias</th>
              <th>Contagem</th>
              <th>Estado</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody>
            {estado.dados.itens.map((o) => (
              <tr key={o.ocorrenciaId}>
                <td className="sem-quebra">
                  <Semaforo cor={corDoNivel(o.nivel)} palavra={nomeDaSeveridade(o.severidade)} />
                </td>
                <td>{nomeDaValidacao(o.validacao)}</td>
                <td>{ondeAconteceu(o)}</td>
                <td>
                  {o.primeiroDia && o.primeiroDia !== o.dia && (
                    <>
                      <span className="sem-quebra">{dataCompleta(o.primeiroDia)}</span> a{' '}
                    </>
                  )}
                  <span className="sem-quebra">{dataCompleta(o.dia)}</span>
                </td>
                <td>{milhar(o.contagem)}</td>
                <td>{nomeDoEstado(o.estado)}</td>
                <td>
                  <button type="button" aria-label={`Abrir ${nomeDaValidacao(o.validacao)} de ${ondeAconteceu(o)}`} onClick={() => abrir({ ...filtros, ocorrencia: o.ocorrenciaId })}>
                    Abrir
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {parametros.ocorrencia && <Detalhe perfil={perfil} id={parametros.ocorrencia} podeTratar={podeTratar} investigar={investigar} fechar={() => abrir(filtros)} mudou={() => void recarregar()} />}
    </section>
  );
}

function Detalhe({
  perfil,
  id,
  podeTratar,
  investigar,
  fechar,
  mudou,
}: {
  perfil: PerfilDeTeste;
  id: string;
  podeTratar: boolean;
  investigar?: (fapi: string) => void;
  fechar: () => void;
  mudou: () => void;
}) {
  const [versao, setVersao] = useState<{ id: string; etag?: string; dados?: OcorrenciaPcm; problema?: Problema } | null>(null);
  const [motivo, setMotivo] = useState('');
  const [problema, setProblema] = useState<Problema | null>(null);
  const [feito, setFeito] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const carregar = useCallback(async () => {
    const resposta = await pedir<OcorrenciaPcm>(perfil, `/v1/pcm/ocorrencias/${encodeURIComponent(id)}`);
    setVersao(resposta.ok ? { id, etag: resposta.etag, dados: resposta.dados } : { id, problema: resposta.problema });
  }, [perfil, id]);
  useEffect(() => {
    void carregar();
  }, [carregar]);

  const mudar = async (para: string) => {
    setEnviando(true);
    setProblema(null);
    const resposta = await pedir<OcorrenciaPcm>(perfil, `/v1/pcm/ocorrencias/${encodeURIComponent(id)}/transicoes`, {
      metodo: 'POST',
      corpo: { para, motivo: motivoParaEnviar(motivo) },
      cabecalhos: { 'If-Match': versao?.etag ?? '' },
    });
    setEnviando(false);
    if (!resposta.ok) {
      setProblema(resposta.problema);
      return;
    }
    setFeito(`Ocorrência ${nomeDoEstado(resposta.dados.estado).toLowerCase()}.`);
    setMotivo('');
    await carregar();
    mudou();
  };

  const o = versao?.id === id ? versao.dados : undefined;
  return (
    <aside className="formulario painel" role="dialog" aria-label="Ocorrência" onKeyDown={(e) => e.key === 'Escape' && fechar()}>
      <button type="button" className="link" onClick={fechar}>
        Fechar
      </button>
      {versao?.id !== id && <Carregando />}
      {versao?.id === id && versao.problema && <ProblemaNaTela problema={versao.problema} />}
      {o && (
        <>
          <h2>{nomeDaValidacao(o.validacao)}</h2>
          <p>
            <Semaforo cor={corDoNivel(o.nivel)} palavra={`${nomeDaSeveridade(o.severidade)} · ${nomeDoEstado(o.estado)}`} />
          </p>
          <p>{ondeAconteceu(o)}</p>
          {o.descricao && <p className="explicacao">{o.descricao}</p>}
          <h3>Dias com a falha</h3>
          <ul>
            {(o.dias ?? [{ dia: o.dia, contagem: o.contagem }]).map((d) => (
              <li key={d.dia}>
                {dataCompleta(d.dia)}: {milhar(d.contagem)}
              </li>
            ))}
          </ul>
          <h3>Chamadas de exemplo</h3>
          {o.evidencias.length === 0 ? (
            <p className="vazio">Validação agregada: sem chamada de exemplo.</p>
          ) : (
            <ul>
              {o.evidencias.map((e) => (
                <li key={e}>
                  <code>{e}</code> <Copiar texto={e} rotulo="Copiar o fapiInteractionId" />
                  {investigar && (
                    <>
                      {' '}
                      <button type="button" className="link" onClick={() => investigar(e)}>
                        Investigar
                      </button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
          <h3>Alertas</h3>
          {(o.alertas ?? []).length === 0 ? (
            <p className="vazio">Nenhum alerta enviado ainda.</p>
          ) : (
            <ul>
              {o.alertas!.map((a) => (
                <li key={a.quando}>
                  {diaEHora(a.quando)}: {nomeDosDestinos(a.destinos)}
                </li>
              ))}
            </ul>
          )}
          {podeTratar && transicoesDe(o.estado).length > 0 && (
            <div className="acao">
              <label className="campo">
                Motivo
                <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} />
              </label>
              <div className="acoes">
                {transicoesDe(o.estado).map((t) => (
                  <button key={t.codigo} type="button" disabled={enviando} onClick={() => void mudar(t.codigo)}>
                    {t.rotulo}
                  </button>
                ))}
              </div>
            </div>
          )}
          {feito && (
            <div className="aviso neutro" role="status">
              {feito}
            </div>
          )}
          {problema && <ProblemaNaTela problema={problema} />}
          <h3>Histórico</h3>
          <ul>
            {(o.historico ?? []).map((h) => (
              <li key={`${h.quando}-${h.depois}`}>
                {diaEHora(h.quando)} · {h.usuario}: {h.antes ? `${nomeDoEstado(h.antes)} → ` : ''}
                {nomeDoEstado(h.depois)} · {h.motivo}
              </li>
            ))}
          </ul>
        </>
      )}
    </aside>
  );
}
