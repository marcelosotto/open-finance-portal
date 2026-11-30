/**
 * O motivo de cada mudança (RN35). Na tela ele é opcional: a pessoa testa muito e não precisa inventar um motivo a cada
 * clique. O BFF ainda pede de 10 a 1000 caracteres, então o portal completa o que faltar com uma frase que deixa claro,
 * na auditoria, que o motivo não foi escrito por alguém.
 */
export const MOTIVO_LONGO = 'O motivo passa de 1000 caracteres';

/** O motivo que vai quando a pessoa não escreve nada. */
export const MOTIVO_PADRAO = 'Mudança de teste feita pelo portal, sem motivo informado.';

/** Só recusa o motivo comprido demais; vazio ou curto, o portal completa. */
export function conferirMotivo(motivo: string): string | null {
  return motivo.trim().length <= 1000 ? null : MOTIVO_LONGO;
}

/** O motivo que vai ao BFF: o escrito, completado quando tem menos de 10 caracteres. */
export function motivoParaEnviar(motivo: string): string {
  const escrito = motivo.trim();
  if (escrito.length === 0) {
    return MOTIVO_PADRAO;
  }
  return escrito.length >= 10 ? escrito : `${escrito} (completado pelo portal)`;
}

/** O valor de X-Motivo: codificado por percentual, para o acento passar no cabeçalho HTTP (contrato do BFF). */
export function cabecalhoDoMotivo(motivo: string): string {
  return encodeURIComponent(motivoParaEnviar(motivo));
}
