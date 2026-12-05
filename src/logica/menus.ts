import type { Menu, TelaDoMenu } from '../api/tipos';

/** As telas que o portal já desenha nesta spec. As demais abrem "Esta tela ainda não está disponível." */
export const TELAS_PRONTAS = new Set(['T00', 'T01', 'T10', 'T11', 'T12', 'T13', 'T14', 'T15', 'T16', 'T20', 'T22', 'T23', 'T25', 'T27', 'T30', 'T31', 'T32', 'T33', 'T34', 'T40', 'T41', 'T42', 'T43', 'T45', 'T53']);

/** As ações que o BFF liberou na tela (RN04); "alterar" liga os botões de mudar. */
export function acoesDaTela(codigo: string, menus: readonly Menu[]): readonly string[] {
  return menus.flatMap((m) => m.telas).find((t) => t.codigo === codigo)?.acoes ?? [];
}

/**
 * Telas que só se abrem a partir de outra (resultado, escalar, detalhe da Engenharia): fora do menu. A T44
 * (Consentimentos do Simulador) vive dentro da gaveta do cliente na Massa de dados (T43).
 */
const SO_POR_FLUXO = new Set(['T02', 'T03', 'T06', 'T07', 'T08', 'T09', 'T44']);

export const SITUACAO: TelaDoMenu = { codigo: 'T00', nome: 'Situação da plataforma', acoes: ['ver'] };

/** O menu do BFF (RN04) sem as telas de fluxo e sem menus que fiquem vazios. */
export function menuNavegavel(menus: readonly Menu[]): Menu[] {
  return menus
    .map((m) => ({ ...m, telas: m.telas.filter((t) => !SO_POR_FLUXO.has(t.codigo)) }))
    .filter((m) => m.telas.length > 0);
}

/** O endereço da tela com o filtro de entrada ("#T34?transmissora=…"), para abrir de outra tela e recarregar. */
export function enderecoDaTela(codigo: string, parametros: Record<string, string> = {}): string {
  const consulta = new URLSearchParams(parametros).toString();
  return consulta ? `${codigo}?${consulta}` : codigo;
}

/** O código e o filtro de entrada do endereço (#T34?transmissora=…). */
export function lerEndereco(hash: string): { codigo: string; parametros: Record<string, string> } {
  const texto = hash.replace(/^#/, '');
  const i = texto.indexOf('?');
  if (i < 0) {
    return { codigo: texto, parametros: {} };
  }
  return { codigo: texto.slice(0, i), parametros: Object.fromEntries(new URLSearchParams(texto.slice(i + 1))) };
}

/** A tela pedida no endereço (#T30), se o BFF a liberou; senão, a T00. */
export function telaInicial(hash: string, menus: readonly Menu[]): string {
  const { codigo } = lerEndereco(hash);
  const liberada = menuNavegavel(menus).some((m) => m.telas.some((t) => t.codigo === codigo));
  return liberada ? codigo : 'T00';
}

/** O nome da tela para o título, ou o código quando o BFF não a listou. */
export function nomeDaTela(codigo: string, menus: readonly Menu[]): string {
  if (codigo === SITUACAO.codigo) {
    return SITUACAO.nome;
  }
  return menus.flatMap((m) => m.telas).find((t) => t.codigo === codigo)?.nome ?? codigo;
}
