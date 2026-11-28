/** O resultado da reativação de um fluxo (spec 006 do BFF, C-06), em palavras da tela (T31). */
export function fraseDaReativacao(resultado: string): string {
  switch (resultado) {
    case 'reativado':
      return 'Reativado';
    case 'nao_estava_parado':
      return 'Não estava parado';
    case 'consentimento_sem_validade':
      return 'Autorização sem validade';
    case 'sem_resposta':
      return 'A transmissora não respondeu; tente de novo depois';
    default:
      return 'Não encontrado';
  }
}

/** Marca ou desmarca um fluxo na seleção do lote. */
export function alternar(selecionados: readonly string[], fluxoId: string): string[] {
  return selecionados.includes(fluxoId) ? selecionados.filter((f) => f !== fluxoId) : [...selecionados, fluxoId];
}
