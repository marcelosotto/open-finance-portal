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

/** "Hoje às 07:00", "Ontem às 22:10", "Amanhã às 06:05" ou "20/11 às 14:02", no horário de Brasília (T02). */
export function quandoComHora(instante: string, agora: string = new Date().toISOString()): string {
  const d = emBrasilia(instante);
  const hora = `${dois(d.getUTCHours())}:${dois(d.getUTCMinutes())}`;
  const dia = (x: Date) => Math.floor(x.getTime() / 86_400_000);
  const nomes: Record<number, string> = { 0: 'Hoje', [-1]: 'Ontem', 1: 'Amanhã' };
  const nome = nomes[dia(d) - dia(emBrasilia(agora))];
  return nome ? `${nome} às ${hora}` : diaEHora(instante);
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

/** "29/11/2026" para a data que os dados cobrem; a data pura ("2026-11-29") não muda de fuso. */
export function dataCompleta(valor: string): string {
  const pura = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
  if (pura) {
    return `${pura[3]}/${pura[2]}/${pura[1]}`;
  }
  const d = emBrasilia(valor);
  return `${dois(d.getUTCDate())}/${dois(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}

/** "há 3 min", "há 2 h", "há 1 dia" entre o instante e a referência (a hora da leitura da saúde). */
export function haQuanto(instante: string, agora: string): string {
  const minutos = Math.max(0, Math.floor((new Date(agora).getTime() - new Date(instante).getTime()) / 60_000));
  if (minutos < 1) {
    return 'há menos de 1 min';
  }
  if (minutos < 60) {
    return `há ${minutos} min`;
  }
  if (minutos < 24 * 60) {
    return `há ${Math.floor(minutos / 60)} h`;
  }
  const dias = Math.floor(minutos / (24 * 60));
  return `há ${dias} ${dias === 1 ? 'dia' : 'dias'}`;
}

/** "1.240": número inteiro com o ponto do milhar. */
export function milhar(n: number): string {
  return String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
