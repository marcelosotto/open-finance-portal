import { useState, type ReactNode } from 'react';
import { pedir } from '../api/bff';
import type { Problema } from '../api/tipos';
import { Carregando, PainelLateral, ProblemaNaTela, Topo, useBff } from '../componentes/Basicos';
import {
  ANOMALIAS,
  FALHAS,
  INDISPONIBILIDADES,
  LANCAMENTOS,
  PERFIS_DE_COMPORTAMENTO,
  PUBLICOS,
  TIPOS_DE_EFEITO,
  bancosPorPerfil,
  campoDeData,
  camposDoEfeito,
  dataDoCampo,
  descreverAlcance,
  descreverEfeito,
  descreverPeriodo,
  efeitoCompleto,
  efeitoDosCampos,
  marcar,
  nomeDaCopia,
  nomeDoComportamento,
  nomeValido,
  periodoValido,
  produtosEmPalavras,
  reais,
  resumoDoComportamento,
  rotulo,
  type CamposDoEfeito,
  type Efeito,
} from '../logica/cadastros';
import { cabecalhoDoMotivo } from '../logica/motivo';
import type { PerfilDeTeste } from '../logica/perfis';
import { PRODUTOS } from '../logica/simulador';
import { Aviso, Painel, escrever } from './SimuladorMassa';

type Props = { perfil: PerfilDeTeste; podeAlterar: boolean };

const ITEM = '/v1/configuracao/itens/';
const COLECAO = '/v1/configuracao/colecoes/';
const APLICADA = 'Mudança aplicada. A coleta reage nos próximos minutos.';

interface Item<T> {
  versao: string;
  valor: T;
}

/** Lê o item com a versão (o resumo do valor, calculado pelo BFF), para mandar a mudança com If-Match (RN31). */
async function lerItem<T>(perfil: PerfilDeTeste, chave: string) {
  return pedir<Item<T>>(perfil, ITEM + chave);
}

/** Lê a versão atual e manda a mudança com If-Match e X-Motivo; devolve o problema ou nulo. */
async function mudar(perfil: PerfilDeTeste, chave: string, valor: Record<string, unknown>, motivo: string, versao?: string): Promise<Problema | null> {
  let atual = versao;
  if (atual === undefined) {
    const lido = await lerItem(perfil, chave);
    if (!lido.ok) {
      return lido.problema;
    }
    atual = lido.dados.versao;
  }
  const resposta = await pedir(perfil, ITEM + chave, {
    metodo: 'PUT',
    corpo: { valor },
    cabecalhos: { 'If-Match': atual, 'X-Motivo': cabecalhoDoMotivo(motivo) },
  });
  return resposta.ok ? null : resposta.problema;
}

/** O painel em leitura, para a Engenharia ("Ver"): os mesmos campos, sem motivo e sem Salvar. */
function PainelDeLeitura({ titulo, children, fechar }: { titulo: string; children: ReactNode; fechar: () => void }) {
  return (
    <PainelLateral titulo={titulo} fechar={fechar}>
      <h2>{titulo}</h2>
      <fieldset disabled>{children}</fieldset>
      <div className="acoes">
        <button type="button" onClick={fechar}>
          Fechar
        </button>
      </div>
    </PainelLateral>
  );
}

/** Caixas de marcar de um catálogo, com "marcar todos" e "limpar". */
function Caixas({ legenda, catalogo, marcados, mudar }: { legenda: string; catalogo: readonly { codigo: string; rotulo: string }[]; marcados: string[]; mudar: (m: string[]) => void }) {
  return (
    <fieldset>
      <legend>{legenda}</legend>
      <div className="acoes">
        <button type="button" onClick={() => mudar(catalogo.map((c) => c.codigo))}>
          Marcar todos
        </button>
        <button type="button" onClick={() => mudar([])}>
          Limpar
        </button>
      </div>
      {catalogo.map((c) => (
        <label key={c.codigo} className="opcao">
          <input type="checkbox" checked={marcados.includes(c.codigo)} onChange={(e) => mudar(marcar(catalogo, marcados, c.codigo, e.target.checked))} />
          {c.rotulo}
        </label>
      ))}
    </fieldset>
  );
}

// ---------------------------------------------------------------- T40

interface BancoNaLista {
  endereco: string;
  nome: string;
  perfil: string;
  situacao: string;
  anomaliasLigadas?: string[];
  publico?: string | null;
  produtos?: string[] | null;
}

interface ValorDoBanco {
  endereco: string;
  nome: string;
  perfil: string;
  situacao: string;
  publico: string | null;
  produtos: string[];
  limites: { qca: number | null; capacidadeTps: number | null; limiteOperacionalLigado: boolean | null };
}

interface RascunhoDoBanco {
  nome: string;
  perfil: string;
  publico: string;
  produtos: string[];
  qca: string;
  capacidade: string;
  limiteOperacional: boolean;
}

type PainelDoBanco =
  | { tipo: 'novo' }
  | { tipo: 'editar' | 'ver'; banco: BancoNaLista; item: Item<ValorDoBanco> }
  | { tipo: 'inativar' | 'reativar'; banco: BancoNaLista };

const BANCO_NOVO: RascunhoDoBanco = { nome: '', perfil: 'estavel', publico: 'ambos', produtos: ['contas'], qca: '0', capacidade: '300', limiteOperacional: true };

