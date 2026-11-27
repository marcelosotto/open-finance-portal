import type { CodigoDoPerfil } from '../api/tipos';

/** O perfil fixo de teste do local (RN05) e o usuário sugerido na execução local do back-office. */
export interface PerfilDeTeste {
  codigo: CodigoDoPerfil;
  nome: string;
  usuario: string;
}

export const PERFIS: readonly PerfilDeTeste[] = [
  { codigo: 'atendimento', nome: 'Atendimento', usuario: 'bruna.teste' },
  { codigo: 'engenharia', nome: 'Engenharia', usuario: 'igor.teste' },
  { codigo: 'configuracao', nome: 'Configuração', usuario: 'caio.teste' },
];

const CHAVE = 'portal.perfil';

/** O perfil guardado no navegador; só o código do perfil, nunca dado de cliente (constituição V). */
export function perfilGuardado(armazenamento: Pick<Storage, 'getItem'> | undefined): PerfilDeTeste {
  const codigo = armazenamento?.getItem(CHAVE);
  return PERFIS.find((p) => p.codigo === codigo) ?? PERFIS[0]!;
}

export function guardarPerfil(armazenamento: Pick<Storage, 'setItem'> | undefined, perfil: PerfilDeTeste): void {
  armazenamento?.setItem(CHAVE, perfil.codigo);
}
