import { useState, type FormEvent } from 'react';
import { pedir } from '../api/bff';
import type { NovaBusca, Problema, ProdutoDoResultado, ResultadoDoCliente } from '../api/tipos';
import { Copiar, ProblemaNaTela, Semaforo, Topo } from '../componentes/Basicos';
import { palavraGeral, semaforo } from '../logica/cores';
import { dataCompleta, quandoComHora } from '../logica/datas';
import { MENSAGENS, mascararDocumento, tipoDoDocumento, valido, type TipoDeCriterio } from '../logica/criterios';
import type { PerfilDeTeste } from '../logica/perfis';

const OPCOES: { tipo: TipoDeCriterio | 'conta'; rotulo: string; campo: string }[] = [
  { tipo: 'documento', rotulo: 'CPF ou CNPJ', campo: 'CPF ou CNPJ' },
  { tipo: 'consentimento', rotulo: 'Autorização', campo: 'Código da autorização' },
  { tipo: 'protocolo', rotulo: 'Protocolo', campo: 'Protocolo' },
  { tipo: 'conta', rotulo: 'Conta', campo: '' },
];

/**
 * T01 — Busca do cliente e, depois, T02 — Resultado do cliente. O valor digitado só vai no corpo do POST e o
 * campo é limpo depois da busca (PR05, T01).
 */
export function Busca({ perfil }: { perfil: PerfilDeTeste }) {
  const [tipo, setTipo] = useState<TipoDeCriterio>('documento');
  const [valor, setValor] = useState('');
  const [periodo, setPeriodo] = useState<NovaBusca['periodoDias']>(30);
  const [buscando, setBuscando] = useState(false);
  const [problema, setProblema] = useState<Problema | null>(null);
  const [resultado, setResultado] = useState<ResultadoDoCliente | null>(null);

  const ok = valido(tipo, valor);
  const campo = OPCOES.find((o) => o.tipo === tipo)!.campo;

  const buscar = async (evento: FormEvent) => {
    evento.preventDefault();
    if (!ok) {
      return;
    }
    const corpo: NovaBusca = {
      tipo: tipo === 'documento' ? tipoDoDocumento(valor)! : tipo,
      valor,
      periodoDias: periodo,
    };
    // O campo é limpo logo: o valor não fica na tela (T01).
    setValor('');
    setBuscando(true);
    setProblema(null);
    const resposta = await pedir<ResultadoDoCliente>(perfil, '/v1/atendimento/buscas', { metodo: 'POST', corpo });
    setBuscando(false);
    if (resposta.ok) {
      setResultado(resposta.dados);
    } else {
      setProblema(resposta.problema);
    }
  };

  if (resultado) {
    return <Resultado resultado={resultado} novaBusca={() => setResultado(null)} />;
  }

  return (
    <section>
      <Topo
        titulo="Buscar cliente"
        explicacao="Busque o cliente para ver o que aconteceu com o compartilhamento de dados com outros bancos. Use um dado por vez."
      />
      <form className="formulario" onSubmit={buscar} noValidate>
        <fieldset>
          <legend>Buscar por</legend>
          {OPCOES.map((o) => (
            <label key={o.tipo} className="opcao">
              <input
                type="radio"
                name="criterio"
                value={o.tipo}
                checked={tipo === o.tipo}
                disabled={o.tipo === 'conta'}
                onChange={() => {
                  setTipo(o.tipo as TipoDeCriterio);
                  setValor('');
                }}
              />
              {o.rotulo}
            </label>
          ))}
          <p className="nota">A busca por conta chega quando a lista de bancos estiver disponível.</p>
        </fieldset>
        <label className="campo">
          {campo}
          <input
            type={tipo === 'documento' ? 'password' : 'text'}
            aria-describedby="erro-do-campo"
            autoComplete="off"
            spellCheck={false}
            value={valor}
            onChange={(e) => setValor(tipo === 'documento' ? mascararDocumento(e.target.value) : e.target.value.trim())}
          />
        </label>
        {valor.length > 0 && !ok && (
          <p id="erro-do-campo" className="erro-do-campo">
            {MENSAGENS[tipo]}
          </p>
        )}
        <label className="campo">
          Período
          <select value={periodo} onChange={(e) => setPeriodo(Number(e.target.value) as NovaBusca['periodoDias'])}>
            <option value={7}>Últimos 7 dias</option>
            <option value={30}>Últimos 30 dias</option>
            <option value={90}>Últimos 90 dias</option>
          </select>
        </label>
        <button type="submit" disabled={!ok || buscando}>
          {buscando ? 'Buscando…' : 'Buscar'}
        </button>
        <p className="nota">ⓘ O número não fica guardado. Usamos uma versão protegida dele.</p>
      </form>
      {problema && <ProblemaNaTela problema={problema} />}
      {problema?.errors?.map((e) => (
        <p key={e.campo} className="erro-do-campo">
          {e.mensagem}
        </p>
      ))}
    </section>
  );
}