function rascunhoDoBanco(valor: ValorDoBanco): RascunhoDoBanco {
  return {
    nome: valor.nome,
    perfil: valor.perfil,
    publico: valor.publico ?? 'ambos',
    produtos: valor.produtos,
    qca: String(valor.limites.qca ?? 0),
    capacidade: String(valor.limites.capacidadeTps ?? 300),
    limiteOperacional: valor.limites.limiteOperacionalLigado ?? true,
  };
}

function CamposDoBanco({ rascunho, mudar, perfis, endereco, avancado }: { rascunho: RascunhoDoBanco; mudar: (r: RascunhoDoBanco) => void; perfis: string[]; endereco?: string; avancado: boolean }) {
  const opcoes = perfis.includes(rascunho.perfil) ? perfis : [rascunho.perfil, ...perfis];
  return (
    <>
      <label className="campo">
        Nome *
        <input value={rascunho.nome} onChange={(e) => mudar({ ...rascunho, nome: e.target.value })} maxLength={80} />
      </label>
      {endereco && (
        <p className="explicacao">
          Endereço: <code>{endereco}</code> (gerado do nome)
        </p>
      )}
      <label className="campo">
        Perfil de comportamento
        <select value={rascunho.perfil} onChange={(e) => mudar({ ...rascunho, perfil: e.target.value })}>
          {opcoes.map((p) => (
            <option key={p} value={p}>
              {nomeDoComportamento(p)}
              {PERFIS_DE_COMPORTAMENTO[p] ? ` — ${PERFIS_DE_COMPORTAMENTO[p].descricao}` : ''}
            </option>
          ))}
        </select>
      </label>
      <fieldset>
        <legend>Público atendido</legend>
        {PUBLICOS.map((p) => (
          <label key={p.codigo} className="opcao">
            <input type="radio" name="publico" checked={rascunho.publico === p.codigo} onChange={() => mudar({ ...rascunho, publico: p.codigo })} />
            {p.rotulo}
          </label>
        ))}
      </fieldset>
      <Caixas legenda="Produtos oferecidos" catalogo={PRODUTOS} marcados={rascunho.produtos} mudar={(produtos) => mudar({ ...rascunho, produtos })} />
      {avancado && (
        <details>
          <summary>Avançado</summary>
          <label className="campo">
            QCA
            <input type="number" min={0} value={rascunho.qca} onChange={(e) => mudar({ ...rascunho, qca: e.target.value })} />
          </label>
          <label className="campo">
            Capacidade (requisições por segundo)
            <input type="number" min={300} value={rascunho.capacidade} onChange={(e) => mudar({ ...rascunho, capacidade: e.target.value })} />
            <span className="explicacao">Mínimo 300.</span>
          </label>
          <label className="opcao">
            <input type="checkbox" checked={rascunho.limiteOperacional} onChange={(e) => mudar({ ...rascunho, limiteOperacional: e.target.checked })} />
            Limite operacional ligado
          </label>
        </details>
      )}
    </>
  );
}

function bancoPronto(r: RascunhoDoBanco, avancado: boolean): boolean {
  return r.nome.trim().length > 0 && r.produtos.length > 0 && (!avancado || (Number(r.qca) >= 0 && Number(r.capacidade) >= 300));
}

