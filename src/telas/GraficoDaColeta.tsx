import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { EvolucaoDosErros } from '../api/tipos';
import { Carregando, useBff } from '../componentes/Basicos';
import { diaEHora, milhar } from '../logica/datas';
import { caminhoDaLinha, caminhoDoGrafico, horaMaisPerto, horasDoGrafico, topoDoEixo, xDaHora, type HoraDoGrafico } from '../logica/grafico';
import type { PerfilDeTeste } from '../logica/perfis';
import { ProblemaNaTela } from './ProblemaDosErros';

/** A largura do desenho (viewBox) e as margens: o eixo à esquerda e os rótulos diretos das linhas à direita. */
const LARGURA = 760;
const ESQUERDA = 52;
const DIREITA = 120;
const PLOT = LARGURA - ESQUERDA - DIREITA;
const ALTURA_DO_PAINEL = 96;
const RESPIRO = 10;

/** As séries: a cor de cada uma é fixa (a do erro é a mesma vermelha da tela) e a sem falha é tracejada, para não depender só da cor. */
const SERIES = {
  coletas: { nome: 'Coletas', cor: 'var(--suave)', traco: undefined },
  comErro: { nome: 'Com erro', cor: 'var(--vermelho)', traco: undefined },
  semContarFalha: { nome: 'Sem contar falha', cor: 'var(--primaria)', traco: '6 4' },
} as const;

type Serie = keyof typeof SERIES;

const horaCurta = (instante: string) => `${diaEHora(instante).slice(-5, -3)}h`;

/**
 * As coletas e os erros por hora (T30 e o zoom de um banco), da evolução do Coletor sem filtro de erro. Dois painéis com o
 * mesmo eixo de horas, cada um com a sua escala, porque as coletas são dezenas de vezes os erros: em cima, o volume; embaixo,
 * as que contam falha e as que não contam. Passar o ponteiro (ou as setas, com o foco) mostra os números da hora; a tabela
 * tem os mesmos números sem depender do ponteiro.
 */
export function GraficoDaColeta({ perfil, banco, horas }: { perfil: PerfilDeTeste; banco?: string; horas: number }) {
  const { estado } = useBff<EvolucaoDosErros>(perfil, caminhoDoGrafico(banco, horas), 60_000, true);
  return (
    <section className="grafico-da-coleta" aria-label="Gráfico da coleta">
      <h2>Coletas e erros por hora · últimas {horas} horas</h2>
      {estado.tipo === 'carregando' && <Carregando />}
      {estado.tipo === 'erro' && <ProblemaNaTela problema={estado.problema} />}
      {estado.tipo === 'pronto' && <Desenho horas={horasDoGrafico(estado.dados.itens)} />}
    </section>
  );
}

