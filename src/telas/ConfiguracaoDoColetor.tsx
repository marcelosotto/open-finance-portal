import { useState } from 'react';
import { pedir } from '../api/bff';
import type { Problema } from '../api/tipos';
import { Carregando, PainelLateral, ProblemaNaTela, Topo, useBff } from '../componentes/Basicos';
import {
  diferencas,
  METODOS,
  PREFIXO_DA_TRANSMISSORA,
  abreviar,
  converter,
  fluxo,
  mostrar,
  organisationIdValido,
  paraTexto,
  regra,
  rotulo,
  secoes,
  tipoDoCampo,
  transmissoras,
  type ItemDoColetor,
} from '../logica/coletor';
import { diaEHora } from '../logica/datas';
import { cabecalhoDoMotivo, conferirMotivo } from '../logica/motivo';
import type { PerfilDeTeste } from '../logica/perfis';
import { CampoDoMotivo, Recusa } from './Simulador';

type Props = { perfil: PerfilDeTeste; podeAlterar: boolean };

const CATALOGO = '/v1/configuracao/itens?modulo=coletor';
const ITEM = '/v1/configuracao/itens/';

/** Manda a mudança com a versão lida (If-Match) e o motivo (RN31, RN35). Nulo se aplicou; senão, o problema. */
async function salvarItem(perfil: PerfilDeTeste, chave: string, versao: string | null, valor: Record<string, unknown>, motivo: string): Promise<Problema | null> {
  const resposta = await pedir(perfil, ITEM + chave, {
    metodo: 'PUT',
    corpo: { valor },
    cabecalhos: { 'If-Match': versao ?? '', 'X-Motivo': cabecalhoDoMotivo(motivo) },
  });
  return resposta.ok ? null : resposta.problema;
}

function UltimaMudanca({ item }: { item: ItemDoColetor }) {
  const m = item.ultimaMudanca;
  return (
    <p className="explicacao">
      versão {item.versao ?? '—'}
      {m ? ` · última mudança: ${m.usuario}, ${diaEHora(m.em)} · ${m.motivo}` : ' · sem mudança pelo portal'}
    </p>
  );
}

/** Um campo do formulário da seção, no tipo certo (T32: número, caixas de marcar; texto só onde não há lista). */
function Campo({ campo, valor, original, mudar }: { campo: string; valor: unknown; original: unknown; mudar: (v: unknown) => void }) {
  // O tipo vem do valor lido: um número apagado no meio da edição continua campo de número.
  const tipo = tipoDoCampo(campo, original);
  if (tipo === 'marcar') {
    return (
      <label className="campo">
        <input type="checkbox" checked={valor === true} onChange={(e) => mudar(e.target.checked)} /> {rotulo(campo)}
      </label>
    );
  }
  if (tipo === 'metodos') {
    const marcados = (valor as string[]) ?? [];
    return (
      <fieldset className="campo">
        <legend>{rotulo(campo)}</legend>
        {METODOS.map((m) => (
          <label key={m}>
            <input
              type="checkbox"
              checked={marcados.includes(m)}
              onChange={(e) => mudar(e.target.checked ? [...marcados, m] : marcados.filter((x) => x !== m))}
            />{' '}
            {m}
          </label>
        ))}
      </fieldset>
    );
  }
  if (tipo === 'fluxos') {
    const ligados = valor as { familia: string; fluxo: string; periodicidade: string; desligado?: boolean }[];
    return (
      <fieldset className="campo">
        <legend>{rotulo(campo)}</legend>
        {ligados.map((f, i) => (
          <label key={fluxo(f)}>
            <input
              type="checkbox"
              checked={!f.desligado}
              onChange={(e) => mudar(ligados.map((x, j) => (j === i ? { ...x, desligado: !e.target.checked } : x)))}
            />{' '}
            {fluxo(f)}
          </label>
        ))}
      </fieldset>
    );
  }
  return (
    <label className="campo">
      {rotulo(campo)}
      <input
        type={tipo === 'numero' ? 'number' : 'text'}
        step="any"
        value={paraTexto(valor)}
        onChange={(e) => mudar(converter(tipo, e.target.value))}
      />
      {regra(campo) && <span className="explicacao">{regra(campo)}</span>}
    </label>
  );
}

/** Tira dos fluxos os que foram desmarcados antes de mandar. */
function valorParaMandar(valor: Record<string, unknown>): Record<string, unknown> {
  const ligados = valor.ligados as { desligado?: boolean }[] | undefined;
  return ligados ? { ...valor, ligados: ligados.filter((f) => !f.desligado).map(({ desligado: _d, ...f }) => f) } : valor;
}

