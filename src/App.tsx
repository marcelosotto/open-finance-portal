import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { pedir } from './api/bff';
import type { Eu, Problema } from './api/tipos';
import { Casca } from './componentes/Casca';
import { Carregando, ProblemaNaTela } from './componentes/Basicos';
import { TELAS_PRONTAS, acoesDaTela, nomeDaTela, telaInicial } from './logica/menus';
import { guardarPerfil, perfilGuardado, type PerfilDeTeste } from './logica/perfis';
import { Busca } from './telas/Busca';
import { Fluxos, NaoDisponivel, SaudeDoColetor } from './telas/Coleta';
import { ConfiguracaoDoColetor, TransmissorasDoColetor } from './telas/ConfiguracaoDoColetor';
import { Auditoria } from './telas/Simulador';
import { BancosSimulados, CenariosDoSimulador, PerfisDoSimulador } from './telas/SimuladorCadastros';
import { MassaDoSimulador, ReceptorasDoSimulador } from './telas/SimuladorMassa';
import { Situacao } from './telas/Situacao';

const armazenamento = typeof window === 'undefined' ? undefined : window.localStorage;

/** O portal: perfil de teste, menu de GET /v1/eu e a tela aberta, guardada no endereço (#T30). */
export function App() {
  const [perfil, setPerfil] = useState<PerfilDeTeste>(() => perfilGuardado(armazenamento));
  const [eu, setEu] = useState<Eu | null>(null);
  const [problema, setProblema] = useState<Problema | null>(null);
  const [tela, setTela] = useState('T00');

  const carregarEu = useCallback(async () => {
    setEu(null);
    setProblema(null);
    const resposta = await pedir<Eu>(perfil, '/v1/eu');
    if (resposta.ok) {
      setEu(resposta.dados);
      setTela(telaInicial(window.location.hash, resposta.dados.menus));
    } else {
      setProblema(resposta.problema);
    }
  }, [perfil]);

  useEffect(() => {
    void carregarEu();
  }, [carregarEu]);

  const abrir = (codigo: string) => {
    window.location.hash = codigo;
    setTela(codigo);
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
      <Tela codigo={tela} perfil={perfil} eu={eu} abrir={abrir} />
    );
  }

  return (
    <Casca perfil={perfil} trocarPerfil={trocarPerfil} eu={eu} tela={tela} abrir={abrir}>
      {conteudo}
    </Casca>
  );
}

function Tela({ codigo, perfil, eu, abrir }: { codigo: string; perfil: PerfilDeTeste; eu: Eu; abrir: (codigo: string) => void }) {
  const nome = nomeDaTela(codigo, eu.menus);
  if (!TELAS_PRONTAS.has(codigo)) {
    return <NaoDisponivel titulo={nome} />;
  }

  switch (codigo) {
    case 'T00':
      return <Situacao perfil={perfil} engenharia={eu.perfis.includes('engenharia')} abrir={abrir} />;
    case 'T01':
      return <Busca perfil={perfil} />;
    case 'T30':
      return <SaudeDoColetor perfil={perfil} />;
    case 'T31':
      return <Fluxos perfil={perfil} podeReativar={acoesDaTela(codigo, eu.menus).includes('fazer')} />;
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
