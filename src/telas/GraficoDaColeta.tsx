import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { EvolucaoDosErros } from '../api/tipos';
import { Carregando, useBff } from '../componentes/Basicos';
import { diaEHora, milhar } from '../logica/datas';
import { caminhoDaLinha, caminhoDoGrafico, horaMaisPerto, horasDoGrafico, topoDoEixo, xDaHora, type HoraDoGrafico } from '../logica/grafico';
import type { PerfilDeTeste } from '../logica/perfis';
import { ProblemaNaTela } from './ProblemaDosErros';

/** A largura do desenho (viewBox), a margem do eixo à esquerda e a altura da área das linhas. */
const LARGURA = 760;
const ESQUERDA = 56;
const DIREITA = 16;
const PLOT = LARGURA - ESQUERDA - DIREITA;
const ALTURA = 110;
const TOPO = 8;
const ALTURA_DO_SVG = TOPO + ALTURA + 24;

/** As séries: a cor de cada uma é fixa (a do erro é a mesma vermelha da tela) e a sem falha é tracejada, para não depender só da cor. */
const SERIES = {
  coletas: { nome: 'Coletas', cor: 'var(--suave)', traco: undefined, explicacao: 'todas as idas do Coletor aos bancos' },
  comErro: { nome: 'Com erro', cor: 'var(--vermelho)', traco: undefined, explicacao: 'deram errado e contam para a quarentena (500, 503, timeout…)' },
  semContarFalha: { nome: 'Sem contar falha', cor: 'var(--primaria)', traco: '6 4', explicacao: 'não trouxeram dado, mas não é falha (sem cota, 429, recurso indisponível, lista em preparação)' },
} as const;

type Serie = keyof typeof SERIES;

const horaCurta = (instante: string) => `${diaEHora(instante).slice(-5, -3)}h`;

/**
 * As coletas e os erros por hora (T30 e o zoom de um banco), da evolução do Coletor sem filtro de erro. São dois gráficos
 * separados, com as mesmas horas e escalas próprias, porque as coletas são dezenas de vezes os erros: o primeiro mostra o
 * volume; o segundo, as que contam falha e as que não contam. Passar o ponteiro (ou as setas, com o foco) marca a mesma
 * hora nos dois e mostra os números; a tabela tem os mesmos números sem depender do ponteiro.
 */
export function GraficoDaColeta({ perfil, banco, horas }: { perfil: PerfilDeTeste; banco?: string; horas: number }) {
  const [aberto, setAberto] = useState(graficosAbertos);
  // Recolhido, o gráfico nem pede a evolução ao BFF.
  const { estado } = useBff<EvolucaoDosErros>(perfil, aberto ? caminhoDoGrafico(banco, horas) : null, 60_000, true);
  const alternar = () => {
    guardarGraficosAbertos(!aberto);
    setAberto(!aberto);
  };
  return (
    <section className="grafico-da-coleta" aria-label="Gráfico da coleta">
      <div className="topo-do-grafico">
        <h2>Coletas e erros por hora · últimas {horas} horas</h2>
        <button type="button" className="link" aria-expanded={aberto} onClick={alternar}>
          {aberto ? 'Esconder os gráficos' : 'Mostrar os gráficos'}
        </button>
      </div>
      {aberto && estado.tipo === 'carregando' && <Carregando />}
      {aberto && estado.tipo === 'erro' && <ProblemaNaTela problema={estado.problema} />}
      {aberto && estado.tipo === 'pronto' && <Desenho horas={horasDoGrafico(estado.dados.itens)} />}
    </section>
  );
}

/** Se os gráficos ficam abertos ou recolhidos: a escolha vale para a Saúde e o zoom e fica guardada no navegador. */
const CHAVE_DOS_GRAFICOS = 'portal.graficosDaColeta';

function graficosAbertos(): boolean {
  try {
    return window.localStorage.getItem(CHAVE_DOS_GRAFICOS) !== 'recolhidos';
  } catch {
    return true;
  }
}

function guardarGraficosAbertos(aberto: boolean) {
  try {
    window.localStorage.setItem(CHAVE_DOS_GRAFICOS, aberto ? 'abertos' : 'recolhidos');
  } catch {
    // Sem armazenamento, a escolha vale só até recarregar a tela.
  }
}

