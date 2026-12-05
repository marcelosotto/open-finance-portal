import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { pedir } from './api/bff';
import type { Eu, Problema } from './api/tipos';
import { Casca } from './componentes/Casca';
import { Carregando, ProblemaNaTela } from './componentes/Basicos';
import { TELAS_PRONTAS, acoesDaTela, enderecoDaTela, lerEndereco, nomeDaTela, telaInicial } from './logica/menus';
import { guardarPerfil, perfilGuardado, type PerfilDeTeste } from './logica/perfis';
import { parametrosDosErros } from './logica/erros';
import { Busca } from './telas/Busca';
import { DesempenhoDasTransmissoras } from './telas/Desempenho';
import { OcorrenciasDoPcm } from './telas/Ocorrencias';
import { InvestigarChamada, MetasDoPcm, VisaoGeralDoPcm } from './telas/Pcm';
import { AgendaDaColeta, Fluxos, NaoDisponivel, SaudeDoColetor } from './telas/Coleta';
import { ConfiguracaoDoColetor, TransmissorasDoColetor } from './telas/ConfiguracaoDoColetor';
import { Auditoria } from './telas/Simulador';
import { BancosSimulados, CenariosDoSimulador, PerfisDoSimulador } from './telas/SimuladorCadastros';
import { MassaDoSimulador, ReceptorasDoSimulador } from './telas/SimuladorMassa';
import { Situacao } from './telas/Situacao';
import { AlertasDoMqd, ConformidadeDoMqd, ErrosDoMqd, OutrasInstituicoes, PreviaDoIqd, ReprocessarNoMqd, RetornoOficialDoMqd } from './telas/Mqd';

const armazenamento = typeof window === 'undefined' ? undefined : window.localStorage;

/** O portal: perfil de teste, menu de GET /v1/eu e a tela aberta, guardada no endereço (#T30 ou #T34?transmissora=…). */
export function App() {
  const [perfil, setPerfil] = useState<PerfilDeTeste>(() => perfilGuardado(armazenamento));
  const [eu, setEu] = useState<Eu | null>(null);
  const [problema, setProblema] = useState<Problema | null>(null);
  const [tela, setTela] = useState('T00');
  const [parametros, setParametros] = useState<Record<string, string>>({});

  const carregarEu = useCallback(async () => {
    setEu(null);
    setProblema(null);
    const resposta = await pedir<Eu>(perfil, '/v1/eu');
    if (resposta.ok) {
      setEu(resposta.dados);
      const inicial = telaInicial(window.location.hash, resposta.dados.menus);
      const endereco = lerEndereco(window.location.hash);
      setTela(inicial);
      setParametros(inicial === endereco.codigo ? endereco.parametros : {});
    } else {
      setProblema(resposta.problema);
    }
  }, [perfil]);

  useEffect(() => {
    void carregarEu();
  }, [carregarEu]);

  // Voltar e avançar do navegador, e um link colado com #T12?mes=…&banco=…: a tela segue o endereço.
  useEffect(() => {
    const seguir = () => {
      if (!eu) {
        return;
      }
      const endereco = lerEndereco(window.location.hash);
      const codigo = telaInicial(window.location.hash, eu.menus);
      setTela(codigo);
      setParametros(codigo === endereco.codigo ? endereco.parametros : {});
    };
    window.addEventListener('hashchange', seguir);
    return () => window.removeEventListener('hashchange', seguir);
  }, [eu]);

  const abrir = (codigo: string, novos: Record<string, string> = {}) => {
    window.location.hash = enderecoDaTela(codigo, novos);
    setTela(codigo);
    setParametros(novos);
  };

  const trocarPerfil = (novo: PerfilDeTeste) => {
    guardarPerfil(armazenamento, novo);
    setPerfil(novo);
  };

  let conteudo: ReactNode;
  if (problema) {
    conteudo = <ProblemaNaTela problema={problema} tentar={() => void carregarEu()} />;
  } else if (!eu) {
    conteudo = <Carregando />;
  } else {
    conteudo = (
      <Tela codigo={tela} parametros={parametros} perfil={perfil} eu={eu} abrir={abrir} />
    );
  }

  return (
    <Casca perfil={perfil} trocarPerfil={trocarPerfil} eu={eu} tela={tela} abrir={abrir}>
      {conteudo}
    </Casca>
  );
}

