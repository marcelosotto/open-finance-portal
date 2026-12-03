import { useEffect, useRef, useState, type FormEvent } from 'react';
import { diaEHora } from '../logica/datas';
import {
  ATUALIZACOES,
  CALENDARIO,
  PERIODO_PADRAO,
  RELATIVOS,
  conferirIntervalo,
  deslocar,
  doCampo,
  janela,
  lerPeriodo,
  paraCampo,
  parametrosDoPeriodo,
  podeAvancar,
  rotuloDoPeriodo,
  type CodigoDoAtalho,
  type Periodo,
} from '../logica/periodo';

const CHAVE = 'mqd.periodo';

/** O último período escolhido nesta aba, para as telas do MQD abrirem nele quando o endereço não traz nenhum. */
export function periodoGuardado(): Periodo {
  try {
    return lerPeriodo(JSON.parse(window.sessionStorage.getItem(CHAVE) ?? '{}') as Record<string, string>) ?? PERIODO_PADRAO;
  } catch {
    return PERIODO_PADRAO;
  }
}

function guardar(periodo: Periodo) {
  window.sessionStorage.setItem(CHAVE, JSON.stringify(parametrosDoPeriodo(periodo)));
}

/** O relógio das janelas relativas: volta a agora quando o período muda e a cada atualização automática. */
function useAgora(periodo: Periodo, atualizacao: number): string {
  const [agora, setAgora] = useState(() => new Date().toISOString());
  const chave = JSON.stringify(periodo);
  const primeira = useRef(true);
  useEffect(() => {
    if (primeira.current) {
      primeira.current = false;
    } else {
      setAgora(new Date().toISOString());
    }
    if (atualizacao === 0) {
      return undefined;
    }
    const relogio = setInterval(() => setAgora(new Date().toISOString()), atualizacao * 1000);
    return () => clearInterval(relogio);
  }, [chave, atualizacao]);
  return agora;
}

/**
 * O seletor de período das telas do MQD (spec 012 do portal) e a janela resolvida para as consultas. `manter` diz às
 * consultas para não piscar "Carregando" a cada atualização automática.
 */
export function useSeletorDePeriodo(periodo: Periodo, mudar: (periodo: Periodo) => void) {
  const [atualizacao, setAtualizacao] = useState(0);
  const agora = useAgora(periodo, atualizacao);
  const { de, ate } = janela(periodo, agora);
  const escolher = (novo: Periodo) => {
    guardar(novo);
    mudar(novo);
  };
  return {
    de,
    ate,
    manter: atualizacao > 0,
    seletor: <SeletorDePeriodo periodo={periodo} mudar={escolher} agora={agora} de={de} ate={ate} atualizacao={atualizacao} mudarAtualizacao={setAtualizacao} />,
  };
}

interface Props {
  periodo: Periodo;
  mudar: (periodo: Periodo) => void;
  agora: string;
  de: string;
  ate: string;
  atualizacao: number;
  mudarAtualizacao: (segundos: number) => void;
}

function SeletorDePeriodo({ periodo, mudar, agora, de, ate, atualizacao, mudarAtualizacao }: Props) {
  const [editando, setEditando] = useState(false);
  const [campos, setCampos] = useState({ de: paraCampo(de), ate: paraCampo(ate) });
  const [erro, setErro] = useState<string | null>(null);

  const escolher = (valor: string) => {
    if (valor === 'intervalo') {
      setCampos({ de: paraCampo(de), ate: paraCampo(ate) });
      setErro(null);
      setEditando(true);
      return;
    }
    setEditando(false);
    mudar({ tipo: 'atalho', codigo: valor as CodigoDoAtalho });
  };

  const aplicar = (evento: FormEvent) => {
    evento.preventDefault();
    const inicio = doCampo(campos.de) ?? undefined;
    const fim = doCampo(campos.ate) ?? undefined;
    const problema = conferirIntervalo(inicio, fim);
    setErro(problema);
    if (problema === null) {
      setEditando(false);
      mudar({ tipo: 'intervalo', de: inicio!, ate: fim! });
    }
  };

  return (
    <div className="seletor-de-periodo" role="group" aria-label="Seletor de período">
      <div className="filtros">
        <button type="button" aria-label="Período anterior" onClick={() => mudar(deslocar(periodo, -1, agora))}>
          ◀
        </button>
        <label className="campo">
          Período
          <select value={editando || periodo.tipo === 'intervalo' ? 'intervalo' : periodo.codigo} onChange={(e) => escolher(e.target.value)}>
            <optgroup label="Até agora">
              {RELATIVOS.map((r) => (
                <option key={r.codigo} value={r.codigo}>
                  {r.rotulo}
                </option>
              ))}
            </optgroup>
            <optgroup label="Calendário">
              {CALENDARIO.map((r) => (
                <option key={r.codigo} value={r.codigo}>
                  {r.rotulo}
                </option>
              ))}
            </optgroup>
            <option value="intervalo">{periodo.tipo === 'intervalo' ? rotuloDoPeriodo(periodo) : 'Intervalo de data e hora…'}</option>
          </select>
        </label>
        <button type="button" aria-label="Período seguinte" disabled={!podeAvancar(periodo, agora)} onClick={() => mudar(deslocar(periodo, 1, agora))}>
          ▶
        </button>
        <label className="campo">
          Atualização automática
          <select value={atualizacao} onChange={(e) => mudarAtualizacao(Number(e.target.value))}>
            {ATUALIZACOES.map((a) => (
              <option key={a.segundos} value={a.segundos}>
                {a.rotulo}
              </option>
            ))}
          </select>
        </label>
        <span className="explicacao" aria-label="Janela consultada">
          De {diaEHora(de)} a {diaEHora(ate)} (Brasília)
        </span>
      </div>
      {editando && (
        <form className="filtros" aria-label="Intervalo de data e hora" onSubmit={aplicar}>
          <label className="campo">
            De
            <input type="datetime-local" value={campos.de} onChange={(e) => setCampos({ ...campos, de: e.target.value })} />
          </label>
          <label className="campo">
            Até
            <input type="datetime-local" value={campos.ate} onChange={(e) => setCampos({ ...campos, ate: e.target.value })} />
          </label>
          <button type="submit">Aplicar</button>
          <button type="button" onClick={() => setEditando(false)}>
            Cancelar
          </button>
          {erro && (
            <p className="erro-do-campo" role="alert">
              {erro}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
