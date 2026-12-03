import type { PerfilDeTeste } from '../logica/perfis';
import type { Problema } from './tipos';

/** Frase do estado comum "Módulo indisponível (total)", quando nem o BFF responde. */
export const SEM_RESPOSTA = 'Não conseguimos carregar esta tela agora. Tente de novo em alguns minutos.';

export type Resposta<T> = { ok: true; dados: T; etag?: string } | { ok: false; problema: Problema };

/**
 * Pedido ao BFF, sempre pelo próprio endereço do portal (/v1), com o perfil fixo de teste (RN05, ADR-010).
 * Erro vira o problem+json do BFF; sem resposta, o estado comum de módulo indisponível.
 */
export async function pedir<T>(perfil: PerfilDeTeste, caminho: string, opcoes: { metodo?: 'GET' | 'POST' | 'PUT' | 'DELETE'; corpo?: unknown; cabecalhos?: Record<string, string>; formulario?: FormData } = {}): Promise<Resposta<T>> {
  const cabecalhos: Record<string, string> = {
    'X-Perfil-Teste': perfil.codigo,
    'X-Usuario-Teste': perfil.usuario,
    Accept: 'application/json, application/problem+json',
  };
  Object.assign(cabecalhos, opcoes.cabecalhos);
  // Com formulário (o arquivo do retorno oficial do MQD), o navegador põe o Content-Type multipart com o limite.
  if (opcoes.corpo !== undefined && opcoes.formulario === undefined) {
    cabecalhos['Content-Type'] = 'application/json';
  }

  let resposta: Response;
  try {
    resposta = await fetch(caminho, {
      method: opcoes.metodo ?? 'GET',
      headers: cabecalhos,
      body: opcoes.formulario ?? (opcoes.corpo === undefined ? undefined : JSON.stringify(opcoes.corpo)),
    });
  } catch {
    return { ok: false, problema: { type: 'urn:portal:sem-resposta', title: SEM_RESPOSTA, status: 0 } };
  }

  const texto = await resposta.text();
  let corpo: unknown = null;
  try {
    corpo = texto ? JSON.parse(texto) : null;
  } catch {
    corpo = null;
  }

  if (resposta.ok) {
    return { ok: true, dados: corpo as T, etag: resposta.headers.get('ETag') ?? undefined };
  }

  const problema = corpo as Partial<Problema> | null;
  return {
    ok: false,
    problema: {
      type: problema?.type ?? 'urn:portal:sem-resposta',
      title: problema?.title ?? SEM_RESPOSTA,
      status: resposta.status,
      correlationId: problema?.correlationId,
      detail: problema?.detail,
      errors: problema?.errors,
    },
  };
}
