import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { pedir } from '../api/bff';
import type { Cor, Problema } from '../api/tipos';
import { semaforo } from '../logica/cores';
import { marcar } from '../logica/cadastros';
import type { PerfilDeTeste } from '../logica/perfis';

/** Ícone e palavra, nunca só a cor (RNF10). */
export function Semaforo({ cor, palavra }: { cor: Cor | undefined | null; palavra?: string }) {
  const s = semaforo(cor);
  return (
    <span className={`semaforo cor-${s.classe}`}>
      <span className="icone" aria-hidden="true">
        {s.icone}
      </span>
      {palavra ?? s.palavra}
    </span>
  );
}

export function Carregando() {
  return (
    <div className="carregando" role="status" aria-label="Carregando">
      <div className="esqueleto" />
      <div className="esqueleto curto" />
    </div>
  );
}

/** O estado comum do erro: a frase do BFF (title) e, quando faz sentido, "Tentar de novo". */
export function ProblemaNaTela({ problema, tentar }: { problema: Problema; tentar?: () => void }) {
  const podeTentar = problema.status === 0 || problema.status >= 500;
  return (
    <div className={`aviso ${problema.status === 403 ? 'neutro' : 'erro'}`} role="alert">
      <p>{problema.title}</p>
      {podeTentar && tentar && (
        <button type="button" onClick={tentar}>
          Tentar de novo
        </button>
      )}
    </div>
  );
}

/** Botão que copia um texto pronto do BFF e diz que copiou. */
export function Copiar({ texto, rotulo }: { texto: string; rotulo: string }) {
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
    } catch {
      setCopiado(false);
    }
  };
  return (
    <span className="copiar">
      <button type="button" onClick={copiar}>
        {rotulo}
      </button>
      {copiado && <span role="status"> Copiado.</span>}
    </span>
  );
}

export type EstadoDoPedido<T> =
  | { tipo: 'carregando' }
  | { tipo: 'pronto'; dados: T }
  | { tipo: 'erro'; problema: Problema };

/** Lê uma rota do BFF; com intervalo, atualiza sozinha (T00 e T30, a cada 30 s) e para ao fechar a tela. */
/** `manter` deixa os dados na tela enquanto o caminho novo carrega (a atualização automática do seletor de período). */
export function useBff<T>(perfil: PerfilDeTeste, caminho: string | null, intervaloMs?: number, manter = false) {
  const [estado, setEstado] = useState<EstadoDoPedido<T>>({ tipo: 'carregando' });
  const vivo = useRef(true);

  const carregar = useCallback(async () => {
    if (caminho === null) {
      return;
    }
    const resposta = await pedir<T>(perfil, caminho);
    if (vivo.current) {
      setEstado(resposta.ok ? { tipo: 'pronto', dados: resposta.dados } : { tipo: 'erro', problema: resposta.problema });
    }
  }, [perfil, caminho]);

  useEffect(() => {
    vivo.current = true;
    setEstado((atual) => (manter && atual.tipo === 'pronto' ? atual : { tipo: 'carregando' }));
    void carregar();
    const relogio = intervaloMs ? setInterval(() => void carregar(), intervaloMs) : undefined;
    return () => {
      vivo.current = false;
      if (relogio) {
        clearInterval(relogio);
      }
    };
  }, [carregar, intervaloMs, manter]);

  return { estado, recarregar: carregar };
}

/** Topo de toda tela: o título e as duas ou três linhas de para que ela serve (RN51). */
export function Topo({ titulo, explicacao, extra }: { titulo: string; explicacao: string; extra?: ReactNode }) {
  return (
    <header className="topo-da-tela">
      <div>
        <h1>{titulo}</h1>
        <p className="explicacao">{explicacao}</p>
      </div>
      {extra}
    </header>
  );
}

/**
 * O painel lateral dos cadastros (Ver, Novo, Alterar): abre por cima da tela, encostado à direita, com rolagem
 * própria, em vez de aparecer no fim da página. Recebe o foco ao abrir e fecha com Esc.
 */
export function PainelLateral({ titulo, fechar, role, children }: { titulo: string; fechar: () => void; role?: 'dialog'; children: ReactNode }) {
  const painel = useRef<HTMLElement>(null);
  useEffect(() => {
    painel.current?.focus();
  }, []);
  return (
    <aside
      ref={painel}
      className="formulario painel"
      role={role}
      aria-label={titulo}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          fechar();
        }
      }}
    >
      {children}
    </aside>
  );
}

/** Caixas de marcar de um catálogo, com "marcar todos" e "limpar". */
export function Caixas({ legenda, catalogo, marcados, mudar }: { legenda: string; catalogo: readonly { codigo: string; rotulo: string }[]; marcados: string[]; mudar: (m: string[]) => void }) {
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
