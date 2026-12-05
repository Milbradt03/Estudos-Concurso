import { describe, expect, it } from 'vitest';
import type { SessaoEstudo } from '../dados/tipos';
import { duracaoEfetiva, estaRodando, formatarRelogio } from './cronometro';
import {
  inicioDaSemana, noPeriodo, periodoMes, periodoSemana, porDiaDaSemana, serieDiaria, serieMensal, sessoesValidas, somarPor, totalSegundos,
} from './horas';

const ev = (tipo: 'iniciar' | 'pausar' | 'continuar' | 'finalizar', hhmmss: string) => ({ tipo, instante: `2026-12-05T${hhmmss}.000Z` });

describe('cronômetro', () => {
  it('não conta o tempo pausado', () => {
    const eventos = [ev('iniciar', '10:00:00'), ev('pausar', '10:25:00'), ev('continuar', '10:40:00'), ev('finalizar', '11:00:00')];
    expect(duracaoEfetiva(eventos)).toBe(45 * 60);
  });
  it('conta até agora enquanto roda e para enquanto pausado', () => {
    const rodando = [ev('iniciar', '10:00:00')];
    expect(duracaoEfetiva(rodando, new Date('2026-12-05T10:01:30Z'))).toBe(90);
    expect(estaRodando(rodando)).toBe(true);
    const pausado = [ev('iniciar', '10:00:00'), ev('pausar', '10:10:00')];
    expect(duracaoEfetiva(pausado, new Date('2026-12-05T15:00:00Z'))).toBe(600);
    expect(estaRodando(pausado)).toBe(false);
  });
  it('ignora eventos repetidos e fora de ordem', () => {
    const eventos = [ev('pausar', '10:30:00'), ev('iniciar', '10:00:00'), ev('continuar', '10:05:00'), ev('pausar', '10:31:00')];
    expect(duracaoEfetiva(eventos)).toBe(30 * 60);
  });
  it('formata como relógio', () => {
    expect(formatarRelogio(3725)).toBe('01:02:05');
  });
});

const base = { user_id: null, criado_em: '', atualizado_em: '', excluido_em: null, versao: 1, dispositivo_origem: 'x' };
const s = (inicio: string, min: number, disciplina = 'd1', extra: Partial<SessaoEstudo> = {}): SessaoEstudo => ({
  ...base, id: Math.random().toString(), concurso_id: 'c', disciplina_id: disciplina, topico_id: null,
  inicio: new Date(inicio).toISOString(), fim: null, duracao_efetiva_seg: min * 60, origem: 'manual', estado: 'concluida', observacao: '', ...extra,
});

describe('horas estudadas', () => {
  // Datas locais (sem "Z") para não depender do fuso da máquina.
  const sessoes = [
    s('2026-12-05T09:00:00', 60, 'd1'), // sábado
    s('2026-12-01T09:00:00', 30, 'd2'), // terça
    s('2026-11-30T23:30:00', 90, 'd1'), // segunda, passa da meia-noite: conta na segunda
    s('2026-11-29T10:00:00', 45, 'd2'), // domingo da semana anterior
    s('2026-12-05T10:00:00', 999, 'd1', { estado: 'descartada' }),
    s('2026-12-05T11:00:00', 999, 'd1', { excluido_em: '2026-12-05T12:00:00Z' }),
  ];
  const validas = sessoesValidas(sessoes);

  it('considera só sessões concluídas e não excluídas', () => {
    expect(validas).toHaveLength(4);
    expect(totalSegundos(validas)).toBe(225 * 60);
  });
  it('semana começa na segunda-feira', () => {
    expect(inicioDaSemana('2026-12-05')).toBe('2026-11-30');
    expect(inicioDaSemana('2026-11-30')).toBe('2026-11-30');
    expect(inicioDaSemana('2026-12-06')).toBe('2026-11-30');
    const semana = periodoSemana('2026-12-05');
    expect(semana).toEqual({ inicio: '2026-11-30', fim: '2026-12-06' });
    expect(totalSegundos(validas.filter((x) => noPeriodo(x, semana)))).toBe(180 * 60);
    expect(periodoSemana('2026-12-05', -1)).toEqual({ inicio: '2026-11-23', fim: '2026-11-29' });
  });
  it('mês e meses anteriores', () => {
    expect(periodoMes('2026-12-05')).toEqual({ inicio: '2026-12-01', fim: '2026-12-31' });
    expect(periodoMes('2026-03-15', -1)).toEqual({ inicio: '2026-02-01', fim: '2026-02-28' });
    expect(serieMensal(validas, 2, '2026-12-05')).toEqual([{ mes: '2026-11', segundos: 135 * 60 }, { mes: '2026-12', segundos: 90 * 60 }]);
  });
  it('agrupa por disciplina, dia e dia da semana', () => {
    expect(Object.fromEntries(somarPor(validas, (x) => x.disciplina_id))).toEqual({ d1: 150 * 60, d2: 75 * 60 });
    const serie = serieDiaria(validas, { inicio: '2026-11-29', fim: '2026-12-01' });
    expect(serie.map((x) => x.segundos / 60)).toEqual([45, 90, 30]);
    expect(porDiaDaSemana(validas).map((x) => x / 60)).toEqual([90, 30, 0, 0, 0, 60, 45]);
  });
});
