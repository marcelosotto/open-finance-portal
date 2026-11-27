import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { pedir } from './api/bff';
import type { Eu, Problema } from './api/tipos';
import { Casca } from './componentes/Casca';
import { Carregando, ProblemaNaTela } from './componentes/Basicos';
import { TELAS_PRONTAS, acoesDaTela, nomeDaTela, telaInicial } from './logica/menus';
import { guardarPerfil, perfilGuardado, type PerfilDeTeste } from './logica/perfis';
import { Busca } from './telas/Busca';
import { Fluxos, NaoDisponivel, SaudeDoColetor, TelaDoBff } from './telas/Coleta';
import { Auditoria, BancosSimulados, CenariosDoSimulador, PerfisDoSimulador } from './telas/Simulador';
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
      return <Fluxos perfil={perfil} />;
    case 'T40':
      return <BancosSimulados perfil={perfil} podeAlterar={acoesDaTela(codigo, eu.menus).includes('alterar')} abrir={abrir} />;
    case 'T41':
      return <PerfisDoSimulador perfil={perfil} />;
    case 'T42':
      return <CenariosDoSimulador perfil={perfil} podeAlterar={acoesDaTela(codigo, eu.menus).includes('alterar')} abrir={abrir} />;
    case 'T53':
      return <Auditoria perfil={perfil} />;
    case 'T32':
      return <TelaDoBff perfil={perfil} titulo={nome} caminho="/v1/configuracao/itens/coletor.cota" explicacao="A cota da coleta, os filtros da biblioteca, as famílias e o semáforo do Coletor." />;
    default:
      return <TelaDoBff perfil={perfil} titulo={nome} caminho="/v1/configuracao/itens" explicacao="As instituições e os endpoints da coleta ativa: URL base, QCA, referência do certificado e situação." />;
  }
}