function Desenho({ horas }: { horas: HoraDoGrafico[] }) {
  const [foco, setFoco] = useState<number | null>(null);
  if (horas.length === 0) {
    return <p className="vazio">Nenhuma coleta no período.</p>;
  }
  const agora = horas[horas.length - 1]!;
  const comum = { horas, foco, setFoco };
  return (
    <>
      <div className="paineis-do-grafico">
        <Painel
          {...comum}
          titulo="Quantas coletas o Coletor fez"
          explicacao="O volume de trabalho: sobe quando entra carga e desce quando a coleta do dia termina."
          series={['coletas']}
          topo={topoDoEixo(Math.max(...horas.map((h) => h.coletas)))}
        />
        <Painel
          {...comum}
          titulo="Quantas não trouxeram dado"
          explicacao="Os problemas: a linha vermelha é o que preocupa; a azul tracejada é o banco pedindo para voltar depois."
          series={['comErro', 'semContarFalha']}
          topo={topoDoEixo(Math.max(...horas.map((h) => Math.max(h.comErro, h.semContarFalha))))}
        />
      </div>
      <p className="nota">
        Cada ponto é uma hora, no horário de Brasília. A da direita é a hora de agora ({horaCurta(agora.hora)}), que ainda não terminou, por isso costuma ficar mais baixa. Os dois gráficos têm
        escalas diferentes: compare o formato das linhas, não a altura entre um e outro.
      </p>
      <details>
        <summary>Ver os números em tabela</summary>
        <table className="tabela" aria-label="Coletas e erros por hora, em tabela">
          <thead>
            <tr>
              <th scope="col">Hora</th>
              <th scope="col">Coletas</th>
              <th scope="col">Com erro</th>
              <th scope="col">Sem contar falha</th>
            </tr>
          </thead>
          <tbody>
            {horas.map((h) => (
              <tr key={h.hora}>
                <td>{diaEHora(h.hora)}</td>
                <td>{milhar(h.coletas)}</td>
                <td>{milhar(h.comErro)}</td>
                <td>{milhar(h.semContarFalha)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}

/** Um gráfico: o título e a frase do que ele mostra, a legenda com o número da hora de agora, o eixo e as linhas. */
function Painel({
  titulo,
  explicacao,
  series,
  topo,
  horas,
  foco,
  setFoco,
}: {
  titulo: string;
  explicacao: string;
  series: Serie[];
  topo: number;
  horas: HoraDoGrafico[];
  foco: number | null;
  setFoco: (f: number | null | ((atual: number | null) => number | null)) => void;
}) {
  const [aqui, setAqui] = useState(false);
  const ultimo = horas.length - 1;
  const yDe = (v: number) => TOPO + ALTURA - (Math.min(v, topo) / topo) * ALTURA;
  const rotulos = [0, Math.floor(ultimo / 2), ultimo].filter((v, i, a) => a.indexOf(v) === i);
  const marcada = foco === null ? null : horas[foco]!;
  const xMarcado = foco === null ? 0 : ESQUERDA + xDaHora(foco, horas.length, PLOT);

  const mover = (e: PointerEvent<SVGSVGElement>) => {
    const caixa = e.currentTarget.getBoundingClientRect();
    setAqui(true);
    setFoco(horaMaisPerto(((e.clientX - caixa.left) / caixa.width) * LARGURA - ESQUERDA, horas.length, PLOT));
  };
  const teclar = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const passo = e.key === 'ArrowLeft' ? -1 : 1;
      setAqui(true);
      setFoco((atual) => Math.min(ultimo, Math.max(0, (atual ?? ultimo) + (atual === null ? 0 : passo))));
    }
  };
  const sair = () => {
    setAqui(false);
    setFoco(null);
  };

  return (
    <figure className="painel-do-grafico" aria-label={titulo}>
      <figcaption>
        <h3>{titulo}</h3>
        <p className="explicacao">{explicacao}</p>
        <ul className="legenda" aria-label={`Legenda: ${titulo}`}>
          {series.map((s) => (
            <li key={s}>
              <svg width="24" height="10" aria-hidden="true">
                <line x1="1" y1="5" x2="23" y2="5" stroke={SERIES[s].cor} strokeWidth="2" strokeDasharray={SERIES[s].traco} strokeLinecap="round" />
              </svg>
              <span>
                <strong>{SERIES[s].nome}</strong>: {SERIES[s].explicacao}. <span className="agora">Agora: {milhar(horas[ultimo]![s])}</span>
              </span>
            </li>
          ))}
        </ul>
      </figcaption>
      <div className="quadro-do-grafico">
        <svg
          viewBox={`0 0 ${LARGURA} ${ALTURA_DO_SVG}`}
          role="img"
          aria-label={`${titulo}, por hora, de ${diaEHora(horas[0]!.hora)} a ${diaEHora(horas[ultimo]!.hora)}. Os números estão na tabela abaixo.`}
          tabIndex={0}
          onKeyDown={teclar}
          onBlur={sair}
          onPointerMove={mover}
          onPointerLeave={sair}
        >
          <text className="eixo" x={ESQUERDA - 8} y={TOPO + 4} textAnchor="end">
            {milhar(topo)}
          </text>
          <text className="eixo" x={ESQUERDA - 8} y={TOPO + ALTURA / 2 + 4} textAnchor="end">
            {milhar(topo / 2)}
          </text>
          <text className="eixo" x={ESQUERDA - 8} y={TOPO + ALTURA + 4} textAnchor="end">
            0
          </text>
          <line className="grade" x1={ESQUERDA} x2={ESQUERDA + PLOT} y1={TOPO} y2={TOPO} />
          <line className="grade" x1={ESQUERDA} x2={ESQUERDA + PLOT} y1={TOPO + ALTURA / 2} y2={TOPO + ALTURA / 2} />
          <line className="base" x1={ESQUERDA} x2={ESQUERDA + PLOT} y1={TOPO + ALTURA} y2={TOPO + ALTURA} />
          {rotulos.map((i) => (
            <text key={i} className="eixo" x={ESQUERDA + xDaHora(i, horas.length, PLOT)} y={ALTURA_DO_SVG - 4} textAnchor={i === 0 ? 'start' : i === ultimo ? 'end' : 'middle'}>
              {i === ultimo ? `${horaCurta(horas[i]!.hora)} (agora)` : horaCurta(horas[i]!.hora)}
            </text>
          ))}
          {series.map((s) => (
            <g key={s} aria-hidden="true">
              <path
                d={caminhoDaLinha(horas.map((h) => h[s]), PLOT, ALTURA, topo)}
                transform={`translate(${ESQUERDA},${TOPO})`}
                fill="none"
                stroke={SERIES[s].cor}
                strokeWidth="2"
                strokeDasharray={SERIES[s].traco}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              <circle cx={ESQUERDA + PLOT} cy={yDe(horas[ultimo]![s])} r="4" fill={SERIES[s].cor} stroke="var(--painel)" strokeWidth="2" />
            </g>
          ))}
          {marcada && (
            <g aria-hidden="true">
              <line className="cursor" x1={xMarcado} x2={xMarcado} y1={TOPO} y2={TOPO + ALTURA} />
              {series.map((s) => (
                <circle key={s} cx={xMarcado} cy={yDe(marcada[s])} r="4" fill={SERIES[s].cor} stroke="var(--painel)" strokeWidth="2" />
              ))}
            </g>
          )}
        </svg>
        {marcada && aqui && (
          <div className="dica" role="status" style={{ left: `${(xMarcado / LARGURA) * 100}%`, transform: xMarcado > LARGURA / 2 ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)' }}>
            <strong>{diaEHora(marcada.hora)}</strong>
            {series.map((s) => (
              <span key={s}>
                <i style={{ borderColor: SERIES[s].cor, borderTopStyle: SERIES[s].traco ? 'dashed' : 'solid' }} /> <b>{milhar(marcada[s])}</b> {SERIES[s].nome.toLowerCase()}
              </span>
            ))}
            {!series.includes('coletas') && <span>de {milhar(marcada.coletas)} coletas</span>}
          </div>
        )}
      </div>
    </figure>
  );
}
