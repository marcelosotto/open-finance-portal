const BRASILIA_MS = -3 * 60 * 60_000;

function emBrasilia(instante: string): Date {
  return new Date(new Date(instante).getTime() + BRASILIA_MS);
}

function dois(n: number): string {
  return String(n).padStart(2, '0');
}

/** "10:42:30", no horário de Brasília, para "atualizado às" (T00, T30). */
export function horaComSegundos(instante: string): string {
  const d = emBrasilia(instante);
  return `${dois(d.getUTCHours())}:${dois(d.getUTCMinutes())}:${dois(d.getUTCSeconds())}`;
}

/** "27/11 às 10:42", no horário de Brasília. */
export function diaEHora(instante: string): string {
  const d = emBrasilia(instante);
  return `${dois(d.getUTCDate())}/${dois(d.getUTCMonth() + 1)} às ${dois(d.getUTCHours())}:${dois(d.getUTCMinutes())}`;
}

/** "4 min", "2 h", "1 h 30 min" para o atraso da coleta (T30). */
export function atraso(minutos: number | undefined): string {
  const m = minutos ?? 0;
  if (m < 60) {
    return `${m} min`;
  }
  const h = Math.floor(m / 60);
  const resto = m % 60;
  return resto === 0 ? `${h} h` : `${h} h ${resto} min`;
}

/** "0,4%" para a taxa de erro (0.004). */
export function percentual(fracao: number | undefined): string {
  return `${((fracao ?? 0) * 100).toFixed(1).replace('.', ',')}%`;
}
