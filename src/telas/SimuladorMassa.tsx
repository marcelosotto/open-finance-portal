import { useEffect, useState, type ReactNode } from 'react';
import { pedir } from '../api/bff';
import type { Problema } from '../api/tipos';
import { Carregando, PainelLateral, ProblemaNaTela, Topo, useBff } from '../componentes/Basicos';
import { diaEHora } from '../logica/datas';
import { cabecalhoDoMotivo, conferirMotivo } from '../logica/motivo';
import type { PerfilDeTeste } from '../logica/perfis';
import { PRODUTOS, acoesDoConsentimento, dividirIgual, estadosDoRecurso, situacaoDoLote, total } from '../logica/simulador';
import { CampoDoMotivo, Recusa } from './Simulador';

type Props = { perfil: PerfilDeTeste; podeAlterar: boolean };
type Metodo = 'POST' | 'PUT' | 'DELETE';

/** Uma escrita no Simulador pelo BFF, com o motivo em X-Motivo (RN35). Devolve o corpo ou o problema. */
export async function escrever<T>(perfil: PerfilDeTeste, metodo: Metodo, caminho: string, corpo: unknown, motivo: string) {
  return pedir<T>(perfil, caminho, { metodo, corpo, cabecalhos: { 'X-Motivo': cabecalhoDoMotivo(motivo) } });
}

/** O painel lateral do padrão de cadastro: os campos, o motivo, Cancelar e Salvar, e o erro embaixo. */
export function Painel({
  titulo,
  children,
  pronto,
  salvar,
  fechar,
  rotuloDoSalvar = 'Salvar',
  perigoso = false,
}: {
  titulo: string;
  children: ReactNode;
  pronto: boolean;
  salvar: (motivo: string) => Promise<Problema | null>;
  fechar: () => void;
  rotuloDoSalvar?: string;
  perigoso?: boolean;
}) {
  const [motivo, setMotivo] = useState('');
  const [problema, setProblema] = useState<Problema | null>(null);
  const [salvando, setSalvando] = useState(false);
  const enviar = async () => {
    setSalvando(true);
    const recusa = await salvar(motivo);
    setSalvando(false);
    setProblema(recusa);
    if (!recusa) {
      fechar();
    }
  };
  return (
    <PainelLateral titulo={titulo} fechar={fechar}>
      <h2>{titulo}</h2>
      {children}
      <CampoDoMotivo motivo={motivo} mudar={setMotivo} />
      <div className="acoes">
        <button type="button" onClick={fechar}>
          Cancelar
        </button>
        <button type="button" className={perigoso ? 'perigo' : undefined} disabled={!pronto || conferirMotivo(motivo) !== null || salvando} onClick={() => void enviar()}>
          {rotuloDoSalvar}
        </button>
      </div>
      {problema && <Recusa problema={problema} />}
    </PainelLateral>
  );
}

export function Aviso({ texto }: { texto: string | null }) {
  return texto ? (
    <div className="aviso neutro" role="status">
      <p>{texto}</p>
    </div>
  ) : null;
}

interface Cliente {
  documento: string;
  tipo: string;
  nome: string;
  natureza: string;
  loteId?: string | null;
}

/** O detalhe de um cliente fictício: os produtos (recursos) e os consentimentos dele em cada banco. */
interface DetalheDoCliente {
  cliente: Cliente;
  recursos?: { resourceId: string; banco: string; tipo: string; produto: string; estado: string; perfil: string; saldoInicial: number }[];
  consentimentos?: { consentId: string; banco: string; estado: string }[];
}

/** Quantos clientes a aba Clientes mostra por página. */
const CLIENTES_POR_PAGINA = 50;

interface Lote {
  id: string;
  quantidade: number;
  processados: number;
  situacao: string;
  consentimentos: number;
  data: string;
}

interface Distribuicao {
  nome: string;
  distribuicao: { bancos: Record<string, number>; perfis: Record<string, number>; pjPct?: number };
}

interface Massa {
  resumo: { clientes: number; consentimentos: number; recursos: number; lotes: number };
  perfis: { nome: string }[];
  distribuicoes: Distribuicao[];
  mundoVirtual: { total: number; semente: number } | null;
}

const ABAS_DE_CONSULTA = ['Clientes'] as const;
const ABAS_DE_CONFIGURACAO = ['Lotes', 'Distribuições', 'Mundo virtual', 'Ajustes', 'Limpeza'] as const;
type AbaDaMassa = (typeof ABAS_DE_CONSULTA)[number] | (typeof ABAS_DE_CONFIGURACAO)[number];
const GRUPOS_DE_ABAS = [
  ['Consultar', ABAS_DE_CONSULTA],
  ['Configurar', ABAS_DE_CONFIGURACAO],
] as const;

/** T43 — Massa de dados do Simulador: resumo e uma aba por assunto, cada uma no padrão de cadastro. */
export function MassaDoSimulador({ perfil, podeAlterar }: Props) {
  const massa = useBff<Massa>(perfil, '/v1/simulador/massa');
  const bancos = useBff<{ itens: { endereco: string; nome: string; situacao: string }[] }>(perfil, '/v1/simulador/bancos');
  const [aba, setAba] = useState<AbaDaMassa>('Clientes');
  const [aviso, setAviso] = useState<string | null>(null);
  const ativos = bancos.estado.tipo === 'pronto' ? bancos.estado.dados.itens.filter((b) => b.situacao === 'ativa') : [];
  const recarregar = async (texto: string) => {
    setAviso(texto);
    await massa.recarregar();
  };

  return (
    <section>
      <Topo titulo="Simulador › Massa de dados" explicacao="Clientes de mentira dos bancos simulados. Nada aqui é dado de cliente real." />
      <Aviso texto={aviso} />
      {massa.estado.tipo === 'carregando' && <Carregando />}
      {massa.estado.tipo === 'erro' && <ProblemaNaTela problema={massa.estado.problema} tentar={() => void massa.recarregar()} />}
      {massa.estado.tipo === 'pronto' && (
        <>
          <p className="geral" aria-label="Resumo da massa">
            {massa.estado.dados.resumo.clientes} clientes · {massa.estado.dados.resumo.consentimentos} consentimentos · {massa.estado.dados.resumo.lotes} lotes ·
            mundo virtual: {massa.estado.dados.mundoVirtual ? `${massa.estado.dados.mundoVirtual.total} itens` : 'ainda não definido'}
          </p>
          <div className="abas" role="tablist" aria-label="Partes da massa">
            {GRUPOS_DE_ABAS.map(([grupo, abas]) => (
              <div key={grupo} className="grupo-de-abas" role="presentation">
                <span className="rotulo-do-grupo">{grupo}</span>
                {abas.map((a) => (
                  <button key={a} type="button" role="tab" aria-selected={a === aba} onClick={() => setAba(a)}>
                    {a}
                  </button>
                ))}
              </div>
            ))}
          </div>
          {aba === 'Clientes' && <Clientes perfil={perfil} podeAlterar={podeAlterar} bancos={ativos} perfis={massa.estado.dados.perfis} avisar={recarregar} />}
          {aba === 'Lotes' && <Lotes perfil={perfil} podeAlterar={podeAlterar} distribuicoes={massa.estado.dados.distribuicoes} bancos={ativos} avisar={recarregar} />}
          {aba === 'Distribuições' && (
            <Distribuicoes perfil={perfil} podeAlterar={podeAlterar} distribuicoes={massa.estado.dados.distribuicoes} bancos={ativos} perfis={massa.estado.dados.perfis} avisar={recarregar} />
          )}
          {aba === 'Mundo virtual' && <MundoVirtual perfil={perfil} podeAlterar={podeAlterar} massa={massa.estado.dados} avisar={recarregar} />}
          {aba === 'Ajustes' && <Ajustes perfil={perfil} podeAlterar={podeAlterar} avisar={recarregar} />}
          {aba === 'Limpeza' && <Limpeza perfil={perfil} podeAlterar={podeAlterar} bancos={ativos} avisar={recarregar} />}
        </>
      )}
    </section>
  );
}