/** T40 — Bancos simulados: lista, "+ Novo banco", Editar, Inativar e Reativar; a Engenharia vê com "Ver". */
export function BancosSimulados({ perfil, podeAlterar }: Props) {
  const bancos = useBff<{ itens: BancoNaLista[] }>(perfil, '/v1/simulador/bancos');
  const perfis = useBff<{ comportamento: { nome: string }[] }>(perfil, '/v1/simulador/perfis');
  const [painel, setPainel] = useState<PainelDoBanco | null>(null);
  const [rascunho, setRascunho] = useState<RascunhoDoBanco>(BANCO_NOVO);
  const [aviso, setAviso] = useState<string | null>(null);
  const [erro, setErro] = useState<Problema | null>(null);
  const nomesDosPerfis = perfis.estado.tipo === 'pronto' ? perfis.estado.dados.comportamento.map((p) => p.nome) : [];

  const abrirItem = async (tipo: 'editar' | 'ver', banco: BancoNaLista) => {
    setErro(null);
    const lido = await lerItem<ValorDoBanco>(perfil, `simulador.instituicoes.${banco.endereco}`);
    if (!lido.ok) {
      setErro(lido.problema);
      return;
    }
    setRascunho(rascunhoDoBanco(lido.dados.valor));
    setPainel({ tipo, banco, item: lido.dados });
  };

  const concluir = async (texto: string) => {
    setAviso(texto);
    await bancos.recarregar();
  };

  const salvar = async (motivo: string): Promise<Problema | null> => {
    const p = painel!;
    if (p.tipo === 'novo') {
      const r = await escrever(perfil, 'POST', COLECAO + 'simulador.instituicoes', {
        valor: { nome: rascunho.nome.trim(), perfil: rascunho.perfil, publico: rascunho.publico, produtos: rascunho.produtos },
      }, motivo);
      if (!r.ok) {
        return r.problema;
      }
      await concluir('Banco criado. Os limites ficam no padrão; mude em Editar, na seção Avançado.');
      return null;
    }
    if (p.tipo === 'inativar') {
      const r = await escrever<{ resultado: { resultado: string } }>(perfil, 'DELETE', ITEM + `simulador.instituicoes.${p.banco.endereco}`, undefined, motivo);
      if (!r.ok) {
        return r.problema;
      }
      await concluir(r.dados.resultado.resultado === 'apagada' ? `${p.banco.nome} não tinha clientes e foi apagado.` : `${p.banco.nome} ficou inativo e responde 503.`);
      return null;
    }
    const chave = `simulador.instituicoes.${p.banco.endereco}`;
    const recusa =
      p.tipo === 'reativar'
        ? await mudar(perfil, chave, { situacao: 'ativa' }, motivo)
        : await mudar(
            perfil,
            chave,
            {
              nome: rascunho.nome.trim(),
              perfil: rascunho.perfil,
              publico: rascunho.publico,
              produtos: rascunho.produtos,
              limites: { qca: Number(rascunho.qca), capacidadeTps: Number(rascunho.capacidade), limiteOperacionalLigado: rascunho.limiteOperacional },
            },
            motivo,
            (p as { item: Item<ValorDoBanco> }).item.versao,
          );
    if (!recusa) {
      await concluir(APLICADA);
    }
    return recusa;
  };

  const titulo =
    painel === null ? '' : painel.tipo === 'novo' ? 'Novo banco' : `${{ editar: 'Editar', ver: 'Ver', inativar: 'Inativar', reativar: 'Reativar' }[painel.tipo]} ${painel.banco.nome}`;

  return (
    <section>
      <Topo
        titulo="Simulador › Bancos simulados"
        explicacao="Os bancos que o Simulador imita fora de produção. Inativo, o banco responde 503."
        extra={
          podeAlterar && (
            <button
              type="button"
              onClick={() => {
                setRascunho(BANCO_NOVO);
                setPainel({ tipo: 'novo' });
              }}
            >
              + Novo banco
            </button>
          )
        }
      />
      <Aviso texto={aviso} />
      {erro && <ProblemaNaTela problema={erro} />}
      {bancos.estado.tipo === 'carregando' && <Carregando />}
      {bancos.estado.tipo === 'erro' && <ProblemaNaTela problema={bancos.estado.problema} tentar={() => void bancos.recarregar()} />}
      {bancos.estado.tipo === 'pronto' && (
        <table className="tabela" aria-label="Bancos simulados">
          <thead>
            <tr>
              <th>Banco</th>
              <th>Endereço</th>
              <th>Perfil</th>
              <th>Público</th>
              <th>Produtos</th>
              <th>Situação</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody>
            {bancos.estado.dados.itens.map((b) => {
              const ativo = b.situacao === 'ativa';
              return (
                <tr key={b.endereco}>
                  <th scope="row">
                    {b.nome} {(b.anomaliasLigadas ?? []).length > 0 && <span className="etiqueta">anomalia</span>}
                  </th>
                  <td>{b.endereco}</td>
                  <td>{nomeDoComportamento(b.perfil)}</td>
                  <td>{rotulo(PUBLICOS, b.publico)}</td>
                  <td title={produtosEmPalavras(b.produtos)}>{(b.produtos ?? []).length}</td>
                  <td>{ativo ? '✓ ativo' : '? inativo'}</td>
                  <td>
                    {podeAlterar ? (
                      <>
                        <button type="button" aria-label={`Editar ${b.nome}`} onClick={() => void abrirItem('editar', b)}>
                          Editar
                        </button>{' '}
                        <button type="button" aria-label={`${ativo ? 'Inativar' : 'Reativar'} ${b.nome}`} onClick={() => setPainel({ tipo: ativo ? 'inativar' : 'reativar', banco: b })}>
                          {ativo ? 'Inativar' : 'Reativar'}
                        </button>
                      </>
                    ) : (
                      <button type="button" aria-label={`Ver ${b.nome}`} onClick={() => void abrirItem('ver', b)}>
                        Ver
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {painel?.tipo === 'ver' && (
        <PainelDeLeitura titulo={titulo} fechar={() => setPainel(null)}>
          <CamposDoBanco rascunho={rascunho} mudar={setRascunho} perfis={nomesDosPerfis} endereco={painel.banco.endereco} avancado />
        </PainelDeLeitura>
      )}
      {painel && painel.tipo !== 'ver' && (
        <Painel
          key={titulo}
          titulo={titulo}
          pronto={painel.tipo === 'inativar' || painel.tipo === 'reativar' || bancoPronto(rascunho, painel.tipo === 'editar')}
          salvar={salvar}
          fechar={() => setPainel(null)}
          rotuloDoSalvar={painel.tipo === 'inativar' ? 'Inativar' : painel.tipo === 'reativar' ? 'Reativar' : 'Salvar'}
          perigoso={painel.tipo === 'inativar'}
        >
          {painel.tipo === 'inativar' && <p>Banco sem clientes é apagado; com clientes, fica inativo e responde 503.</p>}
          {painel.tipo === 'reativar' && <p>O banco volta a responder normalmente.</p>}
          {(painel.tipo === 'novo' || painel.tipo === 'editar') && (
            <CamposDoBanco
              rascunho={rascunho}
              mudar={setRascunho}
              perfis={nomesDosPerfis}
              endereco={painel.tipo === 'editar' ? painel.banco.endereco : undefined}
              avancado={painel.tipo === 'editar'}
            />
          )}
        </Painel>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- T41

interface PerfilDeDados {
  nome: string;
  transacoesMin: number;
  transacoesMax: number;
  valorMin: number;
  valorMax: number;
  saldoInicial: number;
  tiposDeLancamento: string[];
  produtos: string[];
  origem: 'pronto' | 'criado';
}

interface RascunhoDoPerfil {
  nome: string;
  transacoesMin: string;
  transacoesMax: string;
  valorMin: string;
  valorMax: string;
  saldoInicial: string;
  tiposDeLancamento: string[];
  produtos: string[];
}

type PainelDoPerfil = { tipo: 'novo' } | { tipo: 'copiar' } | { tipo: 'editar' | 'ver'; perfil: PerfilDeDados; versao?: string } | { tipo: 'apagar'; perfil: PerfilDeDados };

const PERFIL_NOVO: RascunhoDoPerfil = {
  nome: '',
  transacoesMin: '0',
  transacoesMax: '4',
  valorMin: '10',
  valorMax: '2000',
  saldoInicial: '5000',
  tiposDeLancamento: ['PIX', 'TED', 'BOLETO', 'CARTAO'],
  produtos: ['contas'],
};

function rascunhoDoPerfil(p: PerfilDeDados, nome = p.nome): RascunhoDoPerfil {
  return {
    nome,
    transacoesMin: String(p.transacoesMin),
    transacoesMax: String(p.transacoesMax),
    valorMin: String(p.valorMin),
    valorMax: String(p.valorMax),
    saldoInicial: String(p.saldoInicial),
    tiposDeLancamento: p.tiposDeLancamento,
    produtos: p.produtos,
  };
}

function perfilPronto(r: RascunhoDoPerfil, novo: boolean): boolean {
  const n = (t: string) => (t === '' ? Number.NaN : Number(t));
  return (
    (!novo || nomeValido(r.nome)) &&
    n(r.transacoesMin) >= 0 &&
    n(r.transacoesMin) <= n(r.transacoesMax) &&
    n(r.valorMin) >= 0 &&
    n(r.valorMin) <= n(r.valorMax) &&
    n(r.saldoInicial) >= 0 &&
    r.produtos.length > 0 &&
    (n(r.transacoesMax) === 0 || r.tiposDeLancamento.length > 0)
  );
}

function CamposDoPerfil({ rascunho, mudar, novo }: { rascunho: RascunhoDoPerfil; mudar: (r: RascunhoDoPerfil) => void; novo: boolean }) {
  const numero = (rotuloDoCampo: string, campo: keyof RascunhoDoPerfil) => (
    <label className="campo">
      {rotuloDoCampo}
      <input type="number" min={0} value={rascunho[campo] as string} onChange={(e) => mudar({ ...rascunho, [campo]: e.target.value })} />
    </label>
  );
  return (
    <>
      <label className="campo">
        Nome *
        <input value={rascunho.nome} readOnly={!novo} onChange={(e) => mudar({ ...rascunho, nome: e.target.value })} maxLength={63} />
        <span className="explicacao">{novo ? 'Minúsculas, números e hífen.' : 'Não muda depois de criado.'}</span>
      </label>
      {numero('Transações por dia, mínimo', 'transacoesMin')}
      {numero('Transações por dia, máximo', 'transacoesMax')}
      {numero('Valor mínimo (R$)', 'valorMin')}
      {numero('Valor máximo (R$)', 'valorMax')}
      {numero('Saldo inicial (R$)', 'saldoInicial')}
      <Caixas legenda="Tipos de lançamento" catalogo={LANCAMENTOS} marcados={rascunho.tiposDeLancamento} mudar={(tiposDeLancamento) => mudar({ ...rascunho, tiposDeLancamento })} />
      <Caixas legenda="Produtos que o cliente pode ter" catalogo={PRODUTOS} marcados={rascunho.produtos} mudar={(produtos) => mudar({ ...rascunho, produtos })} />
    </>
  );
}

function valorDoPerfil(r: RascunhoDoPerfil) {
  return {
    transacoesMin: Number(r.transacoesMin),
    transacoesMax: Number(r.transacoesMax),
    valorMin: Number(r.valorMin),
    valorMax: Number(r.valorMax),
    saldoInicial: Number(r.saldoInicial),
    tiposDeLancamento: r.tiposDeLancamento,
    produtos: r.produtos,
  };
}

/** T41 — Perfis: os de comportamento (leitura) e os perfis de dados, no padrão de cadastro. */
export function PerfisDoSimulador({ perfil, podeAlterar }: Props) {
  const perfis = useBff<{ comportamento: { nome: string; comportamento?: Record<string, unknown> }[]; massa: PerfilDeDados[] }>(perfil, '/v1/simulador/perfis');
  const bancos = useBff<{ itens: BancoNaLista[] }>(perfil, '/v1/simulador/bancos');
  const [painel, setPainel] = useState<PainelDoPerfil | null>(null);
  const [rascunho, setRascunho] = useState<RascunhoDoPerfil>(PERFIL_NOVO);
  const [aviso, setAviso] = useState<string | null>(null);
  const [erro, setErro] = useState<Problema | null>(null);
  const usam = bancos.estado.tipo === 'pronto' ? bancosPorPerfil(bancos.estado.dados.itens) : {};
  const nomes = perfis.estado.tipo === 'pronto' ? perfis.estado.dados.massa.map((p) => p.nome) : [];

  const abrir = async (tipo: 'editar' | 'ver', p: PerfilDeDados) => {
    setErro(null);
    setRascunho(rascunhoDoPerfil(p));
    if (tipo === 'ver') {
      setPainel({ tipo, perfil: p });
      return;
    }
    const lido = await lerItem<PerfilDeDados>(perfil, `simulador.massa-perfis.${p.nome}`);
    if (!lido.ok) {
      setErro(lido.problema);
      return;
    }
    setRascunho(rascunhoDoPerfil(lido.dados.valor));
    setPainel({ tipo, perfil: p, versao: lido.dados.versao });
  };

  const copiar = (p: PerfilDeDados) => {
    setRascunho(rascunhoDoPerfil(p, nomeDaCopia(p.nome, nomes)));
    setPainel({ tipo: 'copiar' });
  };

  const salvar = async (motivo: string): Promise<Problema | null> => {
    const p = painel!;
    let recusa: Problema | null;
    if (p.tipo === 'novo' || p.tipo === 'copiar') {
      const r = await escrever(perfil, 'POST', COLECAO + 'simulador.massa-perfis', { valor: { nome: rascunho.nome, ...valorDoPerfil(rascunho) } }, motivo);
      recusa = r.ok ? null : r.problema;
    } else if (p.tipo === 'apagar') {
      const r = await escrever(perfil, 'DELETE', ITEM + `simulador.massa-perfis.${p.perfil.nome}`, undefined, motivo);
      recusa = r.ok ? null : r.problema;
    } else {
      recusa = await mudar(perfil, `simulador.massa-perfis.${p.perfil.nome}`, valorDoPerfil(rascunho), motivo, (p as { versao: string }).versao);
    }
    if (!recusa) {
      setAviso(p.tipo === 'apagar' ? `Perfil ${p.perfil.nome} apagado.` : 'Perfil de dados salvo. Vale para os próximos clientes fictícios.');
      await perfis.recarregar();
    }
    return recusa;
  };

  const titulo =
    painel === null ? '' : painel.tipo === 'novo' ? 'Novo perfil de dados' : painel.tipo === 'copiar' ? 'Copiar perfil de dados' : `${{ editar: 'Editar', ver: 'Ver', apagar: 'Apagar' }[painel.tipo]} ${painel.perfil.nome}`;

  return (
    <section>
      <Topo
        titulo="Simulador › Perfis"
        explicacao="Os perfis de comportamento dos bancos (escolhidos no cadastro do banco) e os perfis de dados, o molde dos clientes fictícios."
        extra={
          podeAlterar && (
            <button
              type="button"
              onClick={() => {
                setRascunho(PERFIL_NOVO);
                setPainel({ tipo: 'novo' });
              }}
            >
              + Novo perfil de dados
            </button>
          )
        }
      />
      <Aviso texto={aviso} />
      {erro && <ProblemaNaTela problema={erro} />}
      {perfis.estado.tipo === 'carregando' && <Carregando />}
      {perfis.estado.tipo === 'erro' && <ProblemaNaTela problema={perfis.estado.problema} tentar={() => void perfis.recarregar()} />}
      {perfis.estado.tipo === 'pronto' && (
        <>
          <h2>Perfis de comportamento</h2>
          <table className="tabela" aria-label="Perfis de comportamento">
            <thead>
              <tr>
                <th>Perfil</th>
                <th>Como se comporta</th>
                <th>Bancos que usam</th>
              </tr>
            </thead>
            <tbody>
              {perfis.estado.dados.comportamento.map((c) => (
                <tr key={c.nome}>
                  <th scope="row">{nomeDoComportamento(c.nome)}</th>
                  <td>
                    {PERFIS_DE_COMPORTAMENTO[c.nome]?.descricao} {resumoDoComportamento(c.comportamento)}
                  </td>
                  <td>{(usam[c.nome] ?? []).join(', ') || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h2>Perfis de dados</h2>
          <table className="tabela" aria-label="Perfis de dados">
            <thead>
              <tr>
                <th>Nome</th>
                <th>Transações por dia</th>
                <th>Faixa de valor</th>
                <th>Saldo inicial</th>
                <th>Produtos</th>
                <th>Origem</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {perfis.estado.dados.massa.map((p) => (
                <tr key={p.nome}>
                  <th scope="row">{p.nome}</th>
                  <td>
                    {p.transacoesMin} a {p.transacoesMax}
                  </td>
                  <td>
                    {reais(p.valorMin)} a {reais(p.valorMax)}
                  </td>
                  <td>{reais(p.saldoInicial)}</td>
                  <td>{produtosEmPalavras(p.produtos)}</td>
                  <td>{p.origem === 'pronto' ? 'Pronto' : 'Criado'}</td>
                  <td>
                    {(!podeAlterar || p.origem === 'pronto') && (
                      <button type="button" aria-label={`Ver ${p.nome}`} onClick={() => void abrir('ver', p)}>
                        Ver
                      </button>
                    )}
                    {podeAlterar && p.origem === 'criado' && (
                      <button type="button" aria-label={`Editar ${p.nome}`} onClick={() => void abrir('editar', p)}>
                        Editar
                      </button>
                    )}{' '}
                    {podeAlterar && (
                      <button type="button" aria-label={`Copiar ${p.nome}`} onClick={() => copiar(p)}>
                        Copiar
                      </button>
                    )}{' '}
                    {podeAlterar && p.origem === 'criado' && (
                      <button type="button" aria-label={`Apagar ${p.nome}`} onClick={() => setPainel({ tipo: 'apagar', perfil: p })}>
                        Apagar
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {painel?.tipo === 'ver' && (
        <PainelDeLeitura titulo={titulo} fechar={() => setPainel(null)}>
          <CamposDoPerfil rascunho={rascunho} mudar={setRascunho} novo={false} />
        </PainelDeLeitura>
      )}
      {painel && painel.tipo !== 'ver' && (
        <Painel
          key={titulo}
          titulo={titulo}
          pronto={painel.tipo === 'apagar' || perfilPronto(rascunho, painel.tipo !== 'editar')}
          salvar={salvar}
          fechar={() => setPainel(null)}
          rotuloDoSalvar={painel.tipo === 'apagar' ? 'Apagar' : 'Salvar'}
          perigoso={painel.tipo === 'apagar'}
        >
          {painel.tipo === 'apagar' ? (
            <p>O Simulador não apaga perfil em uso por clientes fictícios.</p>
          ) : (
            <CamposDoPerfil rascunho={rascunho} mudar={setRascunho} novo={painel.tipo !== 'editar'} />
          )}
        </Painel>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- T42

interface Regra {
  id: string;
  nome: string;
  instituicao?: string | null;
  endpoint?: string | null;
  cliente?: string | null;
  efeito: Efeito;
  frequenciaPct?: number;
  inicio?: string | null;
  fim?: string | null;
  ligada: boolean;
  pacote?: string | null;
}

interface Cenarios {
  regras: Regra[];
  pacotes: { nome: string }[];
  anomalias: { banco: string; nome: string; anomaliasLigadas: string[] }[];
  catalogoDeAnomalias?: { nome: string; descricao?: string }[];
  catalogoDeDefeitos?: { nome: string; descricao?: string }[];
  endpoints?: { operationId: string; metodo: string; caminho: string }[];
}

interface RascunhoDaRegra {
  nome: string;
  instituicao: string;
  endpoint: string;
  cliente: string;
  efeito: CamposDoEfeito;
  frequenciaPct: string;
  inicio: string;
  fim: string;
  pacote: string;
}

type PainelDaRegra =
  | { tipo: 'nova' }
  | { tipo: 'editar'; regra: Regra; versao: string }
  | { tipo: 'ver'; regra: Regra }
  | { tipo: 'apagar'; regra: Regra }
  | { tipo: 'ligar'; regra: Regra }
  | { tipo: 'anomalia'; banco: { banco: string; nome: string; anomaliasLigadas: string[] }; anomalia: string };

function rascunhoDaRegra(r?: Regra): RascunhoDaRegra {
  return {
    nome: r?.nome ?? '',
    instituicao: r?.instituicao ?? '',
    endpoint: r?.endpoint ?? '',
    cliente: r?.cliente ?? '',
    efeito: camposDoEfeito(r?.efeito),
    frequenciaPct: String(r?.frequenciaPct ?? 100),
    inicio: campoDeData(r?.inicio),
    fim: campoDeData(r?.fim),
    pacote: r?.pacote ?? '',
  };
}

function regraPronta(r: RascunhoDaRegra): boolean {
  const frequencia = Number(r.frequenciaPct);
  return (
    nomeValido(r.nome) &&
    (r.instituicao !== '' || r.endpoint !== '' || r.cliente.trim() !== '') &&
    efeitoCompleto(r.efeito) &&
    r.frequenciaPct !== '' &&
    frequencia >= 0 &&
    frequencia <= 100 &&
    periodoValido(r.inicio, r.fim)
  );
}

function valorDaRegra(r: RascunhoDaRegra) {
  return {
    nome: r.nome,
    instituicao: r.instituicao || null,
    endpoint: r.endpoint || null,
    cliente: r.cliente.trim() || null,
    efeito: efeitoDosCampos(r.efeito),
    frequenciaPct: Number(r.frequenciaPct),
    inicio: dataDoCampo(r.inicio),
    fim: dataDoCampo(r.fim),
    pacote: r.pacote || null,
  };
}

function CamposDaRegra({ rascunho, mudar, cenarios }: { rascunho: RascunhoDaRegra; mudar: (r: RascunhoDaRegra) => void; cenarios: Cenarios }) {
  const efeito = rascunho.efeito;
  const mudarEfeito = (campos: Partial<CamposDoEfeito>) => mudar({ ...rascunho, efeito: { ...efeito, ...campos } });
  return (
    <>
      <label className="campo">
        Nome *
        <input value={rascunho.nome} onChange={(e) => mudar({ ...rascunho, nome: e.target.value })} maxLength={63} />
        <span className="explicacao">Minúsculas, números e hífen.</span>
      </label>
      <fieldset>
        <legend>Alcance (ao menos um)</legend>
        <label className="campo">
          Banco
          <select value={rascunho.instituicao} onChange={(e) => mudar({ ...rascunho, instituicao: e.target.value })}>
            <option value="">Qualquer banco</option>
            {cenarios.anomalias.map((b) => (
              <option key={b.banco} value={b.banco}>
                {b.nome}
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          Endpoint
          <select value={rascunho.endpoint} onChange={(e) => mudar({ ...rascunho, endpoint: e.target.value })}>
            <option value="">Qualquer endpoint</option>
            {(cenarios.endpoints ?? []).map((o) => (
              <option key={o.operationId} value={o.operationId}>
                {o.metodo} {o.caminho}
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          Cliente fictício
          <input value={rascunho.cliente} onChange={(e) => mudar({ ...rascunho, cliente: e.target.value })} maxLength={20} />
        </label>
      </fieldset>
      <label className="campo">
        Tipo de efeito
        <select value={efeito.tipo} onChange={(e) => mudarEfeito({ tipo: e.target.value })}>
          {TIPOS_DE_EFEITO.map((t) => (
            <option key={t.codigo} value={t.codigo}>
              {t.rotulo}
            </option>
          ))}
        </select>
      </label>
      {efeito.tipo === 'status' && (
        <label className="campo">
          Status HTTP
          <input type="number" min={400} max={599} value={efeito.status} onChange={(e) => mudarEfeito({ status: e.target.value })} />
          <span className="explicacao">Só os que a especificação declara para o endpoint, além de 503.</span>
        </label>
      )}
      {efeito.tipo === 'indisponibilidade' && (
        <label className="campo">
          Forma da indisponibilidade
          <select value={efeito.resultado} onChange={(e) => mudarEfeito({ resultado: e.target.value })}>
            {INDISPONIBILIDADES.map((i) => (
              <option key={i.codigo} value={i.codigo}>
                {i.rotulo}
              </option>
            ))}
          </select>
        </label>
      )}
      {efeito.tipo === 'latencia' && (
        <label className="campo">
          Atraso (ms)
          <input type="number" min={0} value={efeito.latenciaMs} onChange={(e) => mudarEfeito({ latenciaMs: e.target.value })} />
          <span className="explicacao">Acima de 15 000 ms, a chamada termina em 504.</span>
        </label>
      )}
      {efeito.tipo === 'defeito' && (
        <label className="campo">
          Defeito de dado
          <select value={efeito.defeito} onChange={(e) => mudarEfeito({ defeito: e.target.value })}>
            <option value="">Escolha</option>
            {(cenarios.catalogoDeDefeitos ?? []).map((d) => (
              <option key={d.nome} value={d.nome} title={d.descricao}>
                {d.nome}
              </option>
            ))}
          </select>
        </label>
      )}
      {efeito.tipo === 'transporte' && (
        <label className="campo">
          Falha de transporte
          <select value={efeito.falha} onChange={(e) => mudarEfeito({ falha: e.target.value })}>
            {FALHAS.map((f) => (
              <option key={f.codigo} value={f.codigo}>
                {f.rotulo}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="campo">
        Frequência (%)
        <input type="number" min={0} max={100} value={rascunho.frequenciaPct} onChange={(e) => mudar({ ...rascunho, frequenciaPct: e.target.value })} />
      </label>
      <label className="campo">
        Início (UTC)
        <input type="datetime-local" value={rascunho.inicio} onChange={(e) => mudar({ ...rascunho, inicio: e.target.value })} />
      </label>
      <label className="campo">
        Fim (UTC)
        <input type="datetime-local" value={rascunho.fim} onChange={(e) => mudar({ ...rascunho, fim: e.target.value })} />
        <span className="explicacao">Sem período, vale até desligar.</span>
      </label>
      {!periodoValido(rascunho.inicio, rascunho.fim) && <span className="erro-do-campo">O fim precisa vir depois do início.</span>}
      <label className="campo">
        Pacote
        <select value={rascunho.pacote} onChange={(e) => mudar({ ...rascunho, pacote: e.target.value })}>
          <option value="">Sem pacote</option>
          {cenarios.pacotes.map((p) => (
            <option key={p.nome} value={p.nome}>
              {p.nome}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

/** T42 — Cenários e anomalias: as regras de cenário no padrão de cadastro e o quadro de anomalias por banco. */
export function CenariosDoSimulador({ perfil, podeAlterar }: Props) {
  const { estado, recarregar } = useBff<Cenarios>(perfil, '/v1/simulador/cenarios');
  const [painel, setPainel] = useState<PainelDaRegra | null>(null);
  const [rascunho, setRascunho] = useState<RascunhoDaRegra>(rascunhoDaRegra());
  const [aviso, setAviso] = useState<string | null>(null);
  const [erro, setErro] = useState<Problema | null>(null);

  const nomeDoBanco = (endereco: string) => (estado.tipo === 'pronto' ? estado.dados.anomalias.find((a) => a.banco === endereco)?.nome : undefined) ?? endereco;

  const editar = async (regra: Regra) => {
    setErro(null);
    const lido = await lerItem<Regra>(perfil, `simulador.cenarios-regras.${regra.id}`);
    if (!lido.ok) {
      setErro(lido.problema);
      return;
    }
    setRascunho(rascunhoDaRegra(lido.dados.valor));
    setPainel({ tipo: 'editar', regra: lido.dados.valor, versao: lido.dados.versao });
  };

  const salvar = async (motivo: string): Promise<Problema | null> => {
    const p = painel!;
    let recusa: Problema | null;
    switch (p.tipo) {
      case 'nova': {
        const r = await escrever(perfil, 'POST', COLECAO + 'simulador.cenarios-regras', { valor: { ...valorDaRegra(rascunho), ligada: true } }, motivo);
        recusa = r.ok ? null : r.problema;
        break;
      }
      case 'apagar': {
        const r = await escrever(perfil, 'DELETE', ITEM + `simulador.cenarios-regras.${p.regra.id}`, undefined, motivo);
        recusa = r.ok ? null : r.problema;
        break;
      }
      case 'ligar':
        recusa = await mudar(perfil, `simulador.cenarios-regras.${p.regra.id}`, { ligada: !p.regra.ligada }, motivo);
        break;
      case 'anomalia': {
        const ligadas = p.banco.anomaliasLigadas.includes(p.anomalia) ? p.banco.anomaliasLigadas.filter((a) => a !== p.anomalia) : [...p.banco.anomaliasLigadas, p.anomalia];
        recusa = await mudar(perfil, `simulador.instituicoes.${p.banco.banco}`, { anomaliasLigadas: ligadas }, motivo);
        break;
      }
      default:
        recusa = await mudar(perfil, `simulador.cenarios-regras.${(p as { regra: Regra }).regra.id}`, valorDaRegra(rascunho), motivo, (p as { versao: string }).versao);
    }
    if (!recusa) {
      setAviso(APLICADA);
      await recarregar();
    }
    return recusa;
  };

  const titulo = (() => {
    if (!painel) {
      return '';
    }
    switch (painel.tipo) {
      case 'nova':
        return 'Nova regra';
      case 'editar':
        return `Editar ${painel.regra.nome}`;
      case 'ver':
        return `Ver ${painel.regra.nome}`;
      case 'apagar':
        return `Apagar ${painel.regra.nome}`;
      case 'ligar':
        return `${painel.regra.ligada ? 'Desligar' : 'Ligar'} ${painel.regra.nome}`;
      default:
        return `${painel.banco.anomaliasLigadas.includes(painel.anomalia) ? 'Desligar' : 'Ligar'} ${ANOMALIAS[painel.anomalia] ?? painel.anomalia} em ${painel.banco.nome}`;
    }
  })();

  const catalogo = estado.tipo === 'pronto' ? (estado.dados.catalogoDeAnomalias ?? []).map((a) => a.nome) : [];

  return (
    <section>
      <Topo
        titulo="Simulador › Cenários e anomalias"
        explicacao="As regras de cenário (alcance, efeito e período) e as anomalias de protocolo de cada banco."
        extra={
          podeAlterar && (
            <button
              type="button"
              onClick={() => {
                setRascunho(rascunhoDaRegra());
                setPainel({ tipo: 'nova' });
              }}
            >
              + Nova regra
            </button>
          )
        }
      />
      <Aviso texto={aviso} />
      {erro && <ProblemaNaTela problema={erro} />}
      {estado.tipo === 'carregando' && <Carregando />}
      {estado.tipo === 'erro' && <ProblemaNaTela problema={estado.problema} tentar={() => void recarregar()} />}
      {estado.tipo === 'pronto' && (
        <>
          <h2>Regras de cenário</h2>
          {estado.dados.regras.length === 0 ? (
            <p className="vazio">Nenhuma regra de cenário.</p>
          ) : (
            <table className="tabela" aria-label="Regras de cenário">
              <thead>
                <tr>
                  <th>Regra</th>
                  <th>Alcance</th>
                  <th>Efeito</th>
                  <th>Período</th>
                  <th>Ligada</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                {estado.dados.regras.map((r) => (
                  <tr key={r.id}>
                    <th scope="row">
                      {r.nome}
                      {r.pacote && <span className="explicacao"> · pacote {r.pacote}</span>}
                    </th>
                    <td>{descreverAlcance(r, nomeDoBanco)}</td>
                    <td>
                      {descreverEfeito(r.efeito)}
                      {r.frequenciaPct !== undefined && r.frequenciaPct !== 100 && ` em ${r.frequenciaPct}%`}
                    </td>
                    <td>{descreverPeriodo(r.inicio, r.fim)}</td>
                    <td>
                      <input
                        type="checkbox"
                        role="switch"
                        aria-label={`Ligada ${r.nome}`}
                        checked={r.ligada}
                        disabled={!podeAlterar}
                        onChange={() => setPainel({ tipo: 'ligar', regra: r })}
                      />
                    </td>
                    <td>
                      {podeAlterar ? (
                        <>
                          <button type="button" aria-label={`Editar ${r.nome}`} onClick={() => void editar(r)}>
                            Editar
                          </button>{' '}
                          <button type="button" aria-label={`Apagar ${r.nome}`} onClick={() => setPainel({ tipo: 'apagar', regra: r })}>
                            Apagar
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Ver ${r.nome}`}
                          onClick={() => {
                            setRascunho(rascunhoDaRegra(r));
                            setPainel({ tipo: 'ver', regra: r });
                          }}
                        >
                          Ver
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <h2>Anomalias de protocolo</h2>
          <table className="tabela" aria-label="Anomalias por banco">
            <thead>
              <tr>
                <th>Banco</th>
                {catalogo.map((a) => (
                  <th key={a} title={estado.dados.catalogoDeAnomalias?.find((c) => c.nome === a)?.descricao}>
                    {ANOMALIAS[a] ?? a}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {estado.dados.anomalias.map((b) => (
                <tr key={b.banco}>
                  <th scope="row">{b.nome}</th>
                  {catalogo.map((a) => (
                    <td key={a}>
                      <input
                        type="checkbox"
                        role="switch"
                        aria-label={`${ANOMALIAS[a] ?? a} em ${b.nome}`}
                        checked={b.anomaliasLigadas.includes(a)}
                        disabled={!podeAlterar}
                        onChange={() => setPainel({ tipo: 'anomalia', banco: b, anomalia: a })}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {painel?.tipo === 'ver' && estado.tipo === 'pronto' && (
        <PainelDeLeitura titulo={titulo} fechar={() => setPainel(null)}>
          <CamposDaRegra rascunho={rascunho} mudar={setRascunho} cenarios={estado.dados} />
        </PainelDeLeitura>
      )}
      {painel && painel.tipo !== 'ver' && estado.tipo === 'pronto' && (
        <Painel
          key={titulo}
          titulo={titulo}
          pronto={painel.tipo !== 'nova' && painel.tipo !== 'editar' ? true : regraPronta(rascunho)}
          salvar={salvar}
          fechar={() => setPainel(null)}
          rotuloDoSalvar={painel.tipo === 'apagar' ? 'Apagar' : painel.tipo === 'nova' || painel.tipo === 'editar' ? 'Salvar' : 'Confirmar'}
          perigoso={painel.tipo === 'apagar'}
        >
          {(painel.tipo === 'nova' || painel.tipo === 'editar') && <CamposDaRegra rascunho={rascunho} mudar={setRascunho} cenarios={estado.dados} />}
          {painel.tipo === 'apagar' && <p>A regra sai de vez. Para só pausar, desligue o interruptor.</p>}
        </Painel>
      )}
    </section>
  );
}
