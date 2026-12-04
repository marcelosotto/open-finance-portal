import { useEffect, useState } from 'react';
import { pedir } from '../api/bff';
import type { Fluxo, Problema, ResumoDosFluxos, SaudeDoColetor as Saude } from '../api/tipos';
import { Carregando, PainelLateral, ProblemaNaTela, Semaforo, Topo, useBff } from '../componentes/Basicos';
import { DESFECHOS_DO_FILTRO, SITUACOES_DO_FLUXO, TIPOS_DE_COLETA, caminhoDaAgenda, dadosAte, desfecho, doTipo, falhasSeguidas, filtrosDaAgenda, frequencia, nomeDoFluxo, parametrosDaAgenda, proximaColeta, type FiltrosDaAgenda } from '../logica/agenda';
import { atraso, diaEHora, haQuanto, horaComSegundos, milhar, percentual } from '../logica/datas';
import { conferirMotivo } from '../logica/motivo';
import type { PerfilDeTeste } from '../logica/perfis';
import { FAMILIAS, PREFIXO_DA_TRANSMISSORA, caminhoDosFluxos, contagens, fraseDaReleitura, transmissoras, type ItemDoColetor } from '../logica/coletor';
import { SELOS, cartaoDaReleitura, cartoes, fraseDoTopo, linhasPorTransmissora } from '../logica/saude';
import { alternar, fraseDaReativacao } from '../logica/reativacao';
import { nivelDosErros, type NivelDosErros } from '../logica/erros';
import { ZoomDosErros } from './ErrosDaColeta';
import { GraficoDaColeta } from './GraficoDaColeta';
import { CampoDoMotivo, Recusa } from './Simulador';

/** As explicações dos títulos da tabela da T30, ao passar o mouse. */
const EXPLICACOES = {
  transmissora: 'O banco de onde o Coletor busca os dados. Clique no nome para ver os erros da coleta dele.',
  situacao: 'Em dia: nada atrasado. Atenção: algum fluxo atrasado ou taxa de erro alta. Parado: há fluxos ativos e nenhum em dia.',
  ativos: 'Fluxos que o Coletor está coletando (sem os desligados, em quarentena ou bloqueados).',
  emDia: 'Fluxos ativos cuja próxima coleta ainda não passou da hora.',
  atrasados: 'Fluxos ativos que já passaram da hora de coletar, e há quanto tempo espera o mais atrasado. Clique para ver a agenda.',
  ultimaColeta: 'Quando o Coletor coletou algum fluxo desta transmissora pela última vez.',
  ultimaHora: 'Coletas da última hora que deram certo e as que deram erro. Clique para ver os erros.',
};

/**
 * T30 — Saúde do Coletor (C-05, C-10), atualizada a cada 30 segundos. Junta a saúde e o resumo dos fluxos pelo
 * organisationId; sem o resumo, mostra só o que a saúde manda e esconde as colunas que dependem dele. O cartão das
 * coletas, a coluna "Na última hora" e o nome do banco abrem o zoom dos erros ali mesmo, com o nível no endereço.
 */
export function SaudeDoColetor({
  perfil,
  abrirAgenda,
  parametros = {},
  ir,
  verFluxos = false,
}: {
  perfil: PerfilDeTeste;
  abrirAgenda?: (parametros: Record<string, string>) => void;
  parametros?: Record<string, string>;
  ir?: (nivel: NivelDosErros | null) => void;
  verFluxos?: boolean;
}) {
  const nivel = ir ? nivelDosErros(parametros) : null;
  if (nivel && ir) {
    return <ZoomDosErros perfil={perfil} nivel={nivel} ir={ir} verFluxos={verFluxos} abrirAgenda={abrirAgenda} />;
  }
  return <PainelDaSaudeComDados perfil={perfil} abrirAgenda={abrirAgenda} abrirErros={ir ? (banco) => ir(banco ? { horas: 1, banco } : { horas: 1 }) : undefined} />;
}