interface RegistroDoItem {
  id: string;
  em: string;
  usuario: string;
  motivo: string;
  resultado: string;
}

/** O histórico do item: as mudanças registradas na auditoria do BFF, da mais nova para a mais velha (RN36). */
function Historico({ perfil, chave }: { perfil: PerfilDeTeste; chave: string }) {
  const { estado, recarregar } = useBff<{ itens: RegistroDoItem[] }>(perfil, `/v1/configuracao/auditoria?chave=${encodeURIComponent(chave)}&limite=20`);
  if (estado.tipo === 'carregando') {
    return <Carregando />;
  }
  if (estado.tipo === 'erro') {
    return <ProblemaNaTela problema={estado.problema} tentar={() => void recarregar()} />;
  }
  return estado.dados.itens.length === 0 ? (
    <p className="vazio">Nenhuma mudança pelo portal.</p>
  ) : (
    <ul className="historico" aria-label={`Histórico de ${chave}`}>
      {estado.dados.itens.map((r) => (
        <li key={r.id}>
          {diaEHora(r.em)} · {r.usuario} · {r.motivo} · {r.resultado === 'aplicada' ? 'aplicada' : 'recusada pelo módulo'}
        </li>
      ))}
    </ul>
  );
}

/** "Ver antes e depois": o que muda, lado a lado, antes de salvar (T32). */
function AntesEDepois({ antes, depois }: { antes: Record<string, unknown>; depois: Record<string, unknown> }) {
  const lista = diferencas(antes, depois);
  return lista.length === 0 ? (
    <p className="vazio">Nada mudou ainda.</p>
  ) : (
    <table className="tabela" aria-label="Antes e depois">
      <thead>
        <tr>
          <th>Item</th>
          <th>Antes</th>
          <th>Depois</th>
        </tr>
      </thead>
      <tbody>
        {lista.map((d) => (
          <tr key={d.campo}>
            <th scope="row">{rotulo(d.campo)}</th>
            <td>{d.antes}</td>
            <td>{d.depois}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Uma seção da T32: abre em leitura; "Editar" abre o formulário com motivo, "Cancelar" e "Salvar". */
function Secao({ perfil, item, podeAlterar, recarregar }: { perfil: PerfilDeTeste; item: ItemDoColetor; podeAlterar: boolean; recarregar: () => Promise<void> }) {
  const [rascunho, setRascunho] = useState<Record<string, unknown> | null>(null);
  const [motivo, setMotivo] = useState('');
  const [problema, setProblema] = useState<Problema | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [verHistorico, setVerHistorico] = useState(false);
  const [verDiferencas, setVerDiferencas] = useState(false);
  const valor = item.valor ?? {};

  const salvar = async () => {
    setSalvando(true);
    const recusa = await salvarItem(perfil, item.chave, item.versao, valorParaMandar(rascunho!), motivo);
    setSalvando(false);
    setProblema(recusa);
    if (!recusa) {
      setRascunho(null);
      await recarregar();
    }
  };

  return (
    <section className="cartao" aria-label={item.nome ?? item.chave}>
      <h2>{item.nome}</h2>
      <UltimaMudanca item={item} />
      {!rascunho && (
        <>
          <table className="tabela" aria-label={`Valores de ${item.nome}`}>
            <thead>
              <tr>
                <th>Item</th>
                <th>Valor atual</th>
                <th>Regra</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(valor).map(([campo, v]) => (
                <tr key={campo}>
                  <th scope="row">{rotulo(campo)}</th>
                  <td>{mostrar(v)}</td>
                  <td>{regra(campo)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="acoes">
            <button type="button" aria-label={`Histórico de ${item.nome}`} aria-expanded={verHistorico} onClick={() => setVerHistorico(!verHistorico)}>
              Histórico
            </button>
            {podeAlterar && (
              <button
                type="button"
                aria-label={`Editar ${item.nome}`}
                onClick={() => {
                  setRascunho(structuredClone(valor));
                  setMotivo('');
                  setProblema(null);
                  setVerDiferencas(false);
                }}
              >
                Editar
              </button>
            )}
          </div>
          {verHistorico && <Historico perfil={perfil} chave={item.chave} />}
        </>
      )}
      {rascunho && (
        <div className="formulario" role="form" aria-label={`Editar ${item.nome}`}>
          {Object.entries(rascunho).map(([campo, v]) => (
            <Campo key={campo} campo={campo} valor={v} original={valor[campo]} mudar={(novo) => setRascunho({ ...rascunho, [campo]: novo })} />
          ))}
          <CampoDoMotivo motivo={motivo} mudar={setMotivo} />
          <div className="acoes">
            <button type="button" onClick={() => setRascunho(null)}>
              Cancelar
            </button>
            <button type="button" aria-expanded={verDiferencas} onClick={() => setVerDiferencas(!verDiferencas)}>
              Ver antes e depois
            </button>
            <button type="button" disabled={conferirMotivo(motivo) !== null || salvando} onClick={() => void salvar()}>
              Salvar
            </button>
          </div>
          {verDiferencas && <AntesEDepois antes={valor} depois={valorParaMandar(rascunho)} />}
          {problema && <Recusa problema={problema} />}
        </div>
      )}
    </section>
  );
}

/** T32 — Configuração do Coletor (C-07): as seis seções, cada uma no padrão de configuração. */
export function ConfiguracaoDoColetor({ perfil, podeAlterar }: Props) {
  const { estado, recarregar } = useBff<{ itens: ItemDoColetor[] }>(perfil, CATALOGO);
  return (
    <section>
      <Topo
        titulo="Coletor › Configuração do Coletor"
        explicacao="A cota da coleta, o filtro do MQD na biblioteca, os fluxos, o semáforo e os tempos da coleta. Toda mudança vale na hora e fica auditada."
      />
      {estado.tipo === 'carregando' && <Carregando />}
      {estado.tipo === 'erro' && <ProblemaNaTela problema={estado.problema} tentar={() => void recarregar()} />}
      {estado.tipo === 'pronto' &&
        secoes(estado.dados.itens).map((item) => <Secao key={item.chave} perfil={perfil} item={item} podeAlterar={podeAlterar} recarregar={recarregar} />)}
    </section>
  );
}

type Painel = { tipo: 'nova' } | { tipo: 'ver'; item: ItemDoColetor } | { tipo: 'editar'; item: ItemDoColetor } | { tipo: 'situacao'; item: ItemDoColetor; ativa: boolean };

/** T33 — Instituições e endpoints da coleta (C-08): lista, "+ Nova transmissora", Editar, Inativar e Reativar. */
export function TransmissorasDoColetor({ perfil, podeAlterar }: Props) {
  const { estado, recarregar } = useBff<{ itens: ItemDoColetor[] }>(perfil, CATALOGO);
  const [painel, setPainel] = useState<Painel | null>(null);
  const [nome, setNome] = useState('');
  const [organisationId, setOrganisationId] = useState('');
  const [motivo, setMotivo] = useState('');
  const [problema, setProblema] = useState<Problema | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const abrir = (novo: Painel) => {
    setPainel(novo);
    setNome(novo.tipo === 'editar' ? String(novo.item.valor?.nome ?? '') : '');
    setOrganisationId('');
    setMotivo('');
    setProblema(null);
    setAviso(null);
  };

  const prontoParaSalvar =
    conferirMotivo(motivo) === null &&
    (painel?.tipo === 'situacao' || nome.trim().length > 0) &&
    (painel?.tipo !== 'nova' || organisationIdValido(organisationId));

  const salvar = async () => {
    setSalvando(true);
    let recusa: Problema | null;
    if (painel!.tipo === 'nova') {
      const resposta = await pedir(perfil, '/v1/configuracao/colecoes/coletor.transmissoras', {
        metodo: 'POST',
        corpo: { valor: { organisationId: organisationId.trim(), nome: nome.trim(), ativa: true } },
        cabecalhos: { 'X-Motivo': cabecalhoDoMotivo(motivo) },
      });
      recusa = resposta.ok ? null : resposta.problema;
    } else {
      const valor = painel!.tipo === 'editar' ? { nome: nome.trim() } : { ativa: (painel as { ativa: boolean }).ativa };
      // A lista não traz a versão das transmissoras: lê o item para mandar o If-Match que o Coletor confere (RN31).
      const lido = await pedir<ItemDoColetor>(perfil, ITEM + painel!.item.chave);
      recusa = lido.ok ? await salvarItem(perfil, painel!.item.chave, lido.dados.versao, valor, motivo) : lido.problema;
    }
    setSalvando(false);
    setProblema(recusa);
    if (!recusa) {
      setAviso('Mudança aplicada. O Coletor usa o cadastro novo em até 30 segundos.');
      setPainel(null);
      await recarregar();
    }
  };

  const titulo = painel?.tipo === 'ver' ? `Ver ${painel.item.nome}` : painel?.tipo === 'nova' ? 'Nova transmissora' : painel?.tipo === 'editar' ? `Editar ${painel.item.nome}` : painel ? `${painel.ativa ? 'Reativar' : 'Inativar'} ${painel.item.nome}` : '';

  return (
    <section>
      <Topo
        titulo="Coletor › Instituições e endpoints"
        explicacao="As transmissoras da coleta ativa. Inativar tira a instituição da coleta e guarda o histórico; não há apagar."
        extra={
          podeAlterar && (
            <button type="button" onClick={() => abrir({ tipo: 'nova' })}>
              + Nova transmissora
            </button>
          )
        }
      />
      {aviso && (
        <div className="aviso neutro" role="status">
          <p>{aviso}</p>
        </div>
      )}
      {estado.tipo === 'carregando' && <Carregando />}
      {estado.tipo === 'erro' && <ProblemaNaTela problema={estado.problema} tentar={() => void recarregar()} />}
      {estado.tipo === 'pronto' && transmissoras(estado.dados.itens).length === 0 && <p className="vazio">Nenhuma transmissora cadastrada.</p>}
      {estado.tipo === 'pronto' && transmissoras(estado.dados.itens).length > 0 && (
        <table className="tabela" aria-label="Transmissoras">
          <thead>
            <tr>
              <th>Instituição</th>
              <th>organisationId</th>
              <th>Situação</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody>
            {transmissoras(estado.dados.itens).map((t) => {
              const ativa = t.valor?.ativa !== false;
              const id = t.chave.slice(PREFIXO_DA_TRANSMISSORA.length);
              return (
                <tr key={t.chave}>
                  <th scope="row">{t.nome}</th>
                  <td title={id}>{abreviar(id)}</td>
                  <td>{ativa ? '✓ ativa' : '? inativa'}</td>
                  {!podeAlterar && (
                    <td>
                      <button type="button" aria-label={`Ver ${t.nome}`} onClick={() => setPainel({ tipo: 'ver', item: t })}>
                        Ver
                      </button>
                    </td>
                  )}
                  {podeAlterar && (
                    <td>
                      <button type="button" aria-label={`Editar ${t.nome}`} onClick={() => abrir({ tipo: 'editar', item: t })}>
                        Editar
                      </button>{' '}
                      <button
                        type="button"
                        aria-label={`${ativa ? 'Inativar' : 'Reativar'} ${t.nome}`}
                        onClick={() => abrir({ tipo: 'situacao', item: t, ativa: !ativa })}
                      >
                        {ativa ? 'Inativar' : 'Reativar'}
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {painel?.tipo === 'ver' && (
        <PainelLateral titulo={titulo} fechar={() => setPainel(null)}>
          <h2>{titulo}</h2>
          <dl>
            <dt>Nome</dt>
            <dd>{painel.item.nome}</dd>
            <dt>organisationId</dt>
            <dd>{painel.item.chave.slice(PREFIXO_DA_TRANSMISSORA.length)}</dd>
            <dt>Situação</dt>
            <dd>{painel.item.valor?.ativa === false ? 'inativa' : 'ativa'}</dd>
          </dl>
          <div className="acoes">
            <button type="button" onClick={() => setPainel(null)}>
              Fechar
            </button>
          </div>
        </PainelLateral>
      )}
      {painel && painel.tipo !== 'ver' && (
        <PainelLateral titulo={titulo} fechar={() => setPainel(null)}>
          <h2>{titulo}</h2>
          {painel.tipo === 'nova' && (
            <label className="campo">
              organisationId *
              <input value={organisationId} onChange={(e) => setOrganisationId(e.target.value)} maxLength={36} />
              <span className="explicacao">Copiado do Diretório do Open Finance; depois, só leitura.</span>
            </label>
          )}
          {painel.tipo !== 'situacao' && (
            <label className="campo">
              Nome *
              <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={120} />
            </label>
          )}
          <CampoDoMotivo motivo={motivo} mudar={setMotivo} />
          <div className="acoes">
            <button type="button" onClick={() => setPainel(null)}>
              Cancelar
            </button>
            <button type="button" disabled={!prontoParaSalvar || salvando} onClick={() => void salvar()}>
              Salvar
            </button>
          </div>
          {problema && <Recusa problema={problema} />}
        </PainelLateral>
      )}
    </section>
  );
}
