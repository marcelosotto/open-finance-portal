import { useState, type ReactNode } from 'react';
import type { Eu } from '../api/tipos';
import { SITUACAO, menuNavegavel } from '../logica/menus';
import { PERFIS, type PerfilDeTeste } from '../logica/perfis';

interface Props {
  perfil: PerfilDeTeste;
  trocarPerfil: (perfil: PerfilDeTeste) => void;
  eu: Eu | null;
  tela: string;
  abrir: (codigo: string) => void;
  children: ReactNode;
}

/**
 * A casca no formato do portal interno (ADR-010): menu escuro à esquerda, que abre e fecha, e barra clara no
 * topo com o nome do produto e o seletor de perfil. O menu vem de GET /v1/eu (RN04).
 */
export function Casca({ perfil, trocarPerfil, eu, tela, abrir, children }: Props) {
  const [aberto, setAberto] = useState(true);
  const menus = eu ? menuNavegavel(eu.menus) : [];

  return (
    <div className={`casca ${aberto ? 'menu-aberto' : 'menu-fechado'}`}>
      <nav className="menu-lateral" aria-label="Menu principal">
        <button
          type="button"
          className="alternar-menu"
          aria-expanded={aberto}
          aria-label={aberto ? 'Fechar o menu' : 'Abrir o menu'}
          onClick={() => setAberto(!aberto)}
        >
          ☰
        </button>
        {aberto && (
          <ul>
            <li>
              <button type="button" className={tela === SITUACAO.codigo ? 'ativo' : ''} onClick={() => abrir(SITUACAO.codigo)}>
                {SITUACAO.nome}
              </button>
            </li>
            {menus.map((menu) => (
              <li key={menu.codigo}>
                <span className="grupo">{menu.nome}</span>
                <ul>
                  {menu.telas.map((t) => (
                    <li key={t.codigo}>
                      <button type="button" className={tela === t.codigo ? 'ativo' : ''} onClick={() => abrir(t.codigo)}>
                        {t.nome}
                      </button>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </nav>
      <div className="area">
        <header className="barra-do-topo">
          <span className="produto">Plataforma de Open Finance</span>
          <label className="seletor-de-perfil">
            Perfil de teste
            <select
              value={perfil.codigo}
              onChange={(e) => trocarPerfil(PERFIS.find((p) => p.codigo === e.target.value) ?? PERFIS[0]!)}
            >
              {PERFIS.map((p) => (
                <option key={p.codigo} value={p.codigo}>
                  {p.nome}
                </option>
              ))}
            </select>
          </label>
          <span className="usuario">{eu?.usuario.nome ?? perfil.usuario}</span>
        </header>
        <main className="conteudo">{children}</main>
      </div>
    </div>
  );
}
