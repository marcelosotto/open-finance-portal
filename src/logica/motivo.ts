/** O motivo de toda mudança (RN35): de 10 a 1000 caracteres; a frase é a de configuracao.feature. */
export const SEM_MOTIVO = 'Escreva o motivo da mudança';

export function conferirMotivo(motivo: string): string | null {
  const tamanho = motivo.trim().length;
  return tamanho >= 10 && tamanho <= 1000 ? null : SEM_MOTIVO;
}

/** O valor de X-Motivo: codificado por percentual, para o acento passar no cabeçalho HTTP (contrato do BFF). */
export function cabecalhoDoMotivo(motivo: string): string {
  return encodeURIComponent(motivo.trim());
}
