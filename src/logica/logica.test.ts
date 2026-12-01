import { palavraGeral, semaforo } from './cores';
import {
  MENSAGENS,
  cnpjValido,
  consentimentoValido,
  cpfValido,
  mascararDocumento,
  protocoloValido,
  tipoDoDocumento,
  valido,
} from './criterios';
import { atraso, diaEHora, horaComSegundos, percentual, quandoComHora } from './datas';
import { SITUACAO, TELAS_PRONTAS, enderecoDaTela, lerEndereco, menuNavegavel, nomeDaTela, telaInicial } from './menus';
import { PERFIS, guardarPerfil, perfilGuardado } from './perfis';
import type { Menu } from '../api/tipos';

describe('perfis de teste (RN05, ADR-010)', () => {
  it('usa o perfil guardado e cai no Atendimento sem ele', () => {
    expect(perfilGuardado({ getItem: () => 'engenharia' }).usuario).toBe('igor.teste');
    expect(perfilGuardado({ getItem: () => 'visitante' }).codigo).toBe('atendimento');
    expect(perfilGuardado(undefined).codigo).toBe('atendimento');
  });

  it('só há Atendimento e Engenharia; o antigo "configuracao" guardado cai no padrão', () => {
    expect(PERFIS.map((p) => p.codigo)).toEqual(['atendimento', 'engenharia']);
    expect(perfilGuardado({ getItem: () => 'configuracao' }).codigo).toBe('atendimento');
  });

  it('guarda só o código do perfil', () => {
    const guardado: string[] = [];
    guardarPerfil({ setItem: (_, v) => guardado.push(v) }, PERFIS[1]!);
    guardarPerfil(undefined, PERFIS[1]!);
    expect(guardado).toEqual(['engenharia']);
  });
});

describe('semáforo com ícone e palavra (RNF10)', () => {
  it.each([
    ['verde', '✓', 'Tudo certo'],
    ['amarelo', '!', 'Atenção'],
    ['vermelho', '✕', 'Problema'],
    ['cinza', '?', 'Sem informação'],
    [undefined, '?', 'Sem informação'],
  ] as const)('%s', (cor, icone, palavra) => {
    expect(semaforo(cor)).toMatchObject({ icone, palavra });
  });

  it('verde com informação faltando', () => {
    expect(palavraGeral('verde', true)).toBe('Tudo certo, com informação faltando');
    expect(palavraGeral('verde', false)).toBe('Tudo certo');
    expect(palavraGeral('amarelo', true)).toBe('Atenção');
  });
});

describe('critérios da busca (RN10, T01)', () => {
  it.each([
    ['123.456.789-09', true],
    ['12345678909', true],
    ['123.456.789-00', false],
    ['123.456.789-19', false],
    ['111.111.111-11', false],
    ['1234567890', false],
  ])('CPF %s', (valor, esperado) => expect(cpfValido(valor)).toBe(esperado));

  it.each([
    ['11.222.333/0001-81', true],
    ['00.000.000/0031-07', true],
    ['12.ABC.345/01DE-35', true],
    ['11.222.333/0001-00', false],
    ['11.222.333/0001-80', false],
    ['12.ABC.345/01DE-3A', false],
    ['11.111.111/1111-11', false],
    ['1122233300018', false],
  ])('CNPJ %s', (valor, esperado) => expect(cnpjValido(valor)).toBe(esperado));

  it('documento vira cpf, cnpj ou nada', () => {
    expect(tipoDoDocumento('123.456.789-09')).toBe('cpf');
    expect(tipoDoDocumento('11.222.333/0001-81')).toBe('cnpj');
    expect(tipoDoDocumento('123')).toBeNull();
  });

  it('consentimento e protocolo', () => {
    expect(consentimentoValido('urn:bancoalfa:C1DD33123')).toBe(true);
    expect(consentimentoValido('bancoalfa:C1')).toBe(false);
    expect(consentimentoValido('urn:bancoalfa:' + 'a'.repeat(250))).toBe(false);
    expect(protocoloValido('8f2b6d1e-4c3a-4b8e-9f5d-2a1c7e9b0d34')).toBe(true);
    expect(protocoloValido('nao-e-um-uuid')).toBe(false);
  });

  it('valido por tipo, com a frase da T01', () => {
    expect(valido('documento', '123.456.789-09')).toBe(true);
    expect(valido('consentimento', 'urn:bancoalfa:C1')).toBe(true);
    expect(valido('protocolo', 'x')).toBe(false);
    expect(MENSAGENS.documento).toBe('Confira o número digitado');
  });

  it.each([
    ['12345678909', '123.456.789-09'],
    ['1234', '123.4'],
    ['', ''],
    ['11222333000181', '11.222.333/0001-81'],
    ['12abc34501de35', '12.ABC.345/01DE-35'],
    ['112223330001819999', '11.222.333/0001-81'],
  ])('máscara de %s', (valor, esperado) => expect(mascararDocumento(valor)).toBe(esperado));
});

