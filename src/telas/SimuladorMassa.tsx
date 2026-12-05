import { useEffect, useState, type ReactNode } from 'react';
import { pedir } from '../api/bff';
import type { Problema } from '../api/tipos';
import { Caixas, Carregando, PainelLateral, ProblemaNaTela, Topo, useBff } from '../componentes/Basicos';
import { diaEHora } from '../logica/datas';
import { cabecalhoDoMotivo, conferirMotivo } from '../logica/motivo';
import type { PerfilDeTeste } from '../logica/perfis';
import { PRODUTOS, acoesDoConsentimento, dividirIgual, estadosDoRecurso, gruposDosProdutos, situacaoDoLote, total } from '../logica/simulador';
import { CampoDoMotivo, Recusa } from './Simulador';

type Props = { perfil: PerfilDeTeste; podeAlterar: boolean };
type Metodo = 'POST' | 'PUT' | 'DELETE';

/** Uma escrita no Simulador pelo BFF, com o motivo em X-Motivo (RN35). Devolve o corpo ou o problema. */
export async function escrever<T>(perfil: PerfilDeTeste, metodo: Metodo, caminho: string, corpo: unknown, motivo: string) {
  return pedir<T>(perfil, caminho, { metodo, corpo, cabecalhos: { 'X-Motivo': cabecalhoDoMotivo(motivo) } });
}

/**
 * O painel lateral do padrão de cadastro: os campos, o motivo, Cancelar e Salvar, e o erro embaixo. Embutido, o mesmo
 * conteúdo fica dentro de outro painel, em vez de abrir uma gaveta por cima dele.
 */
export function Painel({
  titulo,
  children,
  pronto,
  salvar,
  fechar,
  rotuloDoSalvar = 'Salvar',
  perigoso = false,
  embutido = false,
}: {
  titulo: string;
  children: ReactNode;
  pronto: boolean;
  salvar: (motivo: string) => Promise<Problema | null>;
  fechar: () => void;
  rotuloDoSalvar?: string;
  perigoso?: boolean;
  embutido?: boolean;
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
  const conteudo = (
    <>
      {embutido ? <h3>{titulo}</h3> : <h2>{titulo}</h2>}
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
    </>
  );
  return embutido ? (
    <div className="embutido" role="group" aria-label={titulo}>
      {conteudo}
    </div>
  ) : (
    <PainelLateral titulo={titulo} fechar={fechar}>
      {conteudo}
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
  consentimentos?: Consentimento[];
}

/** O que a pessoa pode fazer com os consentimentos (ações da antiga T44, que o BFF ainda manda no menu). */
export type AcessoAosConsentimentos = { ver: boolean; alterar: boolean };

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
export function MassaDoSimulador({ perfil, podeAlterar, consentimentos }: Props & { consentimentos: AcessoAosConsentimentos }) {
  const massa = useBff<Massa>(perfil, '/v1/simulador/massa');
  const bancos = useBff<{ itens: { endereco: string; nome: string; situacao: string }[] }>(perfil, '/v1/simulador/bancos');
  const [aba, setAba] = useState<AbaDaMassa>('Clientes');
  const [aviso, setAviso] = useState<string | null>(null);
  const [cliente, setCliente] = useState<string | null>(null);
  const [consentimento, setConsentimento] = useState<string | null>(null);
  const [releitura, setReleitura] = useState(0);
  const ativos = bancos.estado.tipo === 'pronto' ? bancos.estado.dados.itens.filter((b) => b.situacao === 'ativa') : [];
  const recarregar = async (texto: string) => {
    setAviso(texto);
    await massa.recarregar();
  };

  return (
    <section>
      {cliente && consentimento && (
        <PaginaDoConsentimento
          perfil={perfil}
          consentId={consentimento}
          documento={cliente}
          podeAlterar={consentimentos.alterar}
          voltar={() => {
            setConsentimento(null);
            setReleitura((n) => n + 1);
          }}
        />
      )}
      {cliente && (
        <div hidden={consentimento !== null} role="region" aria-label={`Cliente ${cliente}`}>
          <PaginaDoCliente
            key={cliente}
            perfil={perfil}
            documento={cliente}
            podeAlterar={podeAlterar}
            consentimentosLiberados={consentimentos}
            bancos={ativos}
            releitura={releitura}
            abrirConsentimento={setConsentimento}
            voltar={() => setCliente(null)}
          />
        </div>
      )}
      <div hidden={cliente !== null}>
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
          {aba === 'Clientes' && (
            <Clientes
              perfil={perfil}
              podeAlterar={podeAlterar}
              bancos={ativos}
              perfis={massa.estado.dados.perfis}
              podeCriarConsentimento={consentimentos.alterar}
              avisar={recarregar}
              abrirCliente={setCliente}
            />
          )}
          {aba === 'Lotes' && (
            <Lotes perfil={perfil} podeAlterar={podeAlterar} distribuicoes={massa.estado.dados.distribuicoes} bancos={ativos} perfis={massa.estado.dados.perfis} avisar={recarregar} />
          )}
          {aba === 'Distribuições' && (
            <Distribuicoes perfil={perfil} podeAlterar={podeAlterar} distribuicoes={massa.estado.dados.distribuicoes} bancos={ativos} perfis={massa.estado.dados.perfis} avisar={recarregar} />
          )}
          {aba === 'Mundo virtual' && <MundoVirtual perfil={perfil} podeAlterar={podeAlterar} massa={massa.estado.dados} avisar={recarregar} />}
          {aba === 'Ajustes' && <Ajustes perfil={perfil} podeAlterar={podeAlterar} avisar={recarregar} />}
          {aba === 'Limpeza' && <Limpeza perfil={perfil} podeAlterar={podeAlterar} bancos={ativos} avisar={recarregar} />}
        </>
      )}
      </div>
    </section>
  );
}

