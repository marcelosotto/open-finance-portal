import { useState } from 'react';
import { pedir } from '../api/bff';
import type { Fluxo, Problema, SaudeDoColetor as Saude } from '../api/tipos';
import { Carregando, PainelLateral, ProblemaNaTela, Semaforo, Topo, useBff } from '../componentes/Basicos';
import { atraso, diaEHora, horaComSegundos, percentual } from '../logica/datas';
import { conferirMotivo } from '../logica/motivo';
import type { PerfilDeTeste } from '../logica/perfis';
import { FAMILIAS, PREFIXO_DA_TRANSMISSORA, alertaPrincipal, caminhoDosFluxos, contagens, fraseDaReleitura, transmissoras, type ItemDoColetor } from '../logica/coletor';
import { alternar, fraseDaReativacao } from '../logica/reativacao';
import { CampoDoMotivo, Recusa } from './Simulador';

/** T30 — Saúde do Coletor (C-05, C-10), atualizada a cada 30 segundos. */
export function SaudeDoColetor({ perfil }: { perfil: PerfilDeTeste }) {
  const { estado, recarregar } = useBff<Saude>(perfil, '/v1/coletor/saude', 30_000);
  const releitura = estado.tipo === 'pronto' ? fraseDaReleitura(estado.dados.releitura) : null;
  return (
    <section>
      <Topo
        titulo="Coletor › Saúde"
        explicacao="Se o Coletor está capturando, coletando e enviando. Atualiza a cada 30 segundos."
        extra={
          estado.tipo === 'pronto' && (
            <>
              {alertaPrincipal(estado.dados.alertasAbertos) && <span className="alerta-principal">! {alertaPrincipal(estado.dados.alertasAbertos)}</span>}{' '}
              {estado.dados.atualizadoEm && <span className="atualizado">atualizado às {horaComSegundos(estado.dados.atualizadoEm)}</span>}
            </>
          )
        }
      />
      {estado.tipo === 'carregando' && <Carregando />}
      {estado.tipo === 'erro' && <ProblemaNaTela problema={estado.problema} tentar={() => void recarregar()} />}
      {estado.tipo === 'pronto' && (
        <>
          <p className="geral">
            <Semaforo cor={estado.dados.semaforo} /> {estado.dados.motivo}
          </p>
          {releitura && (
            <p className={`releitura releitura-${releitura.cor}`} role="status" aria-label="Releitura da lista de consentimentos">
              {releitura.texto}
            </p>
          )}
          <table className="tabela" aria-label="Transmissoras">
            <thead>
              <tr>
                <th>Transmissora</th>
                <th>Situação</th>
                <th>Vencidos</th>
                <th>Atraso</th>
                <th>Coletas/h</th>
                <th>429</th>
                <th>423</th>
                <th>529</th>
                <th>Erro</th>
                <th>Quarentena</th>
                <th>Bloqueados</th>
              </tr>
            </thead>
            <tbody>
              {estado.dados.transmissoras.map((t) => (
                <tr key={t.nome}>
                  <th scope="row">{t.nome}</th>
                  <td>
                    <Semaforo cor={t.cor} />
                  </td>
                  <td>{t.vencidos ?? 0}</td>
                  <td>{atraso(t.atrasoMinutos)}</td>
                  <td>{t.coletasUltimaHora ?? 0}</td>
                  <td>{t.respostas429 ?? 0}</td>
                  <td>{t.respostas423 ?? 0}</td>
                  <td>{t.respostas529 ?? 0}</td>
                  <td>{percentual(t.taxaDeErro)}</td>
                  <td>{t.emQuarentena ?? 0}</td>
                  <td>{t.bloqueados ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="resumo-tecnico">
            <li>
              Captura: chamadas por resultado: {contagens(estado.dados.captura?.chamadasPorResultado)}. Registros por papel, URLs fora do catálogo e versões da
              biblioteca: o Coletor ainda não informa.
            </li>
            <li>
              Envio: aceites por destino: {contagens(estado.dados.envio?.aceitesPorDestino)} · recusas por destino: {contagens(estado.dados.envio?.recusasPorDestino)} ·
              descartes por motivo: {contagens(estado.dados.envio?.descartesPorMotivo)}
            </li>
            <li>
              Buffer da coleta: {estado.dados.envio?.bufferTamanho ?? 0} itens, o mais antigo com {estado.dados.envio?.bufferIdadeMaisAntigoSegundos ?? 0} s
            </li>
            <li>
              Base de transações: {estado.dados.baseDeTransacoes?.gravadosUltimaHora ?? 0} gravados e {estado.dados.baseDeTransacoes?.falhasUltimaHora ?? 0} falhas na última hora
            </li>
            <li>
              Instâncias: {estado.dados.instancias?.ativas ?? 0} ativas · {estado.dados.instancias?.paradas ?? 0} paradas
            </li>
          </ul>
          <h2>Alertas abertos</h2>
          {(estado.dados.alertasAbertos ?? []).length === 0 ? (
            <p className="vazio">Nenhum alerta aberto.</p>
          ) : (
            <ul className="alertas">
              {estado.dados.alertasAbertos!.map((a) => (
                <li key={`${a.tipo}-${a.abertoEm}`}>
                  <Semaforo cor={a.nivel === 'vermelho' ? 'vermelho' : a.nivel === 'amarelo' ? 'amarelo' : 'cinza'} palavra={a.nivel} />{' '}
                  {a.banco ?? 'Coletor'}: {a.detalhe} (desde {diaEHora(a.abertoEm)})
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

const ABAS = [
  { estado: 'em_quarentena', rotulo: 'Em quarentena', vazio: 'Nenhum fluxo em quarentena.' },
  { estado: 'bloqueado', rotulo: 'Bloqueados', vazio: 'Nenhum fluxo bloqueado.' },
] as const;

interface ResultadoDaReativacao {
  fluxoId: string;
  resultado: string;
}

/**
 * T31 — Fluxos com atenção (C-06). Com a ação "fazer" (Engenharia), "Reativar" por linha ou em lote, sempre com
 * motivo; o resultado aparece por fluxo (spec 006 do BFF).
 */
export function Fluxos({ perfil, podeReativar = false }: { perfil: PerfilDeTeste; podeReativar?: boolean }) {
  const [aba, setAba] = useState<(typeof ABAS)[number]>(ABAS[0]);
  const [filtros, setFiltros] = useState({ transmissora: '', familia: '' });
  const caminho = caminhoDosFluxos(aba.estado, filtros);
  const { estado, recarregar } = useBff<{ itens: Fluxo[]; proximoCursor?: string | null }>(perfil, caminho);
  const cadastro = useBff<{ itens: ItemDoColetor[] }>(perfil, '/v1/configuracao/itens?modulo=coletor');
  const [mais, setMais] = useState<{ caminho: string; itens: Fluxo[]; cursor: string | null } | null>(null);
  const [problemaDaLista, setProblemaDaLista] = useState<Problema | null>(null);
  const extras = mais?.caminho === caminho ? mais : null;
  const itens = estado.tipo === 'pronto' ? [...estado.dados.itens, ...(extras?.itens ?? [])] : [];
  const proximo = extras ? extras.cursor : estado.tipo === 'pronto' ? (estado.dados.proximoCursor ?? null) : null;

  const carregarMais = async () => {
    const resposta = await pedir<{ itens: Fluxo[]; proximoCursor?: string | null }>(perfil, caminhoDosFluxos(aba.estado, filtros, proximo));
    if (!resposta.ok) {
      setProblemaDaLista(resposta.problema);
      return;
    }
    setProblemaDaLista(null);
    setMais({ caminho, itens: [...(extras?.itens ?? []), ...resposta.dados.itens], cursor: resposta.dados.proximoCursor ?? null });
  };

  const filtrar = (novos: { transmissora: string; familia: string }) => {
    setFiltros(novos);
    setSelecionados([]);
  };
  const [selecionados, setSelecionados] = useState<string[]>([]);
  const [paraReativar, setParaReativar] = useState<string[] | null>(null);
  const [motivo, setMotivo] = useState('');
  const [problema, setProblema] = useState<Problema | null>(null);
  const [resultados, setResultados] = useState<ResultadoDaReativacao[] | null>(null);
  const [enviando, setEnviando] = useState(false);

  const trocarAba = (nova: (typeof ABAS)[number]) => {
    setAba(nova);
    setSelecionados([]);
  };

  const pedirReativacao = (fluxoIds: string[]) => {
    setParaReativar(fluxoIds);
    setMotivo('');
    setProblema(null);
  };

  const reativar = async () => {
    setEnviando(true);
    const resposta = await pedir<{ resultados: ResultadoDaReativacao[] }>(perfil, '/v1/coletor/fluxos/reativacoes', {
      metodo: 'POST',
      corpo: { fluxoIds: paraReativar, motivo: motivo.trim() },
    });
    setEnviando(false);
    if (!resposta.ok) {
      setProblema(resposta.problema);
      return;
    }
    setResultados(resposta.dados.resultados);
    setParaReativar(null);
    setSelecionados([]);
    setMais(null);
    await recarregar();
  };

  return (
    <section>
      <Topo titulo="Coletor › Fluxos com atenção" explicacao="Os fluxos da coleta em quarentena ou bloqueados, por transmissora e família." />
      <div className="abas" role="tablist">
        {ABAS.map((a) => (
          <button key={a.estado} type="button" role="tab" aria-selected={a.estado === aba.estado} onClick={() => trocarAba(a)}>
            {a.rotulo}
          </button>
        ))}
      </div>
      <div className="filtros">
        <label className="campo">
          Transmissora
          <select value={filtros.transmissora} onChange={(e) => filtrar({ ...filtros, transmissora: e.target.value })}>
            <option value="">Todas</option>
            {(cadastro.estado.tipo === 'pronto' ? transmissoras(cadastro.estado.dados.itens) : []).map((t) => (
              <option key={t.chave} value={t.chave.slice(PREFIXO_DA_TRANSMISSORA.length)}>
                {t.nome}
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          Família
          <select value={filtros.familia} onChange={(e) => filtrar({ ...filtros, familia: e.target.value })}>
            <option value="">Todas</option>
            {FAMILIAS.map((f) => (
              <option key={f.codigo} value={f.codigo}>
                {f.rotulo}
              </option>
            ))}
          </select>
        </label>
      </div>
      {resultados && (
        <div className="aviso neutro" role="status" aria-label="Resultado da reativação">
          <p>Resultado da reativação:</p>
          <ul>
            {resultados.map((r) => (
              <li key={r.fluxoId}>
                {r.fluxoId}: {fraseDaReativacao(r.resultado)}
              </li>
            ))}
          </ul>
        </div>
      )}
      {estado.tipo === 'carregando' && <Carregando />}
      {estado.tipo === 'erro' && <ProblemaNaTela problema={estado.problema} tentar={() => void recarregar()} />}
      {estado.tipo === 'pronto' && itens.length === 0 && <p className="vazio">{aba.vazio}</p>}
      {estado.tipo === 'pronto' && itens.length > 0 && (
        <>
          {podeReativar && (
            <div className="acoes">
              <button type="button" disabled={selecionados.length === 0} onClick={() => pedirReativacao(selecionados)}>
                Reativar selecionados ({selecionados.length})
              </button>
            </div>
          )}
          <table className="tabela" aria-label="Fluxos">
            <thead>
              <tr>
                {podeReativar && <th>Escolher</th>}
                <th>Transmissora</th>
                <th>Família</th>
                <th>consentId</th>
                <th>resourceId</th>
                <th>Falhas seguidas</th>
                <th>Último desfecho</th>
                <th>Última coleta (UTC)</th>
                {podeReativar && <th>Ações</th>}
              </tr>
            </thead>
            <tbody>
              {itens.map((f) => (
                <tr key={f.fluxoId}>
                  {podeReativar && (
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Escolher ${f.fluxoId}`}
                        checked={selecionados.includes(f.fluxoId)}
                        onChange={() => setSelecionados(alternar(selecionados, f.fluxoId))}
                      />
                    </td>
                  )}
                  <td>{f.transmissora}</td>
                  <td>{f.familia}</td>
                  <td>{f.consentId}</td>
                  <td>{f.resourceId}</td>
                  <td>{f.falhasSeguidas}</td>
                  <td>{f.ultimoDesfecho}</td>
                  <td>{f.ultimaColetaEm ?? '—'}</td>
                  {podeReativar && (
                    <td>
                      <button type="button" aria-label={`Reativar ${f.fluxoId}`} onClick={() => pedirReativacao([f.fluxoId])}>
                        Reativar
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {proximo && (
            <div className="acoes">
              <button type="button" onClick={() => void carregarMais()}>
                Mais fluxos
              </button>
            </div>
          )}
          {problemaDaLista && <ProblemaNaTela problema={problemaDaLista} />}
        </>
      )}
      {paraReativar && (
        <PainelLateral titulo="Reativar fluxos" role="dialog" fechar={() => setParaReativar(null)}>
          <h2>Reativar {paraReativar.length === 1 ? 'o fluxo' : `${paraReativar.length} fluxos`}</h2>
          <p className="explicacao">O Coletor só reativa o fluxo que ainda está em quarentena ou bloqueado.</p>
          <CampoDoMotivo motivo={motivo} mudar={setMotivo} />
          <div className="acoes">
            <button type="button" onClick={() => setParaReativar(null)}>
              Cancelar
            </button>
            <button type="button" disabled={conferirMotivo(motivo) !== null || enviando} onClick={() => void reativar()}>
              Reativar
            </button>
          </div>
          {problema && <Recusa problema={problema} />}
        </PainelLateral>
      )}
    </section>
  );
}

/** As telas que o BFF liberou e o portal ainda não desenha. */
export function NaoDisponivel({ titulo }: { titulo: string }) {
  return (
    <section>
      <Topo titulo={titulo} explicacao="Esta tela ainda não está disponível." />
    </section>
  );
}