function PainelDaSaudeComDados({ perfil, abrirAgenda, abrirErros }: { perfil: PerfilDeTeste; abrirAgenda?: (parametros: Record<string, string>) => void; abrirErros?: (banco?: string) => void }) {
  const { estado, recarregar } = useBff<Saude>(perfil, '/v1/coletor/saude', 30_000);
  const doResumo = useBff<ResumoDosFluxos>(perfil, '/v1/coletor/fluxos/resumo', 30_000);
  const resumo = doResumo.estado.tipo === 'pronto' ? doResumo.estado.dados : null;
  return (
    <section>
      <Topo
        titulo="Coletor › Saúde"
        explicacao="Se o Coletor está em dia com a coleta, por transmissora. Atualiza a cada 30 segundos."
        extra={
          estado.tipo === 'pronto' &&
          estado.dados.atualizadoEm && <span className="atualizado">atualizado às {horaComSegundos(estado.dados.atualizadoEm)} · a cada 30 s</span>
        }
      />
      {estado.tipo === 'carregando' && <Carregando />}
      {estado.tipo === 'erro' && <ProblemaNaTela problema={estado.problema} tentar={() => void recarregar()} />}
      {estado.tipo === 'pronto' && (
        <PainelDaSaude saude={estado.dados} resumo={resumo} resumoFaltando={doResumo.estado.tipo === 'erro'} abrirAgenda={abrirAgenda} abrirErros={abrirErros} grafico={<GraficoDaColeta perfil={perfil} horas={24} />} />
      )}
    </section>
  );
}