const SECOES = { trouxe: 'Dados que o cliente trouxe de outros bancos', levou: 'Dados que o cliente levou para outros bancos' } as const;

/** O produto verde só autorizado, que o Coletor não busca, sai da tabela e vai para uma linha só (T02). */
function soAutorizado(p: ProdutoDoResultado): boolean {
  return p.cor === 'verde' && !p.coleta && p.motivo?.codigo === 'FR-02';
}

/** A menor data "Dados até" entre os produtos coletados: até ali, todos os dados chegaram. */
function dadosAteGeral(resultado: ResultadoDoCliente): string | null {
  const datas = resultado.secoes
    .flatMap((s) => s.bancos.flatMap((b) => b.produtos))
    .map((p) => p.coleta?.dadosAte)
    .filter((d): d is string => !!d)
    .sort();
  return datas[0] ?? null;
}

function Resumo({ resultado }: { resultado: ResultadoDoCliente }) {
  const trouxe = resultado.secoes.find((s) => s.direcao === 'trouxe')?.bancos.length ?? 0;
  const levou = resultado.secoes.find((s) => s.direcao === 'levou')?.bancos.length ?? 0;
  const dadosAte = dadosAteGeral(resultado);
  return (
    <div className="cartoes" aria-label="Resumo">
      <div className="cartao">
        <h2>Situação geral</h2>
        <p className="numero-texto">
          <Semaforo cor={resultado.corGeral} palavra={palavraGeral(resultado.corGeral, resultado.informacaoFaltando)} />
        </p>
      </div>
      <div className="cartao">
        <h2>Bancos</h2>
        <p className="numero-texto">{trouxe + levou}</p>
        <p className="nota">
          {[trouxe > 0 && `trouxe de ${trouxe}`, levou > 0 && `levou para ${levou}`].filter(Boolean).join(' · ')}
        </p>
      </div>
      <div className="cartao">
        <h2>Dados atualizados até</h2>
        <p className="numero-texto">{dadosAte ? dataCompleta(dadosAte) : '—'}</p>
        {!dadosAte && <p className="nota">Ainda sem coleta com data</p>}
      </div>
    </div>
  );
}

/** A situação curta: no verde, só a palavra; fora dele, o ícone e a cor (o semáforo nunca depende só da cor). */
function Situacao({ produto }: { produto: ProdutoDoResultado }) {
  const palavra = produto.situacao ?? semaforo(produto.cor).palavra;
  return produto.cor === 'verde' ? <span className="em-dia">{palavra}</span> : <Semaforo cor={produto.cor} palavra={palavra} />;
}

