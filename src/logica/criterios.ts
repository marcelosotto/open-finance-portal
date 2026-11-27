/**
 * Conferência do critério só para ligar o botão cedo (R1 do plano); quem decide é o BFF (RN10, PR04).
 * O valor digitado nunca sai daqui a não ser no corpo do POST da busca (PR05).
 */
export type TipoDeCriterio = 'documento' | 'consentimento' | 'protocolo';

function digitos(valor: string): string {
  return valor.replace(/\D/g, '');
}

function alfanumericos(valor: string): string {
  return valor.replace(/[^0-9A-Za-z]/g, '').toUpperCase();
}

function verificadorDoCpf(parte: string, peso: number): number {
  const total = [...parte].reduce((acumulado, c, i) => acumulado + Number(c) * (peso - i), 0);
  const resto = total % 11;
  return resto < 2 ? 0 : 11 - resto;
}

function verificadorDoCnpj(parte: string): number {
  let total = 0;
  let peso = 2;
  for (let i = parte.length - 1; i >= 0; i--) {
    total += (parte.charCodeAt(i) - 48) * peso;
    peso = peso === 9 ? 2 : peso + 1;
  }
  const resto = total % 11;
  return resto < 2 ? 0 : 11 - resto;
}

export function cpfValido(valor: string): boolean {
  const d = digitos(valor);
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) {
    return false;
  }
  return verificadorDoCpf(d.slice(0, 9), 10) === Number(d[9]) && verificadorDoCpf(d.slice(0, 10), 11) === Number(d[10]);
}

export function cnpjValido(valor: string): boolean {
  const t = alfanumericos(valor);
  if (t.length !== 14 || !/^\d\d$/.test(t.slice(12)) || /^(.)\1+$/.test(t)) {
    return false;
  }
  return verificadorDoCnpj(t.slice(0, 12)) === Number(t[12]) && verificadorDoCnpj(t.slice(0, 13)) === Number(t[13]);
}

/** O documento é CPF ou CNPJ; devolve o tipo do contrato ou nulo se inválido. */
export function tipoDoDocumento(valor: string): 'cpf' | 'cnpj' | null {
  if (cpfValido(valor)) {
    return 'cpf';
  }
  return cnpjValido(valor) ? 'cnpj' : null;
}

const CONSENTIMENTO = /^urn:[a-zA-Z0-9][a-zA-Z0-9-]{0,31}:[a-zA-Z0-9()+,\-.:=@;$_!*%/?#]+$/;
const PROTOCOLO = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export function consentimentoValido(valor: string): boolean {
  return valor.length <= 256 && CONSENTIMENTO.test(valor);
}

export function protocoloValido(valor: string): boolean {
  return PROTOCOLO.test(valor);
}

/** Máscara automática do campo de documento (T01): CPF até 11 dígitos, CNPJ (inclusive alfanumérico) depois. */
export function mascararDocumento(valor: string): string {
  const t = alfanumericos(valor).slice(0, 14);
  if (t.length <= 11 && /^\d*$/.test(t)) {
    return t
      .replace(/^(\d{3})(\d)/, '$1.$2')
      .replace(/^(\d{3}\.\d{3})(\d)/, '$1.$2')
      .replace(/^(\d{3}\.\d{3}\.\d{3})(\d)/, '$1-$2');
  }
  return t
    .replace(/^(\w{2})(\w)/, '$1.$2')
    .replace(/^(\w{2}\.\w{3})(\w)/, '$1.$2')
    .replace(/^(\w{2}\.\w{3}\.\w{3})(\w)/, '$1/$2')
    .replace(/^(\w{2}\.\w{3}\.\w{3}\/\w{4})(\w)/, '$1-$2');
}

/** A frase de erro de cada campo, como na T01. */
export const MENSAGENS: Record<TipoDeCriterio, string> = {
  documento: 'Confira o número digitado',
  consentimento: 'Confira o código da autorização',
  protocolo: 'Confira o protocolo. Ele tem 36 caracteres, com letras, números e hífens',
};

export function valido(tipo: TipoDeCriterio, valor: string): boolean {
  switch (tipo) {
    case 'documento':
      return tipoDoDocumento(valor) !== null;
    case 'consentimento':
      return consentimentoValido(valor);
    default:
      return protocoloValido(valor);
  }
}
