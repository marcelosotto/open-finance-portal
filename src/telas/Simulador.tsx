import { useState } from 'react';
import { pedir } from '../api/bff';
import type { Problema } from '../api/tipos';
import { Carregando, ProblemaNaTela, Topo, useBff } from '../componentes/Basicos';
import { diaEHora } from '../logica/datas';
import { cabecalhoDoMotivo, conferirMotivo } from '../logica/motivo';
import type { PerfilDeTeste } from '../logica/perfis';

interface BancoSimulado {
  endereco: string;
  nome: string;
  perfil: string;
  situacao: string;
  anomaliasLigadas?: string[];
}

interface ItemDoBanco {
  versao: string;
  valor: { nome: string; perfil: string; situacao: string; anomaliasLigadas: string[] };
}

type Props = { perfil: PerfilDeTeste; podeAlterar: boolean; abrir: (codigo: string) => void };

const ITEM = '/v1/configuracao/itens/simulador.instituicoes.';

/**
 * Lê o item (com a versão) e manda a mudança com If-Match e X-Motivo (RN31, RN35, spec 004 do BFF).
 * Devolve nulo se aplicou, ou o problema do BFF.
 */
async function mudarBanco(perfil: PerfilDeTeste, endereco: string, valor: Partial<ItemDoBanco['valor']>, motivo: string): Promise<Problema | null> {
  const lido = await pedir<ItemDoBanco>(perfil, ITEM + endereco);
  if (!lido.ok) {
    return lido.problema;
  }
  const mudanca = await pedir(perfil, ITEM + endereco, {
    metodo: 'PUT',
    corpo: { valor },
    cabecalhos: { 'If-Match': lido.etag ?? lido.dados.versao, 'X-Motivo': cabecalhoDoMotivo(motivo) },
  });
  return mudanca.ok ? null : mudanca.problema;
}

/** O motivo da mudança, obrigatório (RN35); o "Salvar" só liga com ele. */
export function CampoDoMotivo({ motivo, mudar }: { motivo: string; mudar: (m: string) => void }) {
  const erro = conferirMotivo(motivo);
  return (
    <>
      <label className="campo">
        Motivo da mudança
        <textarea value={motivo} onChange={(e) => mudar(e.target.value)} rows={2} maxLength={1000} />
      </label>
      {motivo.length > 0 && erro && <span className="erro-do-campo">{erro}</span>}
    </>
  );
}

/** Depois de mudar: o que fazer para ver a coleta reagir (spec 002, clarificações). */
function Aplicada({ abrir }: { abrir: (codigo: string) => void }) {
  return (
    <div className="aviso neutro" role="status">
      <p>Mudança aplicada. A coleta reage nos próximos minutos.</p>
      <div className="acoes">
        <button type="button" onClick={() => abrir('T00')}>
          Ver a situação da plataforma
        </button>
        <button type="button" onClick={() => abrir('T30')}>
          Ver a saúde do Coletor
        </button>
      </div>
    </div>
  );
}