function PainelDaSaude({ saude, resumo, resumoFaltando, abrirAgenda, abrirErros, grafico }: { saude: Saude; resumo: ResumoDosFluxos | null; resumoFaltando: boolean; abrirAgenda?: (parametros: Record<string, string>) => void; abrirErros?: (banco?: string) => void; grafico?: JSX.Element }) {
  const agora = saude.atualizadoEm ?? new Date().toISOString();
  const linhas = linhasPorTransmissora(saude.transmissoras, resumo);
  const numeros = cartoes(linhas, resumo);
  const faixa = fraseDoTopo(saude, linhas, numeros);
  const lista = cartaoDaReleitura(saude.releitura, agora);
  const releitura = fraseDaReleitura(saude.releitura);
  const comResumo = resumo !== null;
  return (
    <>
      <p className={`faixa cor-fundo-${faixa.cor} borda-${faixa.cor}`} role="status" aria-label="Resumo da coleta">
        <Semaforo cor={faixa.cor} palavra="" /> {faixa.texto}
      </p>
      {resumoFaltando && <p className="nota">O resumo dos fluxos não veio: a tela mostra só o que a saúde do Coletor manda.</p>}
      <div className="cartoes">
        <article className="cartao" aria-label="Em dia">
          <h2>Em dia</h2>
          <p className="numero">{numeros.emDia === null ? '—' : milhar(numeros.emDia)}</p>
          <p className="nota">{numeros.ativos === null ? 'sem o resumo dos fluxos' : `de ${milhar(numeros.ativos)} fluxos ativos`}</p>
        </article>
        <article className={`cartao ${numeros.atrasados > 0 ? 'borda-amarelo' : ''}`} aria-label="Atrasados">
          <h2>Atrasados</h2>
          <p className="numero">{milhar(numeros.atrasados)}</p>
          <p className="nota">passaram da hora de coletar</p>
        </article>
        <article className="cartao" aria-label="Coletas na última hora">
          <h2>Coletas na última hora</h2>
          <p className="numero">{milhar(numeros.coletas)}</p>
          <p className="nota">
            {milhar(numeros.ok)} deram certo · {milhar(numeros.erro)} com erro
          </p>
          {abrirErros && (
            <button type="button" className="link" onClick={() => abrirErros()}>
              Ver os erros
            </button>
          )}
        </article>
        <article className={`cartao borda-${lista.cor} ${lista.cor === 'vermelho' ? 'cor-fundo-vermelho' : ''}`} aria-label="Lista de consentimentos">
          <h2>Lista de consentimentos</h2>
          <p className={`numero-texto ${lista.cor === 'vermelho' ? 'cor-vermelho' : ''}`}>{lista.principal}</p>
          <p className="nota">{lista.detalhe}</p>
        </article>
      </div>
      {grafico}
      <table className="tabela" aria-label="Transmissoras">
        <thead>
          <tr>
            <th scope="col" title={EXPLICACOES.transmissora}>
              Transmissora
            </th>
            <th scope="col" title={EXPLICACOES.situacao}>
              Situação
            </th>
            {comResumo && (
              <th scope="col" title={EXPLICACOES.ativos}>
                Fluxos ativos
              </th>
            )}
            {comResumo && (
              <th scope="col" title={EXPLICACOES.emDia}>
                Em dia
              </th>
            )}
            <th scope="col" title={EXPLICACOES.atrasados}>
              Atrasados
            </th>
            {comResumo && (
              <th scope="col" title={EXPLICACOES.ultimaColeta}>
                Última coleta
              </th>
            )}
            <th scope="col" title={EXPLICACOES.ultimaHora}>
              Na última hora
            </th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.organisationId ?? l.nome}>
              <th scope="row">
                {abrirErros && l.organisationId ? (
                  <button type="button" className="link" title={`Ver os erros da coleta no ${l.nome}`} onClick={() => abrirErros(l.organisationId!)}>
                    {l.nome}
                  </button>
                ) : abrirAgenda && l.organisationId ? (
                  <button type="button" className="link" onClick={() => abrirAgenda({ transmissora: l.organisationId! })}>
                    {l.nome}
                  </button>
                ) : (
                  l.nome
                )}
              </th>
              <td>
                <Semaforo cor={SELOS[l.situacao].cor} palavra={SELOS[l.situacao].palavra} />
              </td>
              {comResumo && <td>{l.ativos === null ? '—' : milhar(l.ativos)}</td>}
              {comResumo && <td>{l.emDia === null ? '—' : milhar(l.emDia)}</td>}
              <td>
                {l.vencidos > 0 && abrirAgenda && l.organisationId ? (
                  <button type="button" className="link" aria-label={`Agenda dos atrasados do ${l.nome}`} onClick={() => abrirAgenda({ transmissora: l.organisationId!, atrasados: '1' })}>
                    {`${milhar(l.vencidos)} · ${atraso(l.atrasoMinutos)}`}
                  </button>
                ) : l.vencidos > 0 ? (
                  `${milhar(l.vencidos)} · ${atraso(l.atrasoMinutos)}`
                ) : (
                  '0'
                )}
              </td>
              {comResumo && <td>{l.ultimaColetaEm ? haQuanto(l.ultimaColetaEm, agora) : '—'}</td>}
              <td>
                {l.ultimaHora && abrirErros && l.organisationId ? (
                  <button type="button" className="link" aria-label={`Erros da última hora no ${l.nome}`} onClick={() => abrirErros(l.organisationId!)}>
                    {`${milhar(l.ultimaHora.ok)} ok · ${milhar(l.ultimaHora.erro)} ${l.ultimaHora.erro === 1 ? 'erro' : 'erros'}`}
                  </button>
                ) : l.ultimaHora ? (
                  `${milhar(l.ultimaHora.ok)} ok · ${milhar(l.ultimaHora.erro)} ${l.ultimaHora.erro === 1 ? 'erro' : 'erros'}`
                ) : (
                  '—'
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {linhas.length === 0 && <p className="vazio">Nenhuma transmissora na saúde do Coletor.</p>}
      <details className="detalhes-tecnicos">
        <summary>Detalhes técnicos</summary>
        <table className="tabela" aria-label="Detalhes por transmissora">
          <thead>
            <tr>
              <th>Transmissora</th>
              <th>Semáforo</th>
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
            {saude.transmissoras.map((t) => (
              <tr key={t.organisationId ?? t.nome}>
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
            Semáforo geral: <Semaforo cor={saude.semaforo} /> {saude.motivo ?? '—'}
          </li>
          {releitura && (
            <li className={`releitura releitura-${releitura.cor}`} role="status" aria-label="Releitura da lista de consentimentos">
              {releitura.texto}
            </li>
          )}
          <li>
            Captura: chamadas por resultado: {contagens(saude.captura?.chamadasPorResultado)}. Registros por papel, URLs fora do catálogo e versões da
            biblioteca: o Coletor ainda não informa.
          </li>
          <li>
            Envio: aceites por destino: {contagens(saude.envio?.aceitesPorDestino)} · recusas por destino: {contagens(saude.envio?.recusasPorDestino)} ·
            descartes por motivo: {contagens(saude.envio?.descartesPorMotivo)}
          </li>
          <li>
            Buffer da coleta: {saude.envio?.bufferTamanho ?? 0} itens, o mais antigo com {saude.envio?.bufferIdadeMaisAntigoSegundos ?? 0} s
          </li>
          <li>
            Base de transações: {saude.baseDeTransacoes?.gravadosUltimaHora ?? 0} gravados e {saude.baseDeTransacoes?.falhasUltimaHora ?? 0} falhas na última hora
          </li>
          <li>
            Instâncias: {saude.instancias?.ativas ?? 0} ativas · {saude.instancias?.paradas ?? 0} paradas
          </li>
        </ul>
      </details>
      <h2>Alertas abertos</h2>
      {(saude.alertasAbertos ?? []).length === 0 ? (
        <p className="vazio">Nenhum alerta aberto.</p>
      ) : (
        <ul className="alertas">
          {saude.alertasAbertos!.map((a) => (
            <li key={`${a.tipo}-${a.abertoEm}`}>
              <Semaforo cor={a.nivel === 'vermelho' ? 'vermelho' : a.nivel === 'amarelo' ? 'amarelo' : 'cinza'} palavra={a.nivel} /> {a.banco ?? 'Coletor'}: {a.detalhe} (desde{' '}
              {diaEHora(a.abertoEm)})
            </li>
          ))}
        </ul>
      )}
    </>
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

/**
 * T34 — Agenda da coleta: o que o Coletor coleta de cada consentimento, quando coletou e quando coleta de novo,
 * sempre ordenada pela próxima coleta. Os filtros ficam no endereço (#T34?transmissora=…&desfecho=com_falha), e a T30
 * abre a agenda já filtrada.
 */
export function AgendaDaColeta({ perfil, parametros = {}, mudarEndereco }: { perfil: PerfilDeTeste; parametros?: Record<string, string>; mudarEndereco?: (parametros: Record<string, string>) => void }) {
  const [filtros, setFiltros] = useState<FiltrosDaAgenda>(() => filtrosDaAgenda(parametros));
  const [texto, setTexto] = useState(filtros.busca);
  // Voltar no navegador ou colar um link muda o endereço: os filtros seguem, sem pedir de novo o que já está na tela.
  const doEndereco = JSON.stringify(filtrosDaAgenda(parametros));
  useEffect(() => {
    const lidos = JSON.parse(doEndereco) as FiltrosDaAgenda;
    setFiltros((atuais) => (JSON.stringify(atuais) === doEndereco ? atuais : lidos));
    setTexto(lidos.busca);
  }, [doEndereco]);
  const caminho = caminhoDaAgenda(filtros);
  const { estado, recarregar } = useBff<{ itens: Fluxo[]; proximoCursor?: string | null }>(perfil, caminho);
  const resumo = useBff<ResumoDosFluxos>(perfil, '/v1/coletor/fluxos/resumo');
  const [mais, setMais] = useState<{ caminho: string; itens: Fluxo[]; cursor: string | null } | null>(null);
  const [problemaDaLista, setProblemaDaLista] = useState<Problema | null>(null);
  const extras = mais?.caminho === caminho ? mais : null;
  const itens = estado.tipo === 'pronto' ? doTipo([...estado.dados.itens, ...(extras?.itens ?? [])], filtros.tipo) : [];
  const proximo = extras ? extras.cursor : estado.tipo === 'pronto' ? (estado.dados.proximoCursor ?? null) : null;

  const opcoes = resumo.estado.tipo === 'pronto' ? resumo.estado.dados.itens.map((t) => ({ id: t.organisationId, nome: t.nome })) : [];
  if (filtros.transmissora && !opcoes.some((o) => o.id === filtros.transmissora)) {
    opcoes.push({ id: filtros.transmissora, nome: filtros.transmissora });
  }

  const filtrar = (novos: Partial<FiltrosDaAgenda>) => {
    const todos = { ...filtros, ...novos };
    setFiltros(todos);
    setProblemaDaLista(null);
    mudarEndereco?.(parametrosDaAgenda(todos));
  };

  const carregarMais = async () => {
    const resposta = await pedir<{ itens: Fluxo[]; proximoCursor?: string | null }>(perfil, caminhoDaAgenda(filtros, proximo));
    if (!resposta.ok) {
      setProblemaDaLista(resposta.problema);
      return;
    }
    setProblemaDaLista(null);
    setMais({ caminho, itens: [...(extras?.itens ?? []), ...resposta.dados.itens], cursor: resposta.dados.proximoCursor ?? null });
  };

  return (
    <section>
      <Topo titulo="Coletor › Agenda da coleta" explicacao="O que o Coletor coleta de cada consentimento, quando coletou e quando coleta de novo." />
      <div className="filtros">
        <label className="campo">
          Transmissora
          <select value={filtros.transmissora} onChange={(e) => filtrar({ transmissora: e.target.value })}>
            <option value="">Todas</option>
            {opcoes.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nome}
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          Tipo de coleta
          <select value={filtros.tipo} onChange={(e) => filtrar({ tipo: e.target.value })}>
            <option value="">Todos</option>
            {TIPOS_DE_COLETA.map((t) => (
              <option key={`${t.familia}:${t.fluxo}`} value={`${t.familia}:${t.fluxo}`}>
                {t.rotulo}
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          Situação
          <select value={filtros.estado} onChange={(e) => filtrar({ estado: e.target.value })}>
            <option value="">Todas</option>
            {SITUACOES_DO_FLUXO.map((s) => (
              <option key={s.estado} value={s.estado}>
                {s.rotulo}
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          Último desfecho
          <select value={filtros.desfecho} onChange={(e) => filtrar({ desfecho: e.target.value })}>
            <option value="">Todos</option>
            {DESFECHOS_DO_FILTRO.map((d) => (
              <option key={d.valor} value={d.valor}>
                {d.rotulo}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="alternar" aria-pressed={filtros.atrasados} onClick={() => filtrar({ atrasados: !filtros.atrasados })}>
          Só atrasados
        </button>
        <form
          className="busca-em-linha"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            filtrar({ busca: texto });
          }}
        >
          <label className="campo">
            Consentimento ou recurso
            <input value={texto} placeholder="urn:… ou resourceId" onChange={(e) => setTexto(e.target.value)} />
          </label>
          <button type="submit">Buscar</button>
        </form>
      </div>
      {estado.tipo === 'carregando' && <Carregando />}
      {estado.tipo === 'erro' && <ProblemaNaTela problema={estado.problema} tentar={() => void recarregar()} />}
      {estado.tipo === 'pronto' && itens.length === 0 && <p className="vazio">Nenhum fluxo com esses filtros.</p>}
      {estado.tipo === 'pronto' && itens.length > 0 && (
        <table className="tabela" aria-label="Agenda da coleta">
          <thead>
            <tr>
              <th scope="col">Transmissora</th>
              <th scope="col">O que coleta</th>
              <th scope="col">Frequência</th>
              <th scope="col">Última coleta</th>
              <th scope="col">Próxima coleta</th>
              <th scope="col">Dados até</th>
            </tr>
          </thead>
          <tbody>
            {itens.map((f) => {
              const ultimo = desfecho(f.ultimoDesfecho);
              const falhas = falhasSeguidas(f.falhasSeguidas);
              const proxima = proximaColeta(f);
              return (
                <tr key={f.fluxoId}>
                  <td>
                    {f.transmissora || '—'}
                    <small className="miudo">{f.consentId || '—'}</small>
                  </td>
                  <td>
                    {nomeDoFluxo(f.familia, f.fluxo)}
                    <small className="miudo">{f.resourceId || '—'}</small>
                  </td>
                  <td>{frequencia(f.periodicidade)}</td>
                  <td>
                    {f.ultimaColetaEm ? diaEHora(f.ultimaColetaEm) : '—'}
                    {f.ultimoDesfecho && <span className={`linha-de-baixo cor-${ultimo.cor}`}>{ultimo.texto}</span>}
                    {falhas && <small className="miudo">{falhas}</small>}
                  </td>
                  <td>
                    {proxima.quando}
                    {proxima.notas.map((n) => (
                      <span key={n.texto} className={`linha-de-baixo cor-${n.cor}`}>
                        {n.texto}
                      </span>
                    ))}
                  </td>
                  <td>{dadosAte(f.dataCoberta)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {estado.tipo === 'pronto' && (
        <div className="paginacao">
          <span className="nota">Mostrando {milhar(itens.length)} {itens.length === 1 ? 'fluxo' : 'fluxos'} · ordenados pela próxima coleta</span>
          {proximo && (
            <button type="button" onClick={() => void carregarMais()}>
              Carregar mais
            </button>
          )}
        </div>
      )}
      {problemaDaLista && <ProblemaNaTela problema={problemaDaLista} />}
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
