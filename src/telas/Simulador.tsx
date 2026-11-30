import type { Problema } from '../api/tipos';
import { Carregando, ProblemaNaTela, Topo, useBff } from '../componentes/Basicos';
import { diaEHora } from '../logica/datas';
import { MOTIVO_PADRAO, conferirMotivo } from '../logica/motivo';
import type { PerfilDeTeste } from '../logica/perfis';

/** O motivo da mudança (RN35), opcional na tela: sem ele, o portal manda um motivo padrão. */
export function CampoDoMotivo({ motivo, mudar }: { motivo: string; mudar: (m: string) => void }) {
  const erro = conferirMotivo(motivo);
  return (
    <>
      <label className="campo">
        Motivo da mudança
        <textarea value={motivo} onChange={(e) => mudar(e.target.value)} rows={2} maxLength={1000} />
      </label>
      <span className="explicacao">Opcional. Sem motivo, o portal registra "{MOTIVO_PADRAO}"</span>
      {motivo.length > 0 && erro && <span className="erro-do-campo">{erro}</span>}
    </>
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