type Aba = { perfil: PerfilDeTeste; podeAlterar: boolean; avisar: (texto: string) => Promise<void> };
type Banco = { endereco: string; nome: string };

function Clientes({ perfil, podeAlterar, bancos, perfis, avisar }: Aba & { bancos: Banco[]; perfis: { nome: string }[] }) {
  const [banco, setBanco] = useState('');
  const escolhido = banco || bancos[0]?.endereco || '';
  const [versao, setVersao] = useState(0);
  const [inicio, setInicio] = useState(0);
  const [lista, setLista] = useState<{ chave: string; clientes: Cliente[]; temMais: boolean } | null>(null);
  const [problema, setProblema] = useState<Problema | null>(null);
  const [painel, setPainel] = useState<{ tipo: 'avulso' } | { tipo: 'produto'; cliente: Cliente } | { tipo: 'ver'; documento: string } | null>(null);
  const [documento, setDocumento] = useState('');
  const [tipo, setTipo] = useState('PF');
  const [perfilDeDados, setPerfilDeDados] = useState('');
  const [bancoDoPainel, setBancoDoPainel] = useState('');
  const [produto, setProduto] = useState<string>(PRODUTOS[0].codigo);

  const chave = `${escolhido}:${inicio}:${versao}`;
  useEffect(() => {
    if (!escolhido) {
      return;
    }
    let vivo = true;
    void pedir<{ clientes: Cliente[]; temMais?: boolean }>(perfil, '/v1/simulador/massa/clientes/consultas', {
      metodo: 'POST',
      corpo: { banco: escolhido, inicio, quantidade: CLIENTES_POR_PAGINA },
    }).then((r) => {
      if (!vivo) return;
      setProblema(r.ok ? null : r.problema);
      if (r.ok) setLista({ chave, clientes: r.dados.clientes ?? [], temMais: r.dados.temMais === true });
    });
    return () => {
      vivo = false;
    };
  }, [perfil, escolhido, inicio, chave]);

  const abrir = (novo: typeof painel) => {
    setPainel(novo);
    setBancoDoPainel(escolhido);
  };

  return (
    <>
      <div className="acoes">
        <label className="campo">
          Banco
          <select
            value={escolhido}
            onChange={(e) => {
              setBanco(e.target.value);
              setInicio(0);
            }}
          >
            {bancos.map((b) => (
              <option key={b.endereco} value={b.endereco}>
                {b.nome}
              </option>
            ))}
          </select>
        </label>
        <form
          className="busca-em-linha"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            abrir({ tipo: 'ver', documento: documento.trim() });
          }}
        >
          <label className="campo">
            Documento fictício
            <input value={documento} onChange={(e) => setDocumento(e.target.value)} inputMode="numeric" />
          </label>
          <button type="submit" disabled={!documento.trim()}>
            Buscar cliente
          </button>
        </form>
        {podeAlterar && (
          <button type="button" onClick={() => abrir({ tipo: 'avulso' })}>
            + Cliente avulso
          </button>
        )}
      </div>
      {problema && <ProblemaNaTela problema={problema} />}
      {!problema && lista?.chave !== chave && <Carregando />}
      {lista?.chave === chave && lista.clientes.length === 0 && inicio === 0 && <p className="vazio">Ainda não há massa neste banco. Crie um lote ou um cliente avulso.</p>}
      {lista?.chave === chave && lista.clientes.length > 0 && (
        <table className="tabela" aria-label="Clientes fictícios">
          <thead>
            <tr>
              <th>Documento</th>
              <th>Tipo</th>
              <th>Nome</th>
              <th>Natureza</th>
              <th>Lote</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody>
            {lista.clientes.map((c) => (
              <tr key={c.documento}>
                <th scope="row">{c.documento}</th>
                <td>{c.tipo}</td>
                <td>{c.nome}</td>
                <td>{c.natureza}</td>
                <td>{c.loteId ?? '—'}</td>
                <td className="acoes-da-linha">
                  <button type="button" aria-label={`Ver ${c.documento}`} onClick={() => abrir({ tipo: 'ver', documento: c.documento })}>
                    Ver
                  </button>
                  {podeAlterar && (
                    <button type="button" disabled={c.natureza === 'virtual'} aria-label={`Adicionar produto a ${c.documento}`} onClick={() => abrir({ tipo: 'produto', cliente: c })}>
                      Adicionar produto
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {lista?.chave === chave && (inicio > 0 || lista.temMais) && (
        <nav className="paginacao" aria-label="Páginas de clientes">
          <button type="button" disabled={inicio === 0} onClick={() => setInicio(Math.max(0, inicio - CLIENTES_POR_PAGINA))}>
            ‹ Anterior
          </button>
          <span>{lista.clientes.length > 0 ? `${inicio + 1} a ${inicio + lista.clientes.length}` : 'Sem clientes nesta página'}</span>
          <button type="button" disabled={!lista.temMais} onClick={() => setInicio(inicio + CLIENTES_POR_PAGINA)}>
            Próxima ›
          </button>
        </nav>
      )}
      {painel?.tipo === 'ver' && (
        <DetalheDoClienteNoPainel
          key={painel.documento}
          perfil={perfil}
          documento={painel.documento}
          podeAdicionar={podeAlterar}
          adicionar={(c) => abrir({ tipo: 'produto', cliente: c })}
          fechar={() => setPainel(null)}
        />
      )}
      {painel?.tipo === 'avulso' && (
        <Painel
          titulo="Novo cliente avulso"
          pronto={bancoDoPainel.length > 0}
          fechar={() => setPainel(null)}
          salvar={async (motivo) => {
            const r = await escrever<{ cliente?: { documento: string } }>(perfil, 'POST', '/v1/simulador/massa/clientes', { tipo, bancos: [bancoDoPainel], perfil: perfilDeDados || undefined }, motivo);
            if (!r.ok) return r.problema;
            setVersao((v) => v + 1);
            await avisar(`Cliente criado: documento ${r.dados.cliente?.documento ?? 'gerado pelo Simulador'}.`);
            return null;
          }}
        >
          <label className="campo">
            Tipo *
            <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
              <option value="PF">Pessoa física</option>
              <option value="PJ">Pessoa jurídica</option>
            </select>
          </label>
          <label className="campo">
            Banco *
            <select value={bancoDoPainel} onChange={(e) => setBancoDoPainel(e.target.value)}>
              {bancos.map((b) => (
                <option key={b.endereco} value={b.endereco}>
                  {b.nome}
                </option>
              ))}
            </select>
          </label>
          <label className="campo">
            Perfil de dados
            <select value={perfilDeDados} onChange={(e) => setPerfilDeDados(e.target.value)}>
              <option value="">O padrão do Simulador</option>
              {perfis.map((p) => (
                <option key={p.nome} value={p.nome}>
                  {p.nome}
                </option>
              ))}
            </select>
          </label>
          <p className="explicacao">O documento é sempre gerado pelo Simulador.</p>
        </Painel>
      )}
      {painel?.tipo === 'produto' && (
        <Painel
          titulo={`Adicionar produto a ${painel.cliente.documento}`}
          pronto
          fechar={() => setPainel(null)}
          salvar={async (motivo) => {
            const r = await escrever(perfil, 'POST', '/v1/simulador/massa/clientes/produtos', { documento: painel.cliente.documento, banco: bancoDoPainel, produto }, motivo);
            if (!r.ok) return r.problema;
            await avisar('Produto adicionado.');
            return null;
          }}
        >
          <label className="campo">
            Produto *
            <select value={produto} onChange={(e) => setProduto(e.target.value)}>
              {PRODUTOS.map((p) => (
                <option key={p.codigo} value={p.codigo}>
                  {p.rotulo}
                </option>
              ))}
            </select>
          </label>
        </Painel>
      )}
    </>
  );
}

/** A gaveta "Ver" de um cliente fictício: quem é, os produtos e os consentimentos, lidos do Simulador pelo BFF. */
function DetalheDoClienteNoPainel({
  perfil,
  documento,
  podeAdicionar,
  adicionar,
  fechar,
}: {
  perfil: PerfilDeTeste;
  documento: string;
  podeAdicionar: boolean;
  adicionar: (cliente: Cliente) => void;
  fechar: () => void;
}) {
  const [detalhe, setDetalhe] = useState<DetalheDoCliente | null>(null);
  const [problema, setProblema] = useState<Problema | null>(null);
  useEffect(() => {
    let vivo = true;
    void pedir<DetalheDoCliente>(perfil, '/v1/simulador/massa/clientes/consultas', { metodo: 'POST', corpo: { documento } }).then((r) => {
      if (!vivo) return;
      setProblema(r.ok ? null : r.problema);
      if (r.ok) setDetalhe(r.dados);
    });
    return () => {
      vivo = false;
    };
  }, [perfil, documento]);
  const cliente = detalhe?.cliente;
  const recursos = detalhe?.recursos ?? [];
  const consentimentos = detalhe?.consentimentos ?? [];
  return (
    <PainelLateral titulo={`Cliente ${documento}`} fechar={fechar}>
      <h2>Cliente {documento}</h2>
      {problema && <ProblemaNaTela problema={problema} />}
      {!problema && !detalhe && <Carregando />}
      {cliente && (
        <>
          <dl className="ficha">
            <dt>Nome</dt>
            <dd>{cliente.nome ?? '—'}</dd>
            <dt>Tipo</dt>
            <dd>{cliente.tipo ?? '—'}</dd>
            <dt>Natureza</dt>
            <dd>{cliente.natureza ?? '—'}</dd>
            <dt>Lote</dt>
            <dd>{cliente.loteId ?? '—'}</dd>
          </dl>
          <h3>Produtos ({recursos.length})</h3>
          {recursos.length === 0 ? (
            <p className="vazio">Este cliente ainda não tem produto.</p>
          ) : (
            <table className="tabela" aria-label="Produtos do cliente">
              <thead>
                <tr>
                  <th>Produto</th>
                  <th>Banco</th>
                  <th>Estado</th>
                  <th>Perfil</th>
                  <th>Saldo inicial</th>
                </tr>
              </thead>
              <tbody>
                {recursos.map((r) => (
                  <tr key={r.resourceId}>
                    <th scope="row" title={r.resourceId}>
                      {r.produto} <span className="explicacao">{r.tipo}</span>
                    </th>
                    <td>{r.banco}</td>
                    <td>{r.estado}</td>
                    <td>{r.perfil}</td>
                    <td>{formatarReais(r.saldoInicial)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <h3>Consentimentos ({consentimentos.length})</h3>
          {consentimentos.length === 0 ? (
            <p className="vazio">Este cliente ainda não tem consentimento.</p>
          ) : (
            <table className="tabela" aria-label="Consentimentos do cliente">
              <thead>
                <tr>
                  <th>Consentimento</th>
                  <th>Banco</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {consentimentos.map((c) => (
                  <tr key={c.consentId}>
                    <th scope="row">{c.consentId}</th>
                    <td>{c.banco}</td>
                    <td>{c.estado}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
      <div className="acoes">
        <button type="button" onClick={fechar}>
          Fechar
        </button>
        {podeAdicionar && cliente && cliente.natureza !== 'virtual' && (
          <button type="button" onClick={() => adicionar({ ...cliente, documento })}>
            Adicionar produto
          </button>
        )}
      </div>
    </PainelLateral>
  );
}

/** Um valor em reais, no formato brasileiro; sem valor, um traço. */
function formatarReais(valor: number | null | undefined): string {
  return typeof valor === 'number' ? valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '—';
}

function Lotes({ perfil, podeAlterar, distribuicoes, bancos, avisar }: Aba & { distribuicoes: Distribuicao[]; bancos: Banco[] }) {
  const { estado, recarregar } = useBff<{ itens: Lote[] }>(perfil, '/v1/simulador/massa/lotes');
  const [painel, setPainel] = useState<{ tipo: 'novo' } | { tipo: 'cancelar'; lote: Lote } | null>(null);
  const [quantidade, setQuantidade] = useState('100');
  const [distribuicao, setDistribuicao] = useState('');
  const [consentimentos, setConsentimentos] = useState('1');
  const [semente, setSemente] = useState('');
  const quantos = Number(quantidade);
  return (
    <>
      {podeAlterar && (
        <div className="acoes">
          <button type="button" onClick={() => setPainel({ tipo: 'novo' })}>
            + Novo lote
          </button>
        </div>
      )}
      {estado.tipo === 'carregando' && <Carregando />}
      {estado.tipo === 'erro' && <ProblemaNaTela problema={estado.problema} />}
      {estado.tipo === 'pronto' && estado.dados.itens.length === 0 && <p className="vazio">Nenhum lote ainda.</p>}
      {estado.tipo === 'pronto' && estado.dados.itens.length > 0 && (
        <table className="tabela" aria-label="Lotes">
          <thead>
            <tr>
              <th>Lote</th>
              <th>Quantidade</th>
              <th>Situação</th>
              <th>Consentimentos</th>
              <th>Criado em</th>
              {podeAlterar && <th>Ações</th>}
            </tr>
          </thead>
          <tbody>
            {estado.dados.itens.map((l) => (
              <tr key={l.id}>
                <th scope="row">{l.id}</th>
                <td>{l.quantidade}</td>
                <td>
                  {situacaoDoLote(l.situacao)} ({l.processados}/{l.quantidade})
                </td>
                <td>{l.consentimentos}</td>
                <td>{diaEHora(l.data)}</td>
                {podeAlterar && (
                  <td>
                    {l.situacao === 'em_andamento' && (
                      <button type="button" aria-label={`Cancelar ${l.id}`} onClick={() => setPainel({ tipo: 'cancelar', lote: l })}>
                        Cancelar
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {painel?.tipo === 'novo' && (
        <Painel
          titulo="Novo lote"
          pronto={Number.isInteger(quantos) && quantos > 0}
          fechar={() => setPainel(null)}
          salvar={async (motivo) => {
            const pedido = {
              quantidade: quantos,
              consentimentosPorCliente: Number(consentimentos) || 1,
              ...(semente ? { semente: Number(semente) } : {}),
              ...(distribuicao
                ? { distribuicaoNome: distribuicao }
                : { distribuicao: { bancos: dividirIgual(bancos.map((b) => b.endereco)), perfis: { 'cliente-comum': 100 } } }),
            };
            const r = await escrever<{ id: string }>(perfil, 'POST', '/v1/simulador/massa/lotes', pedido, motivo);
            if (!r.ok) return r.problema;
            await recarregar();
            await avisar(`Lote ${r.dados.id} criado. O progresso aparece na lista.`);
            return null;
          }}
        >
          <label className="campo">
            Quantidade de clientes *
            <input type="number" min={1} value={quantidade} onChange={(e) => setQuantidade(e.target.value)} />
          </label>
          <label className="campo">
            Distribuição
            <select value={distribuicao} onChange={(e) => setDistribuicao(e.target.value)}>
              <option value="">Igual entre os bancos ativos</option>
              {distribuicoes.map((d) => (
                <option key={d.nome} value={d.nome}>
                  {d.nome}
                </option>
              ))}
            </select>
          </label>
          <label className="campo">
            Consentimentos por cliente
            <input type="number" min={1} value={consentimentos} onChange={(e) => setConsentimentos(e.target.value)} />
          </label>
          <label className="campo">
            Semente (opcional)
            <input type="number" value={semente} onChange={(e) => setSemente(e.target.value)} />
          </label>
        </Painel>
      )}
      {painel?.tipo === 'cancelar' && (
        <Painel
          titulo={`Cancelar ${painel.lote.id}`}
          pronto
          rotuloDoSalvar="Cancelar o lote"
          fechar={() => setPainel(null)}
          salvar={async (motivo) => {
            const r = await escrever(perfil, 'POST', `/v1/simulador/massa/lotes/${encodeURIComponent(painel.lote.id)}/cancelamento`, undefined, motivo);
            if (!r.ok) return r.problema;
            await recarregar();
            await avisar(`Lote ${painel.lote.id} cancelado.`);
            return null;
          }}
        >
          <p>O que o lote já criou continua na massa.</p>
        </Painel>
      )}
    </>
  );
}

function Pesos({ titulo, pesos, mudar }: { titulo: string; pesos: Record<string, number>; mudar: (p: Record<string, number>) => void }) {
  const soma100 = total(pesos) === 100;
  return (
    <fieldset className="campo">
      <legend>
        {titulo} — total {total(pesos)}% {soma100 ? '✓' : '(precisa fechar 100%)'}
      </legend>
      {Object.entries(pesos).map(([nome, valor]) => (
        <label key={nome}>
          {nome} <input type="number" min={0} max={100} value={valor} onChange={(e) => mudar({ ...pesos, [nome]: Number(e.target.value) })} />
        </label>
      ))}
    </fieldset>
  );
}

function Distribuicoes({ perfil, podeAlterar, distribuicoes, bancos, perfis, avisar }: Aba & { distribuicoes: Distribuicao[]; bancos: Banco[]; perfis: { nome: string }[] }) {
  const [painel, setPainel] = useState<{ tipo: 'editar'; nome: string; novo: boolean } | { tipo: 'apagar'; nome: string } | null>(null);
  const [nome, setNome] = useState('');
  const [pesosDosBancos, setPesosDosBancos] = useState<Record<string, number>>({});
  const [pesosDosPerfis, setPesosDosPerfis] = useState<Record<string, number>>({});

  const editar = (d: Distribuicao | null) => {
    setNome(d?.nome ?? '');
    setPesosDosBancos(d?.distribuicao.bancos ?? dividirIgual(bancos.map((b) => b.endereco)));
    setPesosDosPerfis(d?.distribuicao.perfis ?? dividirIgual(perfis.map((p) => p.nome)));
    setPainel({ tipo: 'editar', nome: d?.nome ?? '', novo: d === null });
  };

  return (
    <>
      {podeAlterar && (
        <div className="acoes">
          <button type="button" onClick={() => editar(null)}>
            + Nova distribuição
          </button>
        </div>
      )}
      {distribuicoes.length === 0 && <p className="vazio">Nenhuma distribuição salva.</p>}
      {distribuicoes.length > 0 && (
        <table className="tabela" aria-label="Distribuições">
          <thead>
            <tr>
              <th>Nome</th>
              <th>Bancos</th>
              <th>Perfis</th>
              {podeAlterar && <th>Ações</th>}
            </tr>
          </thead>
          <tbody>
            {distribuicoes.map((d) => (
              <tr key={d.nome}>
                <th scope="row">{d.nome}</th>
                <td>{Object.entries(d.distribuicao.bancos).map(([b, p]) => `${b} ${p}%`).join(', ')}</td>
                <td>{Object.entries(d.distribuicao.perfis).map(([b, p]) => `${b} ${p}%`).join(', ')}</td>
                {podeAlterar && (
                  <td>
                    <button type="button" aria-label={`Editar ${d.nome}`} onClick={() => editar(d)}>
                      Editar
                    </button>{' '}
                    <button type="button" aria-label={`Apagar ${d.nome}`} onClick={() => setPainel({ tipo: 'apagar', nome: d.nome })}>
                      Apagar
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {painel?.tipo === 'editar' && (
        <Painel
          titulo={painel.novo ? 'Nova distribuição' : `Editar ${painel.nome}`}
          pronto={/^[a-z0-9-]+$/.test(nome) && total(pesosDosBancos) === 100 && total(pesosDosPerfis) === 100}
          fechar={() => setPainel(null)}
          salvar={async (motivo) => {
            const r = await escrever(perfil, 'PUT', `/v1/simulador/massa/distribuicoes/${encodeURIComponent(nome)}`, { bancos: pesosDosBancos, perfis: pesosDosPerfis }, motivo);
            if (!r.ok) return r.problema;
            await avisar(`Distribuição ${nome} salva.`);
            return null;
          }}
        >
          <label className="campo">
            Nome *
            <input value={nome} disabled={!painel.novo} onChange={(e) => setNome(e.target.value)} />
          </label>
          <Pesos titulo="Por banco (%)" pesos={pesosDosBancos} mudar={setPesosDosBancos} />
          <Pesos titulo="Por perfil de dados (%)" pesos={pesosDosPerfis} mudar={setPesosDosPerfis} />
        </Painel>
      )}
      {painel?.tipo === 'apagar' && (
        <Painel
          titulo={`Apagar ${painel.nome}`}
          pronto
          perigoso
          rotuloDoSalvar="Apagar"
          fechar={() => setPainel(null)}
          salvar={async (motivo) => {
            const r = await escrever(perfil, 'DELETE', `/v1/simulador/massa/distribuicoes/${encodeURIComponent(painel.nome)}`, undefined, motivo);
            if (!r.ok) return r.problema;
            await avisar(`Distribuição ${painel.nome} apagada.`);
            return null;
          }}
        >
          <p>Os lotes já criados com ela não mudam.</p>
        </Painel>
      )}
    </>
  );
}

function MundoVirtual({ perfil, podeAlterar, massa, avisar }: Aba & { massa: Massa }) {
  const [aberto, setAberto] = useState(false);
  const [quantidade, setQuantidade] = useState('1000');
  const [distribuicao, setDistribuicao] = useState(massa.distribuicoes[0]?.nome ?? '');
  const [semente, setSemente] = useState('');
  const [entendi, setEntendi] = useState(false);
  return (
    <>
      <p>{massa.mundoVirtual ? `${massa.mundoVirtual.total} itens, semente ${massa.mundoVirtual.semente}.` : 'O mundo virtual ainda não foi definido.'}</p>
      {podeAlterar && (
        <button type="button" onClick={() => setAberto(true)}>
          Redefinir mundo virtual
        </button>
      )}
      {aberto && (
        <Painel
          titulo="Redefinir mundo virtual"
          pronto={entendi && Number(quantidade) > 0 && distribuicao.length > 0}
          perigoso
          rotuloDoSalvar="Redefinir"
          fechar={() => setAberto(false)}
          salvar={async (motivo) => {
            const r = await escrever(perfil, 'PUT', '/v1/simulador/massa/mundo-virtual', { total: Number(quantidade), distribuicaoNome: distribuicao, ...(semente ? { semente: Number(semente) } : {}), confirmar: true }, motivo);
            if (!r.ok) return r.problema;
            await avisar('Mundo virtual redefinido.');
            return null;
          }}
        >
          <label className="campo">
            Quantidade *
            <input type="number" min={1} value={quantidade} onChange={(e) => setQuantidade(e.target.value)} />
          </label>
          <label className="campo">
            Distribuição *
            <select value={distribuicao} onChange={(e) => setDistribuicao(e.target.value)}>
              {massa.distribuicoes.map((d) => (
                <option key={d.nome} value={d.nome}>
                  {d.nome}
                </option>
              ))}
            </select>
          </label>
          <label className="campo">
            Semente (opcional)
            <input type="number" value={semente} onChange={(e) => setSemente(e.target.value)} />
          </label>
          <label className="campo">
            <input type="checkbox" checked={entendi} onChange={(e) => setEntendi(e.target.checked)} /> Entendi que o mundo virtual atual será substituído
          </label>
        </Painel>
      )}
    </>
  );
}

function Ajustes({ perfil, podeAlterar, avisar }: Aba) {
  const historico = useBff<{ itens: { data: string; autor: string; acao: string; mudancas: { campo: string; depois: unknown }[] }[] }>(perfil, '/v1/simulador/massa/historico');
  const [aberto, setAberto] = useState(false);
  const [tipo, setTipo] = useState<'transacao' | 'consentimento'>('transacao');
  const [alvo, setAlvo] = useState('');
  const [dia, setDia] = useState('');
  const [posicao, setPosicao] = useState('0');
  const [valor, setValor] = useState('');
  const [estadoNovo, setEstadoNovo] = useState('REJECTED');
  const ajustes = historico.estado.tipo === 'pronto' ? historico.estado.dados.itens.filter((h) => h.acao.startsWith('ajuste')) : [];
  return (
    <>
      {podeAlterar && (
        <div className="acoes">
          <button type="button" onClick={() => setAberto(true)}>
            + Novo ajuste
          </button>
        </div>
      )}
      {historico.estado.tipo === 'carregando' && <Carregando />}
      {historico.estado.tipo === 'pronto' && ajustes.length === 0 && <p className="vazio">Nenhum ajuste feito.</p>}
      {ajustes.length > 0 && (
        <table className="tabela" aria-label="Ajustes">
          <thead>
            <tr>
              <th>Quando</th>
              <th>Quem</th>
              <th>Alvo</th>
            </tr>
          </thead>
          <tbody>
            {ajustes.map((a) => (
              <tr key={`${a.data}-${a.autor}`}>
                <td>{diaEHora(a.data)}</td>
                <td>{a.autor}</td>
                <td>{a.mudancas.map((m) => String(m.depois)).join(', ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {aberto && (
        <Painel
          titulo="Novo ajuste"
          pronto={alvo.trim().length > 0 && (tipo === 'consentimento' || (dia.length > 0 && valor.length > 0))}
          fechar={() => setAberto(false)}
          salvar={async (motivo) => {
            const pedido =
              tipo === 'transacao'
                ? { tipo, recursoId: alvo.trim(), dia, posicao: Number(posicao), valor: Number(valor) }
                : { tipo, consentId: alvo.trim(), estado: estadoNovo };
            const r = await escrever(perfil, 'POST', '/v1/simulador/massa/ajustes', pedido, motivo);
            if (!r.ok) return r.problema;
            await historico.recarregar();
            await avisar('Ajuste gravado.');
            return null;
          }}
        >
          <label className="campo">
            Tipo de alvo *
            <select value={tipo} onChange={(e) => setTipo(e.target.value as 'transacao' | 'consentimento')}>
              <option value="transacao">Transação</option>
              <option value="consentimento">Consentimento</option>
            </select>
          </label>
          <label className="campo">
            {tipo === 'transacao' ? 'resourceId *' : 'consentId *'}
            <input value={alvo} onChange={(e) => setAlvo(e.target.value)} />
          </label>
          {tipo === 'transacao' ? (
            <>
              <label className="campo">
                Dia *
                <input type="date" value={dia} onChange={(e) => setDia(e.target.value)} />
              </label>
              <label className="campo">
                Posição no dia
                <input type="number" min={0} value={posicao} onChange={(e) => setPosicao(e.target.value)} />
              </label>
              <label className="campo">
                Valor novo *
                <input type="number" step="0.01" value={valor} onChange={(e) => setValor(e.target.value)} />
              </label>
            </>
          ) : (
            <label className="campo">
              Estado novo *
              <select value={estadoNovo} onChange={(e) => setEstadoNovo(e.target.value)}>
                <option value="REJECTED">REJECTED</option>
                <option value="AUTHORISED">AUTHORISED</option>
              </select>
            </label>
          )}
        </Painel>
      )}
    </>
  );
}

interface PreviaDaLimpeza {
  clientes: number;
  consentimentos: number;
  recursos: number;
  lotes: number;
}

function Limpeza({ perfil, podeAlterar, bancos, avisar }: Aba & { bancos: Banco[] }) {
  const [alvo, setAlvo] = useState('lote');
  const [id, setId] = useState('');
  const [previa, setPrevia] = useState<PreviaDaLimpeza | null>(null);
  const [problema, setProblema] = useState<Problema | null>(null);
  const [entendi, setEntendi] = useState(false);
  const pedido = { alvo, ...(alvo === 'lote' || alvo === 'instituicao' ? { id: id.trim() } : {}) };

  const verPrevia = async () => {
    const r = await pedir<PreviaDaLimpeza>(perfil, '/v1/simulador/massa/limpezas', { metodo: 'POST', corpo: { ...pedido, confirmar: false } });
    setProblema(r.ok ? null : r.problema);
    setPrevia(r.ok ? r.dados : null);
    setEntendi(false);
  };

  if (!podeAlterar) {
    return <p className="vazio">Só a Configuração limpa a massa.</p>;
  }

  return (
    <div className="formulario">
      <label className="campo">
        O que apagar
        <select value={alvo} onChange={(e) => { setAlvo(e.target.value); setPrevia(null); }}>
          <option value="lote">Um lote</option>
          <option value="instituicao">A massa de um banco</option>
          <option value="ajustes-mundo">Os ajustes do mundo virtual</option>
          <option value="tudo">Tudo</option>
        </select>
      </label>
      {alvo === 'lote' && (
        <label className="campo">
          Lote
          <input value={id} onChange={(e) => setId(e.target.value)} placeholder="lote-0" />
        </label>
      )}
      {alvo === 'instituicao' && (
        <label className="campo">
          Banco
          <select value={id} onChange={(e) => setId(e.target.value)}>
            <option value="">Escolha</option>
            {bancos.map((b) => (
              <option key={b.endereco} value={b.endereco}>
                {b.nome}
              </option>
            ))}
          </select>
        </label>
      )}
      <button type="button" onClick={() => void verPrevia()}>
        Ver o que será apagado
      </button>
      {problema && <Recusa problema={problema} />}
      {previa && (
        <Painel
          titulo="Apagar a massa"
          pronto={entendi}
          perigoso
          rotuloDoSalvar="Apagar"
          fechar={() => setPrevia(null)}
          salvar={async (motivo) => {
            const r = await escrever(perfil, 'POST', '/v1/simulador/massa/limpezas', { ...pedido, confirmar: true }, motivo);
            if (!r.ok) return r.problema;
            await avisar('Massa apagada.');
            return null;
          }}
        >
          <p aria-label="Prévia da limpeza">
            Será apagado: {previa.clientes} clientes, {previa.consentimentos} consentimentos, {previa.recursos} recursos e {previa.lotes} lotes.
          </p>
          <label className="campo">
            <input type="checkbox" checked={entendi} onChange={(e) => setEntendi(e.target.checked)} /> Entendi que isso não pode ser desfeito
          </label>
        </Painel>
      )}
    </div>
  );
}

interface Consentimento {
  consentId: string;
  banco: string;
  receptora?: string;
  estado: string;
  permissoes: string[];
  recursos?: { resourceId: string; estado: string; tipo?: string }[];
}

/** T44 — Consentimentos do Simulador: os de um cliente fictício, com as ações do estado, e "+ Novo consentimento". */
export function ConsentimentosDoSimulador({ perfil, podeAlterar }: Props) {
  const [documento, setDocumento] = useState('');
  const [cliente, setCliente] = useState<{ documento: string; consentimentos: Consentimento[] } | null>(null);
  const [problema, setProblema] = useState<Problema | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [painel, setPainel] = useState<
    { tipo: 'novo' } | { tipo: 'revogar' | 'aprovar' | 'recusar'; c: Consentimento } | { tipo: 'recursos'; c: Consentimento } | null
  >(null);
  const bancos = useBff<{ itens: Banco[] }>(perfil, '/v1/simulador/bancos');
  const [banco, setBanco] = useState('');
  const [opcoes, setOpcoes] = useState<{ grupos: { nome: string; permissoes: string[] }[]; receptoras: { organisationId: string; nome: string }[] } | null>(null);
  const [grupos, setGrupos] = useState<string[]>([]);
  const [receptora, setReceptora] = useState('');
  const [prazo, setPrazo] = useState('12');
  const [quem, setQuem] = useState<'cliente' | 'banco'>('cliente');
  const [estadosNovos, setEstadosNovos] = useState<Record<string, string>>({});

  const buscar = async (doc = documento) => {
    const r = await pedir<{ cliente: { documento: string }; consentimentos: Consentimento[] }>(perfil, '/v1/simulador/massa/clientes/consultas', { metodo: 'POST', corpo: { documento: doc.trim() } });
    setProblema(r.ok ? null : r.problema);
    setCliente(r.ok ? { documento: r.dados.cliente.documento, consentimentos: r.dados.consentimentos ?? [] } : null);
  };

  const carregarOpcoes = async (b: string) => {
    setBanco(b);
    const r = await pedir<NonNullable<typeof opcoes>>(perfil, '/v1/simulador/consentimentos/opcoes', { metodo: 'POST', corpo: { cliente: cliente!.documento, banco: b } });
    setOpcoes(r.ok ? r.dados : null);
    setGrupos([]);
    setReceptora(r.ok ? (r.dados.receptoras[0]?.organisationId ?? '') : '');
  };

  /** Os recursos vêm do detalhe do consentimento (S-01); sem resposta, fica o que a lista trouxe. */
  const abrirRecursos = async (c: Consentimento) => {
    const r = await pedir<Consentimento>(perfil, `/v1/simulador/consentimentos/${encodeURIComponent(c.consentId)}`);
    setEstadosNovos({});
    setPainel({ tipo: 'recursos', c: r.ok ? { ...c, recursos: r.dados.recursos ?? c.recursos } : c });
  };

  const depois = async (texto: string) => {
    setAviso(texto);
    await buscar(cliente!.documento);
  };

  const permissoes = [...new Set((opcoes?.grupos ?? []).filter((g) => grupos.includes(g.nome)).flatMap((g) => g.permissoes))];

  return (
    <section>
      <Topo titulo="Simulador › Consentimentos" explicacao="Crie e mude consentimentos de teste nos bancos simulados, como se o cliente tivesse autorizado." />
      <Aviso texto={aviso} />
      <form
        className="acoes"
        onSubmit={(e) => {
          e.preventDefault();
          void buscar();
        }}
      >
        <label className="campo">
          Documento do cliente fictício
          <input value={documento} onChange={(e) => setDocumento(e.target.value)} />
        </label>
        <button type="submit" disabled={documento.trim().length === 0}>
          Ver consentimentos
        </button>
        {podeAlterar && cliente && (
          <button type="button" onClick={() => { setPainel({ tipo: 'novo' }); setOpcoes(null); setBanco(''); }}>
            + Novo consentimento
          </button>
        )}
      </form>
      {problema && <ProblemaNaTela problema={problema} />}
      {cliente && cliente.consentimentos.length === 0 && <p className="vazio">Este cliente ainda não tem consentimento.</p>}
      {cliente && cliente.consentimentos.length > 0 && (
        <table className="tabela" aria-label="Consentimentos">
          <thead>
            <tr>
              <th>consentId</th>
              <th>Banco</th>
              <th>Estado</th>
              <th>Permissões</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody>
            {cliente.consentimentos.map((c) => (
              <tr key={c.consentId}>
                <th scope="row">{c.consentId}</th>
                <td>{c.banco}</td>
                <td>{c.estado}</td>
                <td>{c.permissoes.length}</td>
                <td>
                  <button type="button" aria-label={`Recursos de ${c.consentId}`} onClick={() => void abrirRecursos(c)}>
                    Recursos
                  </button>
                  {podeAlterar &&
                    acoesDoConsentimento(c.estado).map((a) => (
                      <button key={a} type="button" aria-label={`${a === 'revogar' ? 'Revogar' : a === 'aprovar' ? 'Aprovar alçada' : 'Recusar alçada'} ${c.consentId}`} onClick={() => setPainel({ tipo: a, c })}>
                        {a === 'revogar' ? 'Revogar' : a === 'aprovar' ? 'Aprovar alçada' : 'Recusar alçada'}
                      </button>
                    ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {painel?.tipo === 'novo' && (
        <Painel
          titulo="Novo consentimento"
          pronto={banco.length > 0 && permissoes.length > 0 && receptora.length > 0}
          fechar={() => setPainel(null)}
          salvar={async (motivo) => {
            const r = await escrever<{ consentId?: string }>(perfil, 'POST', '/v1/simulador/consentimentos', { cliente: cliente!.documento, banco, receptora, permissoes, ...(prazo ? { prazoMeses: Number(prazo) } : {}) }, motivo);
            if (!r.ok) return r.problema;
            await depois(`Consentimento criado${r.dados.consentId ? `: ${r.dados.consentId}` : ''}.`);
            return null;
          }}
        >
          <label className="campo">
            Banco *
            <select value={banco} onChange={(e) => void carregarOpcoes(e.target.value)}>
              <option value="">Escolha</option>
              {(bancos.estado.tipo === 'pronto' ? bancos.estado.dados.itens : []).map((b) => (
                <option key={b.endereco} value={b.endereco}>
                  {b.nome}
                </option>
              ))}
            </select>
          </label>
          {opcoes && (
            <>
              <label className="campo">
                Receptora *
                <select value={receptora} onChange={(e) => setReceptora(e.target.value)}>
                  {opcoes.receptoras.map((r) => (
                    <option key={r.organisationId} value={r.organisationId}>
                      {r.nome}
                    </option>
                  ))}
                </select>
              </label>
              <fieldset className="campo">
                <legend>Permissões *</legend>
                {opcoes.grupos.map((g) => (
                  <label key={g.nome}>
                    <input type="checkbox" checked={grupos.includes(g.nome)} onChange={() => setGrupos(grupos.includes(g.nome) ? grupos.filter((x) => x !== g.nome) : [...grupos, g.nome])} /> {g.nome}
                  </label>
                ))}
              </fieldset>
              <label className="campo">
                Prazo
                <select value={prazo} onChange={(e) => setPrazo(e.target.value)}>
                  <option value="3">3 meses</option>
                  <option value="6">6 meses</option>
                  <option value="12">12 meses</option>
                  <option value="">Sem prazo</option>
                </select>
              </label>
            </>
          )}
        </Painel>
      )}
      {(painel?.tipo === 'revogar' || painel?.tipo === 'aprovar' || painel?.tipo === 'recusar') && (
        <Painel
          titulo={`${painel.tipo === 'revogar' ? 'Revogar' : painel.tipo === 'aprovar' ? 'Aprovar alçada de' : 'Recusar alçada de'} ${painel.c.consentId}`}
          pronto
          fechar={() => setPainel(null)}
          salvar={async (motivo) => {
            const id = encodeURIComponent(painel.c.consentId);
            const caminho = painel.tipo === 'revogar' ? `/v1/simulador/consentimentos/${id}/revogacao` : `/v1/simulador/consentimentos/${id}/alcada/${painel.tipo === 'aprovar' ? 'aprovacao' : 'recusa'}`;
            const r = await escrever(perfil, 'POST', caminho, painel.tipo === 'revogar' && quem === 'banco' ? { motivo: 'fraude' } : {}, motivo);
            if (!r.ok) return r.problema;
            await depois('Consentimento mudado.');
            return null;
          }}
        >
          {painel.tipo === 'revogar' && (
            <label className="campo">
              Quem revoga
              <select value={quem} onChange={(e) => setQuem(e.target.value as 'cliente' | 'banco')}>
                <option value="cliente">O cliente (USER)</option>
                <option value="banco">O banco, por suspeita de fraude (ASPSP)</option>
              </select>
            </label>
          )}
          {painel.tipo !== 'revogar' && <p>A decisão do titular simulado na alçada múltipla do consentimento.</p>}
        </Painel>
      )}
      {painel?.tipo === 'recursos' && (
        <PainelLateral titulo={`Recursos de ${painel.c.consentId}`} fechar={() => setPainel(null)}>
          <h2>Recursos de {painel.c.consentId}</h2>
          {(painel.c.recursos ?? []).length === 0 && <p className="vazio">Sem recursos neste consentimento.</p>}
          {(painel.c.recursos ?? []).map((r) => (
            <p key={r.resourceId}>
              <strong>
                {r.resourceId}
                {r.tipo ? ` (${r.tipo})` : ''}
              </strong>{' '}
              <select aria-label={`Estado de ${r.resourceId}`} disabled={!podeAlterar} value={estadosNovos[r.resourceId] ?? r.estado} onChange={(e) => setEstadosNovos({ ...estadosNovos, [r.resourceId]: e.target.value })}>
                {estadosDoRecurso(r.estado).map((e) => (
                  <option key={e} value={e}>
                    {e}
                  </option>
                ))}
              </select>
            </p>
          ))}
          {podeAlterar && Object.keys(estadosNovos).length > 0 && (
            <Painel
              titulo="Mudar o estado dos recursos"
              pronto
              fechar={() => setPainel(null)}
              salvar={async (motivo) => {
                for (const [resourceId, estado] of Object.entries(estadosNovos)) {
                  const r = await escrever(perfil, 'PUT', `/v1/simulador/recursos/${encodeURIComponent(resourceId)}/estado`, { estado }, motivo);
                  if (!r.ok) return r.problema;
                }
                await depois('Estado dos recursos mudado.');
                return null;
              }}
            >
              <p>{Object.keys(estadosNovos).length} recurso(s) com estado novo.</p>
            </Painel>
          )}
          <button type="button" onClick={() => setPainel(null)}>
            Fechar
          </button>
        </PainelLateral>
      )}
    </section>
  );
}

interface Receptora {
  organisationId: string;
  nome: string;
  criadaEm?: string;
}

/** T45 — Receptoras do Simulador. As credenciais de teste aparecem só uma vez, na criação, até "Já copiei" (S-08). */
export function ReceptorasDoSimulador({ perfil, podeAlterar }: Props) {
  const { estado, recarregar } = useBff<{ itens: Receptora[] }>(perfil, '/v1/simulador/receptoras');
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState('');
  const [credenciais, setCredenciais] = useState<{ usuario: string; senha: string } | null>(null);
  return (
    <section>
      <Topo
        titulo="Simulador › Receptoras"
        explicacao="As instituições receptoras que podem pedir token aos bancos simulados."
        extra={
          podeAlterar && (
            <button type="button" onClick={() => { setAberto(true); setNome(''); }}>
              + Nova receptora
            </button>
          )
        }
      />
      {credenciais && (
        <div className="aviso" role="alert" aria-label="Credenciais de teste">
          <p>Credenciais de App de homologação. Aparecem uma vez só.</p>
          <p>
            Usuário {credenciais.usuario} · Senha {credenciais.senha}
          </p>
          <button type="button" onClick={() => setCredenciais(null)}>
            Já copiei
          </button>
        </div>
      )}
      {estado.tipo === 'carregando' && <Carregando />}
      {estado.tipo === 'erro' && <ProblemaNaTela problema={estado.problema} tentar={() => void recarregar()} />}
      {estado.tipo === 'pronto' && (
        <table className="tabela" aria-label="Receptoras">
          <thead>
            <tr>
              <th>Nome</th>
              <th>organisationId</th>
              <th>Padrão</th>
            </tr>
          </thead>
          <tbody>
            {estado.dados.itens.map((r) => (
              <tr key={r.organisationId}>
                <th scope="row">{r.nome}</th>
                <td>{r.organisationId}</td>
                <td>{r.organisationId.endsWith('receptora-padrao') ? '✓ padrão' : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {aberto && (
        <Painel
          titulo="Nova receptora"
          pronto={nome.trim().length > 0}
          fechar={() => setAberto(false)}
          salvar={async (motivo) => {
            const r = await escrever<{ usuario: string; senha: string }>(perfil, 'POST', '/v1/simulador/receptoras', { nome: nome.trim() }, motivo);
            if (!r.ok) return r.problema;
            setCredenciais({ usuario: r.dados.usuario, senha: r.dados.senha });
            await recarregar();
            return null;
          }}
        >
          <label className="campo">
            Nome *
            <input value={nome} onChange={(e) => setNome(e.target.value)} />
          </label>
          <p className="explicacao">O organisationId é gerado pelo Simulador.</p>
        </Painel>
      )}
    </section>
  );
}