function Desenho({ horas }: { horas: HoraDoGrafico[] }) {
  const [foco, setFoco] = useState<number | null>(null);
  if (horas.length === 0) {
    return <p className="vazio">Nenhuma coleta no período.</p>;
  }
  const topoDasColetas = topoDoEixo(Math.max(...horas.map((h) => h.coletas)));
  const topoDosErros = topoDoEixo(Math.max(...horas.map((h) => Math.max(h.comErro, h.semContarFalha))));
  const alturaTotal = 2 * (ALTURA_DO_PAINEL + RESPIRO * 2) + 24;
  const topoDoSegundo = ALTURA_DO_PAINEL + RESPIRO * 3;

  const mover = (e: PointerEvent<SVGRectElement>) => {
    const caixa = e.currentTarget.getBoundingClientRect();
    setFoco(horaMaisPerto(((e.clientX - caixa.left) / caixa.width) * PLOT, horas.length, PLOT));
  };
  const teclar = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const passo = e.key === 'ArrowLeft' ? -1 : 1;
      setFoco((atual) => Math.min(horas.length - 1, Math.max(0, (atual ?? horas.length - 1) + (atual === null ? 0 : passo))));
    }
  };
  const marcada = foco === null ? null : horas[foco]!;
  const xMarcado = foco === null ? 0 : ESQUERDA + xDaHora(foco, horas.length, PLOT);
  const rotulos = [0, Math.floor((horas.length - 1) / 2), horas.length - 1].filter((v, i, a) => a.indexOf(v) === i);

  return (
    <>
      <ul className="legenda" aria-label="Legenda">
        {(Object.keys(SERIES) as Serie[]).map((s) => (
          <li key={s}>
            <svg width="22" height="10" aria-hidden="true">
              <line x1="1" y1="5" x2="21" y2="5" stroke={SERIES[s].cor} strokeWidth="2" strokeDasharray={SERIES[s].traco} strokeLinecap="round" />
            </svg>
            {SERIES[s].nome}
          </li>
        ))}
      </ul>
      <div className="quadro-do-grafico">
        <svg
          viewBox={`0 0 ${LARGURA} ${alturaTotal}`}
          role="img"
          aria-label={`Coletas e erros por hora, de ${diaEHora(horas[0]!.hora)} a ${diaEHora(horas[horas.length - 1]!.hora)}. Os números estão na tabela abaixo.`}
          tabIndex={0}
          onKeyDown={teclar}
          onBlur={() => setFoco(null)}
        >
          <Painel titulo="Coletas" topo={topoDasColetas} y={RESPIRO} horas={horas} series={['coletas']} />
          <Painel titulo="Erros" topo={topoDosErros} y={topoDoSegundo} horas={horas} series={['comErro', 'semContarFalha']} />
          {rotulos.map((i) => (
            <text key={i} className="eixo" x={ESQUERDA + xDaHora(i, horas.length, PLOT)} y={alturaTotal - 6} textAnchor={i === 0 ? 'start' : i === horas.length - 1 ? 'end' : 'middle'}>
              {i === horas.length - 1 ? `${horaCurta(horas[i]!.hora)} (agora)` : horaCurta(horas[i]!.hora)}
            </text>
          ))}
          {marcada && <line className="cursor" x1={xMarcado} x2={xMarcado} y1={RESPIRO} y2={topoDoSegundo + ALTURA_DO_PAINEL} />}
          <rect x={ESQUERDA - 8} y={0} width={PLOT + 16} height={alturaTotal - 20} fill="transparent" onPointerMove={mover} onPointerLeave={() => setFoco(null)} />
        </svg>
        {marcada && (
          <div className="dica" role="status" style={{ left: `${(xMarcado / LARGURA) * 100}%`, transform: xMarcado > LARGURA / 2 ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)' }}>
            <strong>{diaEHora(marcada.hora)}</strong>
            <span>
              <i style={{ borderColor: SERIES.coletas.cor }} /> <b>{milhar(marcada.coletas)}</b> coletas
            </span>
            <span>
              <i style={{ borderColor: SERIES.comErro.cor }} /> <b>{milhar(marcada.comErro)}</b> com erro
            </span>
            <span>
              <i style={{ borderColor: SERIES.semContarFalha.cor, borderStyle: 'dashed' }} /> <b>{milhar(marcada.semContarFalha)}</b> sem contar falha
            </span>
          </div>
        )}
      </div>
      <p className="nota">Cada ponto é uma hora, no horário de Brasília. A última ainda está em andamento, por isso costuma ficar mais baixa. Os dois painéis têm escalas diferentes.</p>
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

/** Um painel: a grade recessiva com o zero e o topo, as linhas e o rótulo direto no último ponto de cada uma. */
function Painel({ titulo, topo, y, horas, series }: { titulo: string; topo: number; y: number; horas: HoraDoGrafico[]; series: Serie[] }) {
  const ultimo = horas.length - 1;
  const xUltimo = ESQUERDA + xDaHora(ultimo, horas.length, PLOT);
  const yDe = (v: number) => y + ALTURA_DO_PAINEL - (Math.min(v, topo) / topo) * ALTURA_DO_PAINEL;
  const posicoes = series.map((s) => yDe(horas[ultimo]![s]));
  // Dois rótulos diretos muito perto um do outro se afastam, para não se encostarem.
  if (posicoes.length === 2 && Math.abs(posicoes[0]! - posicoes[1]!) < 13) {
    const meio = (posicoes[0]! + posicoes[1]!) / 2;
    const [a, b] = posicoes[0]! <= posicoes[1]! ? [0, 1] : [1, 0];
    posicoes[a] = meio - 7;
    posicoes[b] = meio + 7;
  }
  return (
    <g aria-hidden="true">
      <text className="eixo" x={ESQUERDA - 8} y={y + 4} textAnchor="end">
        {milhar(topo)}
      </text>
      <text className="eixo" x={ESQUERDA - 8} y={y + ALTURA_DO_PAINEL + 4} textAnchor="end">
        0
      </text>
      <text className="titulo-do-painel" x={ESQUERDA} y={y - 1}>
        {titulo}
      </text>
      <line className="grade" x1={ESQUERDA} x2={ESQUERDA + PLOT} y1={y + ALTURA_DO_PAINEL / 2} y2={y + ALTURA_DO_PAINEL / 2} />
      <line className="base" x1={ESQUERDA} x2={ESQUERDA + PLOT} y1={y + ALTURA_DO_PAINEL} y2={y + ALTURA_DO_PAINEL} />
      {series.map((s, i) => (
        <g key={s}>
          <path
            d={caminhoDaLinha(horas.map((h) => h[s]), PLOT, ALTURA_DO_PAINEL, topo)}
            transform={`translate(${ESQUERDA},${y})`}
            fill="none"
            stroke={SERIES[s].cor}
            strokeWidth="2"
            strokeDasharray={SERIES[s].traco}
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
          <circle cx={xUltimo} cy={yDe(horas[ultimo]![s])} r="4" fill={SERIES[s].cor} stroke="var(--painel)" strokeWidth="2" />
          <text className="rotulo-da-linha" x={xUltimo + 10} y={posicoes[i]! + 4}>
            {milhar(horas[ultimo]![s])} {SERIES[s].nome.toLowerCase()}
          </text>
        </g>
      ))}
    </g>
  );
}