describe('datas no horário de Brasília', () => {
  it('hora, dia e atraso', () => {
    expect(horaComSegundos('2026-11-27T13:42:30.000Z')).toBe('10:42:30');
    expect(diaEHora('2026-11-27T02:05:00.000Z')).toBe('26/11 às 23:05');
    expect(atraso(4)).toBe('4 min');
    expect(atraso(undefined)).toBe('0 min');
    expect(atraso(120)).toBe('2 h');
    expect(atraso(90)).toBe('1 h 30 min');
    expect(percentual(0.004)).toBe('0,4%');
    expect(percentual(undefined)).toBe('0,0%');
  });

  it('hoje, ontem e amanhã pelo dia de Brasília (T02)', () => {
    const agora = '2026-11-23T12:00:00.000Z';
    expect(quandoComHora('2026-11-23T10:00:00.000Z', agora)).toBe('Hoje às 07:00');
    // 01:00 UTC do dia 23 ainda é dia 22 em Brasília.
    expect(quandoComHora('2026-11-23T01:00:00.000Z', agora)).toBe('Ontem às 22:00');
    expect(quandoComHora('2026-11-24T09:05:00.000Z', agora)).toBe('Amanhã às 06:05');
    expect(quandoComHora('2026-11-20T17:02:00.000Z', agora)).toBe('20/11 às 14:02');
    expect(quandoComHora('2020-01-01T12:00:00.000Z')).toBe('01/01 às 09:00');
  });
});

describe('menu do BFF (RN04)', () => {
  const menus: Menu[] = [
    {
      codigo: 'atendimento',
      nome: 'Atendimento',
      telas: [
        { codigo: 'T01', nome: 'Busca do cliente', acoes: ['fazer'] },
        { codigo: 'T02', nome: 'Resultado do cliente', acoes: ['ver'] },
      ],
    },
    { codigo: 'fluxo', nome: 'Só fluxo', telas: [{ codigo: 'T07', nome: 'Detalhe', acoes: ['ver'] }] },
    { codigo: 'coletor', nome: 'Coletor', telas: [{ codigo: 'T30', nome: 'Saúde', acoes: ['ver'] }] },
  ];

  it('tira as telas de fluxo e os menus vazios', () => {
    expect(menuNavegavel(menus).map((m) => [m.codigo, m.telas.map((t) => t.codigo)])).toEqual([
      ['atendimento', ['T01']],
      ['coletor', ['T30']],
    ]);
  });

  it('abre a tela do endereço só se liberada', () => {
    expect(telaInicial('#T30', menus)).toBe('T30');
    expect(telaInicial('#T07', menus)).toBe('T00');
    expect(telaInicial('', menus)).toBe('T00');
    expect(telaInicial('#T30?transmissora=abc', menus)).toBe('T30');
  });

  it('endereço com o filtro de entrada', () => {
    expect(enderecoDaTela('T34')).toBe('T34');
    expect(enderecoDaTela('T34', { transmissora: 'a b' })).toBe('T34?transmissora=a+b');
    expect(lerEndereco('#T34?transmissora=a+b')).toEqual({ codigo: 'T34', parametros: { transmissora: 'a b' } });
    expect(lerEndereco('#T30')).toEqual({ codigo: 'T30', parametros: {} });
    expect(TELAS_PRONTAS.has('T34')).toBe(true);
  });

  it('nome da tela', () => {
    expect(nomeDaTela('T00', menus)).toBe(SITUACAO.nome);
    expect(nomeDaTela('T30', menus)).toBe('Saúde');
    expect(nomeDaTela('T99', menus)).toBe('T99');
    expect(TELAS_PRONTAS.has('T31')).toBe(true);
  });
});

describe('motivo da mudança (RN35)', () => {
  it('de 10 a 1000 caracteres, sem contar os espaços das pontas', async () => {
    const { conferirMotivo, cabecalhoDoMotivo, motivoParaEnviar, MOTIVO_LONGO, MOTIVO_PADRAO } = await import('./motivo');
    expect(conferirMotivo('')).toBeNull();
    expect(conferirMotivo('curto')).toBeNull();
    expect(conferirMotivo('teste de instabilidade')).toBeNull();
    expect(conferirMotivo('m'.repeat(1001))).toBe(MOTIVO_LONGO);
    expect(motivoParaEnviar('   ')).toBe(MOTIVO_PADRAO);
    expect(motivoParaEnviar(' teste ')).toBe('teste (completado pelo portal)');
    expect(motivoParaEnviar('teste de instabilidade')).toBe('teste de instabilidade');
    expect(cabecalhoDoMotivo(' migração de endereço ')).toBe('migra%C3%A7%C3%A3o%20de%20endere%C3%A7o');
  });
});

describe('ações da tela (RN04)', () => {
  it('lê as ações liberadas', async () => {
    const { acoesDaTela } = await import('./menus');
    const menus: Menu[] = [{ codigo: 'simulador', nome: 'Simulador', telas: [{ codigo: 'T40', nome: 'Bancos', acoes: ['ver', 'alterar'] }] }];
    expect(acoesDaTela('T40', menus)).toEqual(['ver', 'alterar']);
    expect(acoesDaTela('T41', menus)).toEqual([]);
  });
});
