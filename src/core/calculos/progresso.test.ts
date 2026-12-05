import { describe, expect, it } from 'vitest';
import type { LancamentoQuestoes, Revisao, SessaoEstudo, Topico } from '../dados/tipos';
import { calcularMetricas, formatarHoras, somarMetricas } from './progresso';

const base = { user_id: null, criado_em: '', atualizado_em: '', excluido_em: null, versao: 1, dispositivo_origem: 'x' };
const top = (id: string, parent: string | null, status: Topico['status'] = 'nao_iniciado'): Topico => ({
  ...base, id, concurso_id: 'c', disciplina_id: 'd', parent_id: parent, codigo: id, titulo: id, ordem: 0, nivel: 1,
  status, prioridade_manual: null, origem: 'manual',
});
const sessao = (topico: string, seg: number, inicio: string, estado: SessaoEstudo['estado'] = 'concluida'): SessaoEstudo => ({
  ...base, id: `s${Math.random()}`, concurso_id: 'c', disciplina_id: 'd', topico_id: topico, inicio, fim: null,
  duracao_efetiva_seg: seg, origem: 'manual', estado, observacao: '',
});
const questoes = (topico: string, total: number, acertos: number): LancamentoQuestoes => ({
  ...base, id: `q${Math.random()}`, concurso_id: 'c', disciplina_id: 'd', topico_id: topico, banca: '', origem: '',
  data: '2026-12-01', total, acertos, erros: total - acertos, brancos: 0, observacao: '',
});
const revisao = (topico: string, prevista: string, realizada: string | null): Revisao => ({
  ...base, id: `r${Math.random()}`, concurso_id: 'c', topico_id: topico, numero: 1, data_prevista: prevista,
  data_realizada: realizada, status: realizada ? 'concluida' : 'pendente', desempenho_pct: null, observacao: '',
});

describe('métricas do edital verticalizado', () => {
  const topicos = [top('5', null), top('5.1', '5', 'estudado'), top('5.2', '5', 'em_andamento'), top('5.3', '5'), top('5.3.1', '5.3', 'dominado'), top('5.3.2', '5.3')];
  const m = calcularMetricas({
    topicos,
    sessoes: [sessao('5.1', 3600, '2026-11-01T10:00:00Z'), sessao('5.3.1', 1800, '2026-10-20T10:00:00Z'), sessao('5.2', 999, '2026-01-01T00:00:00Z', 'descartada')],
    revisoes: [revisao('5.1', '2026-11-08', '2026-11-08'), revisao('5.1', '2026-11-15', null), revisao('5.3.1', '2026-11-10', null)],
    questoes: [questoes('5.1', 20, 15), questoes('5.3.1', 20, 9)],
  });

  it('conclusão conta só subtópicos-folha a partir de "Estudado"', () => {
    expect(m.get('5')!.folhas).toBe(4); // 5.1, 5.2, 5.3.1, 5.3.2
    expect(m.get('5')!.conclusao).toBe(50);
    expect(m.get('5.3')!.conclusao).toBe(50);
    expect(m.get('5.2')!.conclusao).toBe(0);
  });

  it('soma horas e questões dos subtópicos e ignora sessões descartadas', () => {
    expect(m.get('5')!.segundos).toBe(5400);
    expect(m.get('5')!.questoes).toBe(40);
    expect(m.get('5')!.percentualAcertos).toBe(60);
  });

  it('datas: primeiro estudo, última e próxima revisão', () => {
    expect(m.get('5')!.primeiroEstudo).toBe('2026-10-20T10:00:00Z');
    expect(m.get('5')!.ultimaRevisao).toBe('2026-11-08');
    expect(m.get('5')!.proximaRevisao).toBe('2026-11-10');
  });

  it('sem questões o percentual é nulo, não zero', () => {
    expect(m.get('5.3.2')!.percentualAcertos).toBeNull();
  });

  it('soma por disciplina', () => {
    const total = somarMetricas([m.get('5')!]);
    expect(total.conclusao).toBe(50);
    expect(formatarHoras(total.segundos)).toBe('1h30');
  });
});