/** O erro embaixo do formulário, que continua aberto: a frase, a mensagem do módulo e os campos apontados. */
export function Recusa({ problema }: { problema: Problema }) {
  return (
    <div className="aviso erro" role="alert">
      <p>{problema.title}</p>
      {problema.detail && <p>{problema.detail}</p>}
      {(problema.errors ?? []).length > 0 && (
        <ul>
          {problema.errors!.map((e) => (
            <li key={e.campo}>{e.mensagem}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** T40 — Bancos simulados: a lista e o painel "Mudar" com o perfil de comportamento. */
export function BancosSimulados({ perfil, podeAlterar, abrir }: Props) {
  const bancos = useBff<{ itens: BancoSimulado[] }>(perfil, '/v1/simulador/bancos');
  const perfis = useBff<{ comportamento: { nome: string }[] }>(perfil, '/v1/simulador/perfis');
  const [editando, setEditando] = useState<BancoSimulado | null>(null);
  const [novoPerfil, setNovoPerfil] = useState('');
  const [motivo, setMotivo] = useState('');
  const [problema, setProblema] = useState<Problema | null>(null);
  const [aplicada, setAplicada] = useState(false);
  const [salvando, setSalvando] = useState(false);

  const abrirPainel = (b: BancoSimulado) => {
    setEditando(b);
    setNovoPerfil(b.perfil);
    setMotivo('');
    setProblema(null);
    setAplicada(false);
  };

  const salvar = async () => {
    setSalvando(true);
    const recusa = await mudarBanco(perfil, editando!.endereco, { perfil: novoPerfil }, motivo);
    setSalvando(false);
    setProblema(recusa);
    if (!recusa) {
      setAplicada(true);
      setEditando(null);
      await bancos.recarregar();
    }
  };

  return (
    <section>
      <Topo titulo="Simulador › Bancos simulados" explicacao="Os bancos que o Simulador imita fora de produção e o comportamento de cada um." />
      {aplicada && <Aplicada abrir={abrir} />}
      {bancos.estado.tipo === 'carregando' && <Carregando />}
      {bancos.estado.tipo === 'erro' && <ProblemaNaTela problema={bancos.estado.problema} tentar={() => void bancos.recarregar()} />}
      {bancos.estado.tipo === 'pronto' && (
        <table className="tabela" aria-label="Bancos simulados">
          <thead>
            <tr>
              <th>Banco</th>
              <th>Perfil</th>
              <th>Situação</th>
              <th>Anomalias ligadas</th>
              {podeAlterar && <th>Ações</th>}
            </tr>
          </thead>
          <tbody>
            {bancos.estado.dados.itens.map((b) => (
              <tr key={b.endereco}>
                <th scope="row">{b.nome}</th>
                <td>{b.perfil}</td>
                <td>{b.situacao}</td>
                <td>{(b.anomaliasLigadas ?? []).join(', ') || '—'}</td>
                {podeAlterar && (
                  <td>
                    <button type="button" onClick={() => abrirPainel(b)} aria-label={`Mudar ${b.nome}`}>
                      Mudar
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {editando && (
        <aside className="formulario painel" aria-label={`Mudar ${editando.nome}`}>
          <h2>Mudar {editando.nome}</h2>
          <label className="campo">
            Perfil de comportamento
            <select value={novoPerfil} onChange={(e) => setNovoPerfil(e.target.value)}>
              {(perfis.estado.tipo === 'pronto' ? perfis.estado.dados.comportamento : [{ nome: editando.perfil }]).map((p) => (
                <option key={p.nome} value={p.nome}>
                  {p.nome}
                </option>
              ))}
            </select>
          </label>
          <CampoDoMotivo motivo={motivo} mudar={setMotivo} />
          <div className="acoes">
            <button type="button" disabled={conferirMotivo(motivo) !== null || salvando} onClick={() => void salvar()}>
              Salvar
            </button>
            <button type="button" onClick={() => setEditando(null)}>
              Cancelar
            </button>
          </div>
          {problema && <Recusa problema={problema} />}
        </aside>
      )}
    </section>
  );
}

/** T41 — Perfis do Simulador: comportamento (leitura) e massa. */
export function PerfisDoSimulador({ perfil }: { perfil: PerfilDeTeste }) {
  const { estado, recarregar } = useBff<{ comportamento: { nome: string }[]; massa: { nome: string }[] }>(perfil, '/v1/simulador/perfis');
  return (
    <section>
      <Topo titulo="Simulador › Perfis" explicacao="Os perfis de comportamento dos bancos simulados e os perfis de dados da massa fictícia." />
      {estado.tipo === 'carregando' && <Carregando />}
      {estado.tipo === 'erro' && <ProblemaNaTela problema={estado.problema} tentar={() => void recarregar()} />}
      {estado.tipo === 'pronto' && (
        <div className="blocos">
          <article className="bloco" aria-label="Perfis de comportamento">
            <h2>Comportamento</h2>
            <ul>{estado.dados.comportamento.map((p) => <li key={p.nome}>{p.nome}</li>)}</ul>
          </article>
          <article className="bloco" aria-label="Perfis de massa">
            <h2>Massa</h2>
            <ul>{estado.dados.massa.map((p) => <li key={p.nome}>{p.nome}</li>)}</ul>
          </article>
        </div>
      )}
    </section>
  );
}

interface Cenarios {
  regras: unknown[];
  pacotes: unknown[];
  anomalias: { banco: string; nome: string; anomaliasLigadas: string[] }[];
  catalogoDeAnomalias?: { nome: string; descricao?: string }[];
}

/** T42 — Cenários e anomalias: liga e desliga as anomalias de cada banco, com motivo. */
export function CenariosDoSimulador({ perfil, podeAlterar, abrir }: Props) {
  const { estado, recarregar } = useBff<Cenarios>(perfil, '/v1/simulador/cenarios');
  const [banco, setBanco] = useState<string | null>(null);
  const [marcadas, setMarcadas] = useState<string[]>([]);
  const [motivo, setMotivo] = useState('');
  const [problema, setProblema] = useState<Problema | null>(null);
  const [aplicada, setAplicada] = useState(false);

  const escolher = (endereco: string, ligadas: string[]) => {
    setBanco(endereco);
    setMarcadas(ligadas);
    setMotivo('');
    setProblema(null);
    setAplicada(false);
  };

  const salvar = async () => {
    const recusa = await mudarBanco(perfil, banco!, { anomaliasLigadas: marcadas }, motivo);
    setProblema(recusa);
    if (!recusa) {
      setAplicada(true);
      setBanco(null);
      await recarregar();
    }
  };

  return (
    <section>
      <Topo titulo="Simulador › Cenários e anomalias" explicacao="As anomalias que cada banco simulado tem ligadas, as regras de cenário e os pacotes." />
      {aplicada && <Aplicada abrir={abrir} />}
      {estado.tipo === 'carregando' && <Carregando />}
      {estado.tipo === 'erro' && <ProblemaNaTela problema={estado.problema} tentar={() => void recarregar()} />}
      {estado.tipo === 'pronto' && (
        <>
          <p className="nota">
            {estado.dados.regras.length} regras de cenário e {estado.dados.pacotes.length} pacotes.
          </p>
          <table className="tabela" aria-label="Anomalias por banco">
            <tbody>
              {estado.dados.anomalias.map((a) => (
                <tr key={a.banco}>
                  <th scope="row">{a.nome}</th>
                  <td>{a.anomaliasLigadas.join(', ') || 'Nenhuma anomalia ligada.'}</td>
                  {podeAlterar && (
                    <td>
                      <button type="button" aria-label={`Anomalias de ${a.nome}`} onClick={() => escolher(a.banco, a.anomaliasLigadas)}>
                        Mudar
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {banco && (
            <aside className="formulario painel" aria-label="Anomalias do banco">
              <fieldset>
                <legend>Anomalias ligadas</legend>
                {(estado.dados.catalogoDeAnomalias ?? []).map((c) => (
                  <label key={c.nome} className="opcao" title={c.descricao}>
                    <input
                      type="checkbox"
                      checked={marcadas.includes(c.nome)}
                      onChange={(e) => setMarcadas(e.target.checked ? [...marcadas, c.nome] : marcadas.filter((m) => m !== c.nome))}
                    />
                    {c.nome}
                  </label>
                ))}
              </fieldset>
              <CampoDoMotivo motivo={motivo} mudar={setMotivo} />
              <div className="acoes">
                <button type="button" disabled={conferirMotivo(motivo) !== null} onClick={() => void salvar()}>
                  Salvar
                </button>
                <button type="button" onClick={() => setBanco(null)}>
                  Cancelar
                </button>
              </div>
              {problema && <Recusa problema={problema} />}
            </aside>
          )}
        </>
      )}
    </section>
  );
}

interface Registro {
  id: string;
  em: string;
  usuario: string;
  chave: string;
  antes: unknown;
  depois: unknown;
  motivo: string;
  resultado: string;
}

/** T53 — Auditoria: quem mudou o quê, quando, antes, depois e motivo (RN36). */
export function Auditoria({ perfil }: { perfil: PerfilDeTeste }) {
  const { estado, recarregar } = useBff<{ itens: Registro[] }>(perfil, '/v1/configuracao/auditoria?limite=100');
  return (
    <section>
      <Topo titulo="Configuração › Auditoria" explicacao="Quem mudou o quê, quando, o antes, o depois e o motivo. Nada aqui pode ser alterado." />
      {estado.tipo === 'carregando' && <Carregando />}
      {estado.tipo === 'erro' && <ProblemaNaTela problema={estado.problema} tentar={() => void recarregar()} />}
      {estado.tipo === 'pronto' && estado.dados.itens.length === 0 && <p className="vazio">Nenhuma mudança registrada.</p>}
      {estado.tipo === 'pronto' && estado.dados.itens.length > 0 && (
        <table className="tabela" aria-label="Auditoria">
          <thead>
            <tr>
              <th>Quando</th>
              <th>Quem</th>
              <th>Item</th>
              <th>Antes</th>
              <th>Depois</th>
              <th>Motivo</th>
              <th>Resultado</th>
            </tr>
          </thead>
          <tbody>
            {estado.dados.itens.map((r) => (
              <tr key={r.id}>
                <td>{diaEHora(r.em)}</td>
                <td>{r.usuario}</td>
                <td>{r.chave}</td>
                <td>
                  <code>{JSON.stringify(r.antes)}</code>
                </td>
                <td>
                  <code>{JSON.stringify(r.depois)}</code>
                </td>
                <td>{r.motivo}</td>
                <td>{r.resultado === 'aplicada' ? 'Aplicada' : 'Recusada pelo módulo'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
