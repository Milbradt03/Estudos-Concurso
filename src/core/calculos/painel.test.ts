import { describe, expect, it } from 'vitest';
import { calcularConquistas, calcularSequencia, controlePorDisciplina, faixaAcerto, novasConquistas, resumoPorDia, totalDisciplinas } from './painel';
import type { Disciplina, LancamentoQuestoes, Revisao, SessaoEstudo, Topico } from '../dados/tipos';
import { calcularMetricas } from './progresso';

const base = { user_id: 'u', criado_em: '', atualizado_em: '', excluido_em: null, versao: 1, dispositivo_origem: 'x' };
const sessao = (id: string, dia: string, seg: number, disc = 'd1'): SessaoEstudo => ({
  ...base, id, concurso_id: 'c', disciplina_id: disc, topico_id: null, inicio: new Date(`${dia}T10:00:00`).toISOString(), fim: null,
  duracao_efetiva_seg: seg, origem: 'manual', estado: 'concluida', observacao: '',
});
const questao = (id: string, data: string, acertos: number, erros: number, disc = 'd1'): LancamentoQuestoes => ({
  ...base, id, concurso_id: 'c', disciplina_id: disc, topico_id: null, banca: '', origem: '', data, total: acertos + erros, acertos, erros, brancos: 0, observacao: '',
});

describe('sequência de dias', () => {
  it('conta até ontem quando hoje ainda não teve estudo e guarda a maior', () => {
    const dias = new Set(['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23', '2026-12-03', '2026-12-04']);
    const s = calcularSequencia(dias, '2026-12-05');
    expect(s).toMatchObject({ atual: 2, estudouHoje: false, maior: 4 });
    expect(s.ultimos7.map((d) => d.estudou)).toEqual([false, false, false, false, true, true, false]);
  });
  it('inclui hoje quando já estudou', () => {
    expect(calcularSequencia(new Set(['2026-12-04', '2026-12-05']), '2026-12-05')).toMatchObject({ atual: 2, estudouHoje: true });
    expect(calcularSequencia(new Set(), '2026-12-05')).toMatchObject({ atual: 0, maior: 0 });
  });
});

describe('resumo e controle', () => {
  it('soma tempo e questões por dia da semana', () => {
    const l = resumoPorDia([sessao('s1', '2026-12-01', 1320), sessao('s2', '2026-12-09', 99)], [questao('q1', '2026-12-01', 3, 2)], { inicio: '2026-11-30', fim: '2026-12-06' });
    expect(l).toHaveLength(7);
    expect(l[1]).toMatchObject({ dia: '2026-12-01', segundos: 1320, acertos: 3, erros: 2, total: 5 });
    expect(l.reduce((a, d) => a + d.segundos, 0)).toBe(1320);
  });

  it('monta a linha de cada disciplina, inclusive sem estudo, e o total', () => {
    const disciplinas: Disciplina[] = [
      { ...base, id: 'd2', concurso_id: 'c', prova_config_id: null, nome: 'B', ordem: 2, peso: 1 },
      { ...base, id: 'd1', concurso_id: 'c', prova_config_id: null, nome: 'A', ordem: 1, peso: 1 },
    ];
    const topico = (id: string, disc: string, status: Topico['status']): Topico => ({ ...base, id, concurso_id: 'c', disciplina_id: disc, parent_id: null, codigo: id, titulo: id, ordem: 1, nivel: 1, status, prioridade_manual: null, origem: 'manual' });
    const topicos = [topico('t1', 'd1', 'estudado'), topico('t2', 'd1', 'nao_iniciado'), topico('t3', 'd2', 'nao_iniciado')];
    const rev = (id: string, data: string, status: Revisao['status'] = 'pendente'): Revisao => ({ ...base, id, concurso_id: 'c', topico_id: 't1', numero: 1, data_prevista: data, data_realizada: null, status, desempenho_pct: null, observacao: '' });
    const revisoes = [rev('r1', '2026-12-05'), rev('r2', '2026-12-01'), rev('r3', '2026-12-01', 'concluida'), rev('r4', '2026-12-10')];
    const sessoes = [sessao('s1', '2026-12-01', 3600)];
    const questoes = [questao('q1', '2026-12-01', 3, 2)];
    const metricas = calcularMetricas({ topicos, sessoes, revisoes, questoes });
    const linhas = controlePorDisciplina({ disciplinas, topicos, metricas, sessoes, questoes, revisoes, hoje: '2026-12-05' });
    expect(linhas.map((l) => l.disciplina.nome)).toEqual(['A', 'B']);
    expect(linhas[0]).toMatchObject({ revisoesHoje: 1, revisoesAtrasadas: 1, segundos: 3600, acertos: 3, erros: 2, total: 5, topicosConcluidos: 1, topicos: 2 });
    expect(linhas[1]).toMatchObject({ segundos: 0, total: 0, topicos: 1 });
    expect(totalDisciplinas(linhas)).toMatchObject({ segundos: 3600, total: 5, topicos: 3, topicosConcluidos: 1 });
  });

  it('classifica o % de acerto só com amostra suficiente', () => {
    expect(faixaAcerto(0, 0)).toBe('sem_dados');
    expect(faixaAcerto(3, 5)).toBe('poucos_dados');
    expect(faixaAcerto(5, 10)).toBe('fraco');
    expect(faixaAcerto(7, 10)).toBe('regular');
    expect(faixaAcerto(8, 10)).toBe('bom');
  });
});

describe('conquistas', () => {
  it('só concede marcos que os registros comprovam', () => {
    const nada = calcularConquistas({ sessoes: [], questoes: [], revisoes: [], simulados: [], maiorSequencia: 0, conclusaoEdital: null });
    expect(nada.filter((c) => c.obtida)).toEqual([]);
    const c = calcularConquistas({
      sessoes: [sessao('s1', '2026-12-01', 11 * 3600)], questoes: [questao('q1', '2026-12-01', 95, 5)], revisoes: [], simulados: [], maiorSequencia: 3, conclusaoEdital: 30,
    });
    const obtidas = c.filter((x) => x.obtida).map((x) => x.id);
    expect(obtidas).toEqual(['primeira-sessao', 'horas-10', 'seq-3', 'questoes-100', 'dia-90', 'edital-25']);
  });
});

describe('novasConquistas', () => {
  it('na primeira vez só registra, sem comemorar as antigas', () => {
    expect(novasConquistas(['a', 'b'], null)).toEqual({ novas: [], vistas: ['a', 'b'] });
  });
  it('aponta só as que ainda não foram vistas e as guarda', () => {
    expect(novasConquistas(['a', 'b', 'c'], ['a'])).toEqual({ novas: ['b', 'c'], vistas: ['a', 'b', 'c'] });
    expect(novasConquistas(['a'], ['a', 'b'])).toEqual({ novas: [], vistas: ['a', 'b'] });
  });
});