function TabelaDoBanco({ produtos, comColeta }: { produtos: ProdutoDoResultado[]; comColeta: boolean }) {
  const colunas = comColeta ? 4 : 2;
  return (
    <table className="tabela tabela-do-banco">
      <thead>
        <tr>
          <th>Produto</th>
          {comColeta && <th>Última coleta</th>}
          {comColeta && <th>Dados até</th>}
          <th>Situação</th>
        </tr>
      </thead>
      <tbody>
        {produtos.flatMap((p) => {
          const linhas = [
            <tr key={p.produto} className={p.cor === 'verde' ? undefined : `com-problema cor-fundo-${p.cor}`}>
              <td>{p.produto}</td>
              {comColeta && <td>{p.coleta ? quandoComHora(p.coleta.ultimaColetaEm) : '—'}</td>}
              {comColeta && <td>{p.coleta?.dadosAte ? dataCompleta(p.coleta.dadosAte) : '—'}</td>}
              <td>
                <Situacao produto={p} />
              </td>
            </tr>,
          ];
          if (p.cor !== 'verde' && p.motivo) {
            linhas.push(
              <tr key={`${p.produto}-motivo`} className={`frase-do-problema cor-fundo-${p.cor}`}>
                <td colSpan={colunas}>{p.motivo.texto}</td>
              </tr>,
            );
          }
          return linhas;
        })}
      </tbody>
    </table>
  );
}

/**
 * T02 — Resultado do cliente (RN18 a RN25), com os estados "nada encontrado" e "parcial": o resumo em cartões e uma
 * tabela por banco, em que só o produto fora do verde ganha cor e a frase do motivo.
 */
export function Resultado({ resultado, novaBusca }: { resultado: ResultadoDoCliente; novaBusca: () => void }) {
  const [todas, setTodas] = useState(false);
  const linha = todas ? resultado.linhaDoTempo : resultado.linhaDoTempo.slice(0, 10);
  const vazio = resultado.secoes.length === 0;

  return (
    <section>
      <Topo
        titulo={`Cliente ${resultado.criterioMascarado}`}
        explicacao="Veja como está cada banco e o que dizer ao cliente. Se não resolver, escale para a Engenharia."
      />
      {resultado.avisos.length > 0 && (
        <p className="aviso parcial" role="alert">
          Parte das informações está indisponível agora. O que aparece abaixo pode estar incompleto.
        </p>
      )}
      {vazio ? (
        <p className="vazio">Não encontramos nada do Open Finance para este cliente nos últimos 30 dias.</p>
      ) : (
        <>
          <Resumo resultado={resultado} />
          {resultado.secoes.map((s) => (
            <div key={s.direcao} className="secao">
              <h2>{SECOES[s.direcao]}</h2>
              {s.bancos.map((b) => {
                const trouxe = s.direcao === 'trouxe';
                const autorizados = trouxe ? b.produtos.filter(soAutorizado) : [];
                const naTabela = b.produtos.filter((p) => !autorizados.includes(p));
                return (
                  <article key={b.banco} className={`banco borda-${b.cor}`} aria-label={b.banco}>
                    <h3>
                      {b.banco} <Semaforo cor={b.cor} />
                    </h3>
                    {naTabela.length > 0 && <TabelaDoBanco produtos={naTabela} comColeta={trouxe} />}
                    {autorizados.length > 0 && (
                      <p className="nota">
                        {naTabela.length > 0 ? 'Também autorizados, ainda sem coleta: ' : 'Autorizados, ainda sem coleta: '}
                        {autorizados.map((p) => p.produto).join(', ')}.
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          ))}
        </>
      )}
      <h2>O que dizer ao cliente</h2>
      <blockquote className="o-que-dizer">{resultado.oQueDizer.texto}</blockquote>
      <Copiar texto={resultado.oQueDizer.texto} rotulo="Copiar" />
      {resultado.linhaDoTempo.length > 0 && (
        <>
          <h2>O que aconteceu</h2>
          <ul className="linha-do-tempo">
            {linha.map((f) => (
              <li key={`${f.codigo}-${f.quando}-${f.texto}`}>
                <Semaforo cor={f.cor ?? 'cinza'} palavra="" /> {f.texto}
              </li>
            ))}
          </ul>
          {!todas && resultado.linhaDoTempo.length > 10 && (
            <button type="button" onClick={() => setTodas(true)}>
              Ver mais
            </button>
          )}
        </>
      )}
      <div className="acoes">
        <button type="button" onClick={novaBusca}>
          {vazio ? 'Buscar por outro dado' : 'Nova busca'}
        </button>
      </div>
    </section>
  );
}
