import { useState, type FormEvent } from 'react';
import { pedir } from '../api/bff';
import type { NovaBusca, Problema, ResultadoDoCliente } from '../api/tipos';
import { Copiar, ProblemaNaTela, Semaforo, Topo } from '../componentes/Basicos';
import { palavraGeral } from '../logica/cores';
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

/** T02 — Resultado do cliente (RN18 a RN25), com os estados "nada encontrado" e "parcial". */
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
          <p className="geral">
            Situação geral: <Semaforo cor={resultado.corGeral} palavra={palavraGeral(resultado.corGeral, resultado.informacaoFaltando)} />
          </p>
          {resultado.secoes.map((s) => (
            <div key={s.direcao} className="secao">
              <h2>{SECOES[s.direcao]}</h2>
              {s.bancos.map((b) => (
                <article key={b.banco} className="banco" aria-label={b.banco}>
                  <h3>
                    {b.banco} <Semaforo cor={b.cor} />
                  </h3>
                  <ul>
                    {b.produtos.map((p) => (
                      <li key={p.produto}>
                        <Semaforo cor={p.cor} /> <strong>{p.produto}</strong> {p.motivo?.texto ?? ''}
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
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