function Tela({ codigo, parametros, perfil, eu, abrir }: { codigo: string; parametros: Record<string, string>; perfil: PerfilDeTeste; eu: Eu; abrir: (codigo: string, parametros?: Record<string, string>) => void }) {
  const nome = nomeDaTela(codigo, eu.menus);
  if (!TELAS_PRONTAS.has(codigo)) {
    return <NaoDisponivel titulo={nome} />;
  }

  switch (codigo) {
    case 'T00':
      return <Situacao perfil={perfil} engenharia={eu.perfis.includes('engenharia')} abrir={abrir} />;
    case 'T01':
      return <Busca perfil={perfil} />;
    case 'T10':
      return <PreviaDoIqd perfil={perfil} parametros={parametros} abrir={(novos) => abrir('T10', novos)} />;
    case 'T11':
      return <ConformidadeDoMqd perfil={perfil} parametros={parametros} abrir={(novos) => abrir('T11', novos)} />;
    case 'T12':
      return <OutrasInstituicoes perfil={perfil} parametros={parametros} abrir={(novos) => abrir('T12', novos)} />;
    case 'T13':
      return <ErrosDoMqd perfil={perfil} parametros={parametros} abrir={(novos) => abrir('T13', novos)} />;
    case 'T14':
      return <AlertasDoMqd perfil={perfil} podeReconhecer={acoesDaTela(codigo, eu.menus).includes('fazer')} />;
    case 'T15':
      return <RetornoOficialDoMqd perfil={perfil} />;
    case 'T16':
      return <ReprocessarNoMqd perfil={perfil} />;
    case 'T20':
      return <VisaoGeralDoPcm perfil={perfil} parametros={parametros} ir={abrir} />;
    case 'T22':
      return (
        <OcorrenciasDoPcm
          perfil={perfil}
          parametros={parametros}
          abrir={(novos) => abrir('T22', novos)}
          podeTratar={acoesDaTela(codigo, eu.menus).includes('fazer')}
          investigar={acoesDaTela('T23', eu.menus).length > 0 ? (fapi) => abrir('T23', { fapi }) : undefined}
        />
      );
    case 'T23':
      return <InvestigarChamada perfil={perfil} parametros={parametros} ir={abrir} />;
    case 'T25':
      return <MetasDoPcm perfil={perfil} podeAlterar={acoesDaTela(codigo, eu.menus).includes('alterar')} />;
    case 'T27':
      return <DesempenhoDasTransmissoras perfil={perfil} parametros={parametros} abrir={(novos) => abrir('T27', novos)} />;
    case 'T30':
      return (
        <SaudeDoColetor
          perfil={perfil}
          abrirAgenda={acoesDaTela('T34', eu.menus).length > 0 ? (novos) => abrir('T34', novos) : undefined}
          parametros={parametros}
          ir={(nivel) => abrir('T30', nivel ? parametrosDosErros(nivel) : {})}
          verFluxos={acoesDaTela('T34', eu.menus).length > 0}
        />
      );
    case 'T31':
      return <Fluxos perfil={perfil} podeReativar={acoesDaTela(codigo, eu.menus).includes('fazer')} />;
    case 'T34':
      return <AgendaDaColeta perfil={perfil} parametros={parametros} mudarEndereco={(novos) => abrir('T34', novos)} />;
    case 'T40':
      return <BancosSimulados perfil={perfil} podeAlterar={acoesDaTela(codigo, eu.menus).includes('alterar')} />;
    case 'T41':
      return <PerfisDoSimulador perfil={perfil} podeAlterar={acoesDaTela(codigo, eu.menus).includes('alterar')} />;
    case 'T42':
      return <CenariosDoSimulador perfil={perfil} podeAlterar={acoesDaTela(codigo, eu.menus).includes('alterar')} />;
    case 'T43':
      return (
        <MassaDoSimulador
          perfil={perfil}
          podeAlterar={acoesDaTela(codigo, eu.menus).includes('alterar')}
          consentimentos={{ ver: acoesDaTela('T44', eu.menus).length > 0, alterar: acoesDaTela('T44', eu.menus).includes('alterar') }}
        />
      );
    case 'T45':
      return <ReceptorasDoSimulador perfil={perfil} podeAlterar={acoesDaTela(codigo, eu.menus).includes('alterar')} />;
    case 'T53':
      return <Auditoria perfil={perfil} />;
    case 'T32':
      return <ConfiguracaoDoColetor perfil={perfil} podeAlterar={acoesDaTela(codigo, eu.menus).includes('alterar')} />;
    default:
      return <TransmissorasDoColetor perfil={perfil} podeAlterar={acoesDaTela(codigo, eu.menus).includes('alterar')} />;
  }
}
