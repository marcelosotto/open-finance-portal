import type { SituacaoDaPlataforma } from '../api/tipos';
import { Carregando, Copiar, ProblemaNaTela, Semaforo, Topo, useBff } from '../componentes/Basicos';
import { horaComSegundos } from '../logica/datas';
import { palavraGeral } from '../logica/cores';
import type { PerfilDeTeste } from '../logica/perfis';

/** T00 — Situação da plataforma: a primeira tela de todos, atualizada a cada 30 segundos. */
export function Situacao({ perfil, engenharia, abrir }: { perfil: PerfilDeTeste; engenharia: boolean; abrir: (codigo: string) => void }) {
  const { estado, recarregar } = useBff<SituacaoDaPlataforma>(perfil, '/v1/situacao', 30_000);

  return (
    <section>
      <Topo
        titulo="Situação da plataforma"
        explicacao="Se cada parte da plataforma está funcionando agora. Atualiza a cada 30 segundos."
        extra={estado.tipo === 'pronto' && <span className="atualizado">atualizado às {horaComSegundos(estado.dados.atualizadoEm)}</span>}
      />
      {estado.tipo === 'carregando' && <Carregando />}
      {estado.tipo === 'erro' && <ProblemaNaTela problema={estado.problema} tentar={() => void recarregar()} />}
      {estado.tipo === 'pronto' && (
        <>
          <p className={`geral cor-fundo-${estado.dados.cor}`}>
            <Semaforo cor={estado.dados.cor} palavra={palavraGeral(estado.dados.cor, estado.dados.informacaoFaltando)} />{' '}
            {estado.dados.frase.texto}
          </p>
          <div className="blocos">
            {estado.dados.blocos.map((b) => (
              <article key={b.codigo} className="bloco" aria-label={b.nome}>
                <h2>
                  {b.nome} <Semaforo cor={b.cor} />
                </h2>
                <p>{b.frase.texto}</p>
                {b.desde && <p className="desde">{b.desde}</p>}
              </article>
            ))}
          </div>
          {estado.dados.bancos.length > 0 && (
            <>
              <h2>Bancos</h2>
              <table className="tabela" aria-label="Bancos">
                <tbody>
                  {estado.dados.bancos.map((b) => (
                    <tr key={b.banco}>
                      <th scope="row">{b.banco}</th>
                      <td>
                        <Semaforo cor={b.cor} />
                      </td>
                      <td>{b.frase.texto}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
          <h2>O que dizer ao cliente</h2>
          <blockquote className="o-que-dizer">{estado.dados.oQueDizer.texto}</blockquote>
          <div className="acoes">
            <Copiar texto={estado.dados.resumoParaCopiar} rotulo="Copiar resumo para a engenharia" />
            {engenharia && (
              <button type="button" onClick={() => abrir('T30')}>
                Ver detalhe técnico
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