type Aba = { perfil: PerfilDeTeste; podeAlterar: boolean; avisar: (texto: string) => Promise<void> };
type Banco = { endereco: string; nome: string };

function Clientes({
  perfil,
  podeAlterar,
  bancos,
  perfis,
  podeCriarConsentimento,
  avisar,
  abrirCliente,
}: Aba & {
  bancos: Banco[];
  perfis: { nome: string }[];
  podeCriarConsentimento: boolean;
  abrirCliente: (documento: string) => void;
}) {
  const [banco, setBanco] = useState('');
  // Vazio é "Todos os bancos": o Simulador lista os clientes sem filtrar por banco.
  const escolhido = banco;
  // Vazio é "Todos os lotes"; com banco e lote, só os clientes do lote naquele banco.
  const [lote, setLote] = useState('');
  const lotes = useBff<{ itens: Lote[] }>(perfil, '/v1/simulador/massa/lotes');
  const [versao, setVersao] = useState(0);
  const [inicio, setInicio] = useState(0);
  const [lista, setLista] = useState<{ chave: string; clientes: Cliente[]; temMais: boolean } | null>(null);
  const [problema, setProblema] = useState<Problema | null>(null);
  const [painel, setPainel] = useState<{ tipo: 'avulso' } | null>(null);
  const [documento, setDocumento] = useState('');
  const [tipo, setTipo] = useState('PF');
  const [perfilDeDados, setPerfilDeDados] = useState('');
  const [bancoDoPainel, setBancoDoPainel] = useState('');
  const [comConsentimento, setComConsentimento] = useState(true);

  const chave = `${escolhido}:${lote}:${inicio}:${versao}`;
  useEffect(() => {
    let vivo = true;
    void pedir<{ clientes: Cliente[]; temMais?: boolean }>(perfil, '/v1/simulador/massa/clientes/consultas', {
      metodo: 'POST',
      corpo: { ...(escolhido ? { banco: escolhido } : {}), ...(lote ? { lote } : {}), inicio, quantidade: CLIENTES_POR_PAGINA },
    }).then((r) => {
      if (!vivo) return;
      setProblema(r.ok ? null : r.problema);
      if (r.ok) setLista({ chave, clientes: r.dados.clientes ?? [], temMais: r.dados.temMais === true });
    });
    return () => {
      vivo = false;
    };
  }, [perfil, escolhido, lote, inicio, chave]);

  const abrir = (novo: typeof painel) => {
    setPainel(novo);
    setBancoDoPainel(escolhido || bancos[0]?.endereco || '');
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
            <option value="">Todos os bancos</option>
            {bancos.map((b) => (
              <option key={b.endereco} value={b.endereco}>
                {b.nome}
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          Lote
          <select
            value={lote}
            onChange={(e) => {
              setLote(e.target.value);
              setInicio(0);
            }}
          >
            <option value="">Todos os lotes</option>
            {(lotes.estado.tipo === 'pronto' ? lotes.estado.dados.itens : []).map((l) => (
              <option key={l.id} value={l.id}>
                {l.id} · {l.quantidade} clientes · {new Date(l.data).toLocaleString('pt-BR')}
              </option>
            ))}
          </select>
        </label>
        <form
          className="busca-em-linha"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            abrirCliente(documento.trim());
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
      {lista?.chave === chave && lista.clientes.length === 0 && inicio === 0 && <p className="vazio">{lote ? (escolhido ? 'Este lote não tem clientes neste banco.' : 'Este lote ainda não tem clientes.') : <>{escolhido ? 'Ainda não há massa neste banco.' : 'Ainda não há massa.'} Crie um lote ou um cliente avulso.</>}</p>}
      {lista?.chave === chave && lista.clientes.length > 0 && (
        <table className="tabela" aria-label="Clientes fictícios">
          <thead>
            <tr>
              <th>Documento</th>
              <th>Tipo</th>
              <th>Nome</th>
              <th>Natureza</th>
              <th>Lote</th>
              <th aria-label="Ações" />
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
                  <button type="button" aria-label={`Ver ${c.documento}`} onClick={() => abrirCliente(c.documento)}>
                    Ver
                  </button>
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
      {painel?.tipo === 'avulso' && (
        <Painel
          titulo="Novo cliente avulso"
          pronto={bancoDoPainel.length > 0}
          fechar={() => setPainel(null)}
          salvar={async (motivo) => {
            const r = await escrever<{ cliente?: { documento: string } }>(perfil, 'POST', '/v1/simulador/massa/clientes', { tipo, bancos: [bancoDoPainel], perfil: perfilDeDados || undefined }, motivo);
            if (!r.ok) return r.problema;
            const criado = r.dados.cliente?.documento;
            const texto = `Cliente criado: documento ${criado ?? 'gerado pelo Simulador'}.`;
            // O Simulador cria o avulso sem consentimento (UC06); o portal cria o consentimento logo em seguida.
            const consentimento = podeCriarConsentimento && comConsentimento && criado ? await consentimentoCompleto(perfil, criado, bancoDoPainel, motivo) : '';
            setVersao((v) => v + 1);
            await avisar(consentimento ? `${texto} ${consentimento}` : texto);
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
          {podeCriarConsentimento && (
            <label className="opcao">
              <input type="checkbox" checked={comConsentimento} onChange={(e) => setComConsentimento(e.target.checked)} />
              Criar também um consentimento neste banco, com os produtos do cliente, as permissões que os cobrem, a primeira receptora e prazo de 12 meses
            </label>
          )}
        </Painel>
      )}
    </>
  );
}

/**
 * A página de um cliente fictício, agrupada por banco: em cada banco, os produtos do cliente e os consentimentos que os
 * compartilham (RN80). O consentimento abre numa página própria; "Voltar para a lista" devolve a lista como estava.
 */
function PaginaDoCliente({
  perfil,
  documento,
  podeAlterar,
  consentimentosLiberados,
  bancos,
  releitura,
  abrirConsentimento,
  voltar,
}: {
  perfil: PerfilDeTeste;
  documento: string;
  podeAlterar: boolean;
  consentimentosLiberados: AcessoAosConsentimentos;
  bancos: Banco[];
  releitura: number;
  abrirConsentimento: (consentId: string) => void;
  voltar: () => void;
}) {
  const [detalhe, setDetalhe] = useState<DetalheDoCliente | null>(null);
  const [problema, setProblema] = useState<Problema | null>(null);
  const [leitura, setLeitura] = useState(0);
  const [novoNoBanco, setNovoNoBanco] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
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
  }, [perfil, documento, leitura, releitura]);
  const cliente = detalhe?.cliente;
  const recursos = detalhe?.recursos ?? [];
  const consentimentos = detalhe?.consentimentos ?? [];
  const nomeDoBanco = (endereco: string) => bancos.find((b) => b.endereco === endereco)?.nome ?? endereco;
  const enderecos = [...new Set([...recursos.map((r) => r.banco), ...consentimentos.map((c) => c.banco)])];
  // Criar consentimento cria também os produtos dele, na massa: precisa das duas permissões.
  const podeCriar = podeAlterar && consentimentosLiberados.alterar && cliente !== undefined && cliente.natureza !== 'virtual';
  return (
    <>
      <div className="topo-da-tela">
        <div>
          <p className="trilha">
            <button type="button" className="link" onClick={voltar}>
              ‹ Voltar para a lista de clientes
            </button>
          </p>
          <h1>Cliente {documento}</h1>
        </div>
        {podeCriar && (
          <button type="button" onClick={() => setNovoNoBanco(bancos[0]?.endereco ?? '')}>
            + Novo consentimento
          </button>
        )}
      </div>
      {problema && <ProblemaNaTela problema={problema} />}
      {!problema && !detalhe && <Carregando />}
      <Aviso texto={aviso} />
      {cliente && (
        <>
          <dl className="ficha bloco" aria-label="Dados do cliente">
            <dt>Nome</dt>
            <dd>{cliente.nome ?? '—'}</dd>
            <dt>Tipo</dt>
            <dd>{cliente.tipo ?? '—'}</dd>
            <dt>Natureza</dt>
            <dd>{cliente.natureza ?? '—'}</dd>
            <dt>Lote</dt>
            <dd>{cliente.loteId ?? '—'}</dd>
          </dl>
          <p className="explicacao">
            Como no Open Finance, o consentimento nasce com os produtos que compartilha: ao criar um, você escolhe os produtos e o portal cria tudo junto.
          </p>
          {enderecos.length === 0 && <p className="vazio">Este cliente ainda não tem produto nem consentimento.</p>}
          {enderecos.map((endereco) => {
            const produtos = recursos.filter((r) => r.banco === endereco);
            const doBanco = consentimentos.filter((c) => c.banco === endereco);
            return (
              <section key={endereco} className="banco-do-cliente" aria-label={`No ${nomeDoBanco(endereco)}`}>
                <h3>{nomeDoBanco(endereco)}</h3>
                <h4>Produtos ({produtos.length})</h4>
                {produtos.length === 0 ? (
                  <p className="vazio">Sem produto neste banco.</p>
                ) : (
                  <table className="tabela" aria-label={`Produtos no ${nomeDoBanco(endereco)}`}>
                    <thead>
                      <tr>
                        <th>Produto</th>
                        <th>Estado</th>
                        <th>Perfil</th>
                        <th>Saldo inicial</th>
                      </tr>
                    </thead>
                    <tbody>
                      {produtos.map((r) => (
                        <tr key={r.resourceId}>
                          <th scope="row" title={r.resourceId}>
                            {r.produto} <span className="explicacao">{r.tipo}</span>
                          </th>
                          <td>{r.estado}</td>
                          <td>{r.perfil}</td>
                          <td>{formatarReais(r.saldoInicial)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                <h4>Consentimentos ({doBanco.length})</h4>
                {doBanco.length === 0 ? (
                  <p className="vazio">Sem consentimento neste banco.</p>
                ) : (
                  <ul className="lista-de-consentimentos" aria-label={`Consentimentos no ${nomeDoBanco(endereco)}`}>
                    {doBanco.map((c) => (
                      <li key={c.consentId}>
                        {consentimentosLiberados.ver ? (
                          <button type="button" className="link" aria-label={`Abrir ${c.consentId}`} onClick={() => abrirConsentimento(c.consentId)}>
                            {c.consentId}
                          </button>
                        ) : (
                          <span>{c.consentId}</span>
                        )}
                        <span className="explicacao">
                          {c.estado} · {(c.permissoes ?? []).length} permissões
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {podeCriar && (
                  <div className="acoes">
                    <button type="button" aria-label={`Novo consentimento no ${nomeDoBanco(endereco)}`} onClick={() => setNovoNoBanco(endereco)}>
                      + Novo consentimento
                    </button>
                  </div>
                )}
              </section>
            );
          })}
        </>
      )}
      {novoNoBanco !== null && (
        <NovoConsentimento
          perfil={perfil}
          documento={documento}
          bancos={bancos}
          bancoInicial={novoNoBanco}
          fechar={() => setNovoNoBanco(null)}
          criado={(texto) => {
            setAviso(texto);
            setLeitura((n) => n + 1);
          }}
        />
      )}
    </>
  );
}

/** Um valor em reais, no formato brasileiro; sem valor, um traço. */
function formatarReais(valor: number | null | undefined): string {
  return typeof valor === 'number' ? valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '—';
}

function Lotes({ perfil, podeAlterar, distribuicoes, bancos, perfis, avisar }: Aba & { distribuicoes: Distribuicao[]; bancos: Banco[]; perfis: { nome: string }[] }) {
  const { estado, recarregar } = useBff<{ itens: Lote[] }>(perfil, '/v1/simulador/massa/lotes');
  const [painel, setPainel] = useState<{ tipo: 'novo' } | { tipo: 'cancelar'; lote: Lote } | null>(null);
  const [quantidade, setQuantidade] = useState('100');
  const [distribuicao, setDistribuicao] = useState('');
  const [consentimentos, setConsentimentos] = useState('1');
  const [semente, setSemente] = useState('');
  const [pesosDosPerfis, setPesosDosPerfis] = useState<Record<string, number>>({});
  const quantos = Number(quantidade);
  const pesosOk = distribuicao !== '' || total(pesosDosPerfis) === 100;
  const abrirNovo = () => {
    // Começa como antes, todo mundo cliente comum; os outros perfis aparecem zerados para dividir.
    setPesosDosPerfis(Object.fromEntries(perfis.map((p) => [p.nome, p.nome === 'cliente-comum' ? 100 : 0])));
    setPainel({ tipo: 'novo' });
  };
  return (
    <>
      {podeAlterar && (
        <div className="acoes">
          <button type="button" onClick={abrirNovo}>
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
          pronto={Number.isInteger(quantos) && quantos > 0 && pesosOk}
          fechar={() => setPainel(null)}
          salvar={async (motivo) => {
            const pedido = {
              quantidade: quantos,
              consentimentosPorCliente: Number(consentimentos) || 1,
              ...(semente ? { semente: Number(semente) } : {}),
              ...(distribuicao
                ? { distribuicaoNome: distribuicao }
                : { distribuicao: { bancos: dividirIgual(bancos.map((b) => b.endereco)), perfis: Object.fromEntries(Object.entries(pesosDosPerfis).filter(([, p]) => p > 0)) } }),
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
          {distribuicao === '' && (
            <>
              <Pesos titulo="Por perfil de dados (%)" pesos={pesosDosPerfis} mudar={setPesosDosPerfis} />
              <p className="nota">Cada perfil diz quais produtos o cliente pode ter. O cliente-completo tem os 12; o produto só nasce se o banco o oferecer.</p>
            </>
          )}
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
    return <p className="vazio">Só a Engenharia limpa a massa.</p>;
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

type OpcoesDoConsentimento = { grupos: { nome: string; permissoes: string[] }[]; receptoras: { organisationId: string; nome: string }[] };

/**
 * Cria, para o cliente no banco, um consentimento com os produtos que ele tem ali: as permissões que cobrem esses produtos
 * (o cadastro sempre), a primeira receptora e 12 meses. Devolve a frase para o aviso, de sucesso ou de falha; o cliente já
 * existe nos dois casos.
 */
async function consentimentoCompleto(perfil: PerfilDeTeste, documento: string, banco: string, motivo: string): Promise<string> {
  const falhou = (porque: string) => `O consentimento não foi criado (${porque}); crie pela página do cliente.`;
  const o = await pedir<OpcoesDoConsentimento>(perfil, '/v1/simulador/consentimentos/opcoes', { metodo: 'POST', corpo: { cliente: documento, banco } });
  if (!o.ok) return falhou(o.problema.detail ?? o.problema.title);
  const c = await pedir<DetalheDoCliente>(perfil, '/v1/simulador/massa/clientes/consultas', { metodo: 'POST', corpo: { documento } });
  if (!c.ok) return falhou(c.problema.detail ?? c.problema.title);
  const produtos = (c.dados.recursos ?? []).filter((r) => r.banco === banco).map((r) => r.produto);
  const grupos = gruposDosProdutos(o.dados.grupos.map((g) => g.nome), produtos);
  const permissoes = [...new Set(o.dados.grupos.filter((g) => grupos.includes(g.nome)).flatMap((g) => g.permissoes))];
  const receptora = o.dados.receptoras[0]?.organisationId;
  if (!receptora || permissoes.length === 0) return falhou(receptora ? 'o banco não oferece permissões para os produtos do cliente' : 'não há receptora cadastrada');
  const r = await escrever<{ consentId?: string }>(perfil, 'POST', '/v1/simulador/consentimentos', { cliente: documento, banco, receptora, permissoes, prazoMeses: 12 }, motivo);
  if (!r.ok) return falhou(r.problema.detail ?? r.problema.title);
  return `Consentimento criado${r.dados.consentId ? `: ${r.dados.consentId}` : ''}.`;
}

type Recurso = NonNullable<DetalheDoCliente['recursos']>[number];

/**
 * "+ Novo consentimento": como no Open Finance, o consentimento nasce com os produtos que compartilha. O produto é do
 * cliente no banco: o que ele já tem é reaproveitado (dois consentimentos apontam para o mesmo recurso), e só o que falta
 * é criado. Em seguida, o consentimento leva só esses produtos (as contas e os cartões escolhidos) e as permissões que os
 * cobrem. Se o consentimento falhar, os produtos já criados ficam guardados e o próximo Salvar só cria o consentimento.
 */
function NovoConsentimento({
  perfil,
  documento,
  bancos,
  bancoInicial,
  fechar,
  criado,
}: {
  perfil: PerfilDeTeste;
  documento: string;
  bancos: Banco[];
  bancoInicial: string;
  fechar: () => void;
  criado: (texto: string) => void;
}) {
  const [banco, setBanco] = useState(bancoInicial);
  const [produtos, setProdutos] = useState<string[]>([]);
  const [novos, setNovos] = useState<Recurso[]>([]);
  const [existentes, setExistentes] = useState<Recurso[]>([]);
  const [opcoes, setOpcoes] = useState<OpcoesDoConsentimento | null>(null);
  const [problema, setProblema] = useState<Problema | null>(null);
  const [grupos, setGrupos] = useState<string[]>([]);
  const [receptora, setReceptora] = useState('');
  const [prazo, setPrazo] = useState('12');
  useEffect(() => {
    let vivo = true;
    setOpcoes(null);
    void pedir<OpcoesDoConsentimento>(perfil, '/v1/simulador/consentimentos/opcoes', { metodo: 'POST', corpo: { cliente: documento, banco } }).then((r) => {
      if (!vivo) return;
      setProblema(r.ok ? null : r.problema);
      setOpcoes(r.ok ? r.dados : null);
      setReceptora(r.ok ? (r.dados.receptoras[0]?.organisationId ?? '') : '');
      // Sem produto marcado ainda, só o cadastro; os grupos de cada produto entram quando ele é marcado.
      setGrupos(r.ok ? gruposDosProdutos(r.dados.grupos.map((g) => g.nome), []) : []);
    });
    setExistentes([]);
    void pedir<DetalheDoCliente>(perfil, '/v1/simulador/massa/clientes/consultas', { metodo: 'POST', corpo: { documento } }).then((r) => {
      if (vivo && r.ok) setExistentes((r.dados.recursos ?? []).filter((x) => x.banco === banco));
    });
    return () => {
      vivo = false;
    };
  }, [perfil, documento, banco]);
  const nomesDosGrupos = (opcoes?.grupos ?? []).map((g) => g.nome);
  const mudarProdutos = (marcados: string[]) => {
    setProdutos(marcados);
    setGrupos(gruposDosProdutos(nomesDosGrupos, [...marcados, ...novos.map((r) => r.produto)]));
  };
  const permissoes = [...new Set((opcoes?.grupos ?? []).filter((g) => grupos.includes(g.nome)).flatMap((g) => g.permissoes))];
  const temProduto = produtos.length > 0 || novos.length > 0;
  const recursosNoBanco = async () => {
    const r = await pedir<DetalheDoCliente>(perfil, '/v1/simulador/massa/clientes/consultas', { metodo: 'POST', corpo: { documento } });
    return r.ok ? { ok: true as const, recursos: (r.dados.recursos ?? []).filter((x) => x.banco === banco) } : r;
  };
  return (
    <Painel
      titulo="Novo consentimento"
      pronto={temProduto && permissoes.length > 0 && receptora.length > 0}
      rotuloDoSalvar="Criar consentimento"
      fechar={fechar}
      salvar={async (motivo) => {
        let criados = novos;
        let reaproveitados: Recurso[] = [];
        if (produtos.length > 0) {
          const antes = await recursosNoBanco();
          if (!antes.ok) return antes.problema;
          const ja = new Set(antes.recursos.map((r) => r.resourceId));
          // O que o cliente já tem no banco entra no consentimento como está; só o que falta é criado.
          reaproveitados = produtos.flatMap((codigo) => antes.recursos.filter((r) => r.produto === codigo).slice(0, 1));
          const faltam = produtos.filter((codigo) => !reaproveitados.some((r) => r.produto === codigo));
          // O BFF recebe um produto por pedido: vão um a um, e o primeiro recusado para o resto.
          let recusa: Problema | null = null;
          const feitos: string[] = [];
          for (const codigo of faltam) {
            const r = await escrever(perfil, 'POST', '/v1/simulador/massa/clientes/produtos', { documento, banco, produto: codigo }, motivo);
            if (!r.ok) {
              recusa = r.problema;
              break;
            }
            feitos.push(codigo);
          }
          if (feitos.length > 0) {
            const depois = await recursosNoBanco();
            if (!depois.ok) return depois.problema;
            criados = [...novos, ...depois.recursos.filter((r) => !ja.has(r.resourceId))];
          }
          if (recusa) {
            // Os reaproveitados e os criados ficam guardados; o que foi recusado continua marcado.
            setNovos([...criados, ...reaproveitados]);
            setProdutos(faltam.filter((p) => !feitos.includes(p)));
            return recusa;
          }
        }
        const doConsentimento = [...criados, ...reaproveitados];
        const ids = (tipo: string) => doConsentimento.filter((r) => r.tipo === tipo).map((r) => r.resourceId);
        const contas = ids('ACCOUNT');
        const cartoes = ids('CREDIT_CARD_ACCOUNT');
        const r = await escrever<{ consentId?: string }>(
          perfil,
          'POST',
          '/v1/simulador/consentimentos',
          { cliente: documento, banco, receptora, permissoes, ...(contas.length ? { contas } : {}), ...(cartoes.length ? { cartoes } : {}), ...(prazo ? { prazoMeses: Number(prazo) } : {}) },
          motivo,
        );
        if (!r.ok) {
          setNovos(doConsentimento);
          setProdutos([]);
          return r.problema;
        }
        const quantos = doConsentimento.length === 1 ? '1 produto' : `${doConsentimento.length} produtos`;
        criado(`Consentimento criado${r.dados.consentId ? `: ${r.dados.consentId}` : ''}, com ${quantos}${reaproveitados.length ? ` (${reaproveitados.length} que o cliente já tinha)` : ''}.`);
        return null;
      }}
    >
      <p>
        Para o cliente {documento}. O produto que o cliente já tem no banco é reaproveitado, sem duplicar; o que falta é criado.
      </p>
      <label className="campo">
        Banco *
        <select value={banco} disabled={novos.length > 0} onChange={(e) => {
            setBanco(e.target.value);
            setProdutos([]);
          }}
        >
          {bancos.map((b) => (
            <option key={b.endereco} value={b.endereco}>
              {b.nome}
            </option>
          ))}
        </select>
      </label>
      {problema && <ProblemaNaTela problema={problema} />}
      {!problema && !opcoes && <Carregando />}
      {opcoes && (
        <>
          {novos.length > 0 && (
            <p className="explicacao">
              Já separados para este consentimento: {novos.map((r) => r.produto).join(', ')}. Eles entram junto com os que você marcar.
            </p>
          )}
          <Caixas
            legenda="Produtos *"
            catalogo={PRODUTOS.map((p) => ({ codigo: p.codigo, rotulo: existentes.some((r) => r.produto === p.codigo) ? `${p.rotulo} (já tem)` : p.rotulo }))}
            marcados={produtos}
            mudar={mudarProdutos}
          />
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
          <Caixas legenda="Permissões *" catalogo={opcoes.grupos.map((g) => ({ codigo: g.nome, rotulo: g.nome }))} marcados={grupos} mudar={setGrupos} />
          <p className="explicacao">As permissões são marcadas conforme os produtos; o cadastro do cliente vai sempre.</p>
          {!temProduto && <p className="explicacao">Marque ao menos um produto para criar o consentimento.</p>}
          {temProduto && permissoes.length === 0 && <p className="explicacao">Marque ao menos uma permissão para criar o consentimento.</p>}
          {opcoes.receptoras.length === 0 && <p className="explicacao">Não há receptora cadastrada para este banco.</p>}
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
  );
}

/** O detalhe de um consentimento, como o Simulador devolve na leitura por consentId. */
interface DetalheDoConsentimento extends Consentimento {
  cliente?: string;
  criadoEm?: string;
  expiraEm?: string | null;
  atualizadoEm?: string | null;
  rejeitadoPor?: string | null;
  razao?: string | null;
  loteId?: string | null;
  natureza?: string;
}

const ROTULO_DA_ACAO = { revogar: 'Revogar', aprovar: 'Aprovar alçada', recusar: 'Recusar alçada' } as const;

/**
 * A página de um consentimento (antes, a T44 inteira): o resumo, todas as permissões, os recursos com o estado de cada
 * um e as ações do estado. Abre a partir da gaveta do cliente e volta para ela.
 */
function PaginaDoConsentimento({
  perfil,
  consentId,
  documento,
  podeAlterar,
  voltar,
}: {
  perfil: PerfilDeTeste;
  consentId: string;
  documento: string;
  podeAlterar: boolean;
  voltar: () => void;
}) {
  const [leitura, setLeitura] = useState(0);
  const [estado, setEstado] = useState<{ tipo: 'carregando' } | { tipo: 'erro'; problema: Problema } | { tipo: 'pronto'; c: DetalheDoConsentimento }>({ tipo: 'carregando' });
  const [aviso, setAviso] = useState<string | null>(null);
  const [acao, setAcao] = useState<'revogar' | 'aprovar' | 'recusar' | null>(null);
  const [quem, setQuem] = useState<'cliente' | 'banco'>('cliente');
  const [estadosNovos, setEstadosNovos] = useState<Record<string, string>>({});
  useEffect(() => {
    let vivo = true;
    void pedir<DetalheDoConsentimento>(perfil, `/v1/simulador/consentimentos/${encodeURIComponent(consentId)}`).then((r) => {
      if (!vivo) return;
      setEstado(r.ok ? { tipo: 'pronto', c: r.dados } : { tipo: 'erro', problema: r.problema });
    });
    return () => {
      vivo = false;
    };
  }, [perfil, consentId, leitura]);
  const depois = (texto: string) => {
    setAviso(texto);
    setEstadosNovos({});
    setLeitura((n) => n + 1);
  };
  const c = estado.tipo === 'pronto' ? estado.c : null;
  const recursos = c?.recursos ?? [];
  return (
    <>
      <div className="topo-da-tela">
        <div>
          <p className="trilha">
            <button type="button" className="link" onClick={voltar}>
              ‹ Voltar para o cliente {documento}
            </button>
          </p>
          <h1>Consentimento {consentId}</h1>
        </div>
      </div>
      <Aviso texto={aviso} />
      {estado.tipo === 'carregando' && <Carregando />}
      {estado.tipo === 'erro' && <ProblemaNaTela problema={estado.problema} tentar={() => setLeitura((n) => n + 1)} />}
      {c && (
        <>
          <div className="bloco">
            <dl className="ficha" aria-label="Resumo do consentimento">
              <dt>Estado</dt>
              <dd>{c.estado}</dd>
              <dt>Banco</dt>
              <dd>{c.banco}</dd>
              <dt>Cliente</dt>
              <dd>{c.cliente ?? documento}</dd>
              <dt>Receptora</dt>
              <dd>{c.receptora ?? 'Sem receptora fixa (vem do token)'}</dd>
              <dt>Criado em</dt>
              <dd>{c.criadoEm ? diaEHora(c.criadoEm) : '—'}</dd>
              <dt>Expira em</dt>
              <dd>{c.expiraEm ? diaEHora(c.expiraEm) : 'Sem prazo'}</dd>
              {c.rejeitadoPor && (
                <>
                  <dt>Rejeitado por</dt>
                  <dd>
                    {c.rejeitadoPor}
                    {c.razao ? ` · ${c.razao}` : ''}
                  </dd>
                </>
              )}
              {c.loteId && (
                <>
                  <dt>Lote</dt>
                  <dd>{c.loteId}</dd>
                </>
              )}
            </dl>
            {podeAlterar && acoesDoConsentimento(c.estado).length > 0 && (
              <div className="acoes">
                {acoesDoConsentimento(c.estado).map((a) => (
                  <button key={a} type="button" className={a === 'revogar' ? 'perigo' : undefined} onClick={() => setAcao(a)}>
                    {ROTULO_DA_ACAO[a]}
                  </button>
                ))}
              </div>
            )}
          </div>
          <h2>Permissões ({(c.permissoes ?? []).length})</h2>
          <ul className="etiquetas" aria-label="Permissões do consentimento">
            {(c.permissoes ?? []).map((permissao) => (
              <li key={permissao}>{permissao}</li>
            ))}
          </ul>
          <h2>Recursos ({recursos.length})</h2>
          {recursos.length === 0 ? (
            <p className="vazio">Sem recursos neste consentimento.</p>
          ) : (
            <table className="tabela" aria-label="Recursos do consentimento">
              <thead>
                <tr>
                  <th>Recurso</th>
                  <th>Tipo</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {recursos.map((r) => (
                  <tr key={r.resourceId}>
                    <th scope="row">{r.resourceId}</th>
                    <td>{r.tipo ?? '—'}</td>
                    <td>
                      <select
                        aria-label={`Estado de ${r.resourceId}`}
                        disabled={!podeAlterar}
                        value={estadosNovos[r.resourceId] ?? r.estado}
                        onChange={(e) => setEstadosNovos({ ...estadosNovos, [r.resourceId]: e.target.value })}
                      >
                        {estadosDoRecurso(r.estado).map((e) => (
                          <option key={e} value={e}>
                            {e}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {podeAlterar && Object.keys(estadosNovos).length > 0 && (
            <Painel
              titulo="Mudar o estado dos recursos"
              embutido
              pronto
              fechar={() => setEstadosNovos({})}
              salvar={async (motivo) => {
                for (const [resourceId, novo] of Object.entries(estadosNovos)) {
                  const r = await escrever(perfil, 'PUT', `/v1/simulador/recursos/${encodeURIComponent(resourceId)}/estado`, { estado: novo }, motivo);
                  if (!r.ok) return r.problema;
                }
                depois('Estado dos recursos mudado.');
                return null;
              }}
            >
              <p>{Object.keys(estadosNovos).length} recurso(s) com estado novo.</p>
            </Painel>
          )}
          {acao && (
            <Painel
              titulo={`${acao === 'revogar' ? 'Revogar' : acao === 'aprovar' ? 'Aprovar alçada de' : 'Recusar alçada de'} ${consentId}`}
              pronto
              perigoso={acao === 'revogar'}
              fechar={() => setAcao(null)}
              salvar={async (motivo) => {
                const id = encodeURIComponent(consentId);
                const caminho = acao === 'revogar' ? `/v1/simulador/consentimentos/${id}/revogacao` : `/v1/simulador/consentimentos/${id}/alcada/${acao === 'aprovar' ? 'aprovacao' : 'recusa'}`;
                const r = await escrever(perfil, 'POST', caminho, acao === 'revogar' && quem === 'banco' ? { motivo: 'fraude' } : {}, motivo);
                if (!r.ok) return r.problema;
                depois('Consentimento mudado.');
                return null;
              }}
            >
              {acao === 'revogar' ? (
                <label className="campo">
                  Quem revoga
                  <select value={quem} onChange={(e) => setQuem(e.target.value as 'cliente' | 'banco')}>
                    <option value="cliente">O cliente (USER)</option>
                    <option value="banco">O banco, por suspeita de fraude (ASPSP)</option>
                  </select>
                </label>
              ) : (
                <p>A decisão do titular simulado na alçada múltipla do consentimento.</p>
              )}
            </Painel>
          )}
        </>
      )}
    </>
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
