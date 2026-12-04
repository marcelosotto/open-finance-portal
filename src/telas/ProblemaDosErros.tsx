import type { Problema } from '../api/tipos';
import { ProblemaNaTela as ProblemaComum } from '../componentes/Basicos';
import { semErrosNoAmbiente } from '../logica/erros';

/**
 * O erro de um pedido do zoom e do gráfico da coleta. Onde a base de transações do Coletor está desligada (produção, até o
 * jurídico), o BFF diz que os erros não estão disponíveis neste ambiente: um aviso, sem "Tentar de novo" (ADR-012 do Coletor).
 */
export function ProblemaNaTela({ problema, tentar }: { problema: Problema; tentar?: () => void }) {
  if (semErrosNoAmbiente(problema)) {
    return (
      <div className="aviso neutro" role="status" aria-label="Erros indisponíveis">
        <p>{problema.title}</p>
        <p className="explicacao">Os erros e as chamadas ficam na base de transações do Coletor, que está desligada neste ambiente.</p>
      </div>
    );
  }
  return <ProblemaComum problema={problema} tentar={tentar} />;
}
