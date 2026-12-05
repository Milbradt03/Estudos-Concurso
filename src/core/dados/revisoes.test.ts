import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, limparBanco } from './db';
import { criarConcurso, garantirBancasPadrao, modeloInss2022 } from './concursos';
import { adicionarDisciplina, adicionarTopico, alterarStatus } from './edital';
import { lancarSessaoManual } from './sessoes';
import { atualizarStatusPorRevisoes, concluirRevisao, ErroRevisao, garantirRevisoes, revisoesDoTopico, salvarIntervalos } from './revisoes';
import { corrigirQuestoes, ErroQuestoes, lancarQuestoes, questoesDoConcurso } from './questoes';
import { datasRevisao, situacaoRevisao, validarIntervalos } from '../calculos/revisoes';
import { evolucaoSemanal, resumir } from '../calculos/desempenho';

let c: { id: string };
let disc: { id: string };
let topico: { id: string };

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 5, 14, 0, 0));
  await limparBanco();
  await garantirBancasPadrao();
  c = await criarConcurso(modeloInss2022());
  disc = await adicionarDisciplina(c.id, 'Direito Administrativo', null);
  topico = await adicionarTopico(disc.id, null, 'Atos administrativos');
});
afterEach(() => vi.useRealTimers());

const sessao = (data: string) => lancarSessaoManual({ concurso_id: c.id, disciplina_id: disc.id, topico_id: topico.id, data, hora_inicio: '09:00', hora_fim: '10:00', minutos_efetivos: null, observacao: '' });

describe('cálculo de datas', () => {
  it('conta todos os intervalos a partir do primeiro estudo', () => {
    expect(datasRevisao('2026-12-01', [7, 14, 24, 34, 44, 54])).toEqual(['2026-12-08', '2026-12-15', '2026-12-25', '2027-01-04', '2027-01-14', '2027-01-24']);
  });
  it('valida intervalos', () => {
    expect(validarIntervalos([7, 14])).toBeNull();
    expect(validarIntervalos([14, 7])).toMatch(/crescentes/);
    expect(validarIntervalos([0])).toMatch(/inteiros/);
  });
  it('classifica a situação', () => {
    expect(situacaoRevisao({ status: 'pendente', data_prevista: '2026-12-04' }, '2026-12-05')).toBe('atrasada');
    expect(situacaoRevisao({ status: 'pendente', data_prevista: '2026-12-05' }, '2026-12-05')).toBe('hoje');
    expect(situacaoRevisao({ status: 'concluida', data_prevista: '2026-12-01' }, '2026-12-05')).toBe('concluida');
  });
});

describe('revisões no banco', () => {
  it('a primeira sessão gera as 6 revisões a partir da data do estudo, sem duplicar', async () => {
    await sessao('2026-12-01');
    await sessao('2026-12-03');
    await garantirRevisoes(topico.id);
    const rs = await revisoesDoTopico(topico.id);
    expect(rs.map((r) => r.data_prevista)).toEqual(['2026-12-08', '2026-12-15', '2026-12-25', '2027-01-04', '2027-01-14', '2027-01-24']);
  });

  it('sessão lançada com data anterior reagenda enquanto nenhuma revisão foi feita', async () => {
    await sessao('2026-12-03');
    await sessao('2026-11-20');
    expect((await revisoesDoTopico(topico.id))[0].data_prevista).toBe('2026-11-27');
  });

  it('marcar como estudado sem sessão usa hoje; desmarcar remove o calendário', async () => {
    await alterarStatus(topico.id, 'estudado');
    expect((await revisoesDoTopico(topico.id))[0].data_prevista).toBe('2026-12-12');
    await alterarStatus(topico.id, 'nao_iniciado');
    expect(await revisoesDoTopico(topico.id)).toHaveLength(0);
  });

  it('concluir revisão registra data, desempenho, questões e muda o tópico para revisado', async () => {
    await sessao('2026-11-20');
    const [r1] = await revisoesDoTopico(topico.id);
    const feita = await concluirRevisao(r1.id, { data_realizada: '2026-11-28', observacao: 'ok', questoes: { acertos: 8, erros: 2, brancos: 0 } });
    expect(feita.desempenho_pct).toBe(80);
    expect((await db.topicos.get(topico.id))?.status).toBe('revisado');
    const qs = await questoesDoConcurso(c.id);
    expect(qs[0]).toMatchObject({ origem: 'Revisão 1', total: 10, acertos: 8, banca: 'CEBRASPE' });
    await expect(concluirRevisao(r1.id, { data_realizada: '2026-11-28', observacao: '', questoes: null })).rejects.toThrow(ErroRevisao);
    // Concluída com atraso não desloca as seguintes
    expect((await revisoesDoTopico(topico.id))[1].data_prevista).toBe('2026-12-04');
  });

  it('revisão vencida coloca o tópico em "revisão pendente"', async () => {
    await sessao('2026-11-20');
    await alterarStatus(topico.id, 'estudado');
    expect(await atualizarStatusPorRevisoes(c.id)).toBe(1);
    expect((await db.topicos.get(topico.id))?.status).toBe('revisao_pendente');
  });

  it('novos intervalos reagendam as pendentes e ajustam a quantidade', async () => {
    await sessao('2026-12-01');
    await salvarIntervalos(c.id, [1, 3, 10, 30, 60, 90, 120], true);
    const rs = await revisoesDoTopico(topico.id);
    expect(rs.map((r) => r.data_prevista)).toEqual(['2026-12-02', '2026-12-04', '2026-12-11', '2026-12-31', '2027-01-30', '2027-03-01', '2027-03-31']);
    await salvarIntervalos(c.id, [7, 14], true);
    const depois = await revisoesDoTopico(topico.id);
    expect(depois.filter((r) => r.status === 'pendente')).toHaveLength(2);
  });
});

describe('questões', () => {
  const entrada = () => ({ concurso_id: c.id, disciplina_id: disc.id, topico_id: topico.id, banca: 'CEBRASPE', origem: 'Prova INSS 2016', data: '2026-12-04', acertos: 26, erros: 10, brancos: 4, observacao: '' });

  it('calcula o total e valida', async () => {
    const q = await lancarQuestoes(entrada());
    expect(q.total).toBe(40);
    await expect(lancarQuestoes({ ...entrada(), acertos: 0, erros: 0, brancos: 0 })).rejects.toThrow(ErroQuestoes);
    await expect(lancarQuestoes({ ...entrada(), acertos: -1 })).rejects.toThrow(ErroQuestoes);
    await expect(lancarQuestoes({ ...entrada(), data: '2026-12-06' })).rejects.toThrow('futuro');
    await corrigirQuestoes(q.id, { ...entrada(), acertos: 30, erros: 10 });
    expect((await db.lancamentos_questoes.get(q.id))?.total).toBe(44);
  });

  it('resumo com aproveitamento líquido CEBRASPE e amostra mínima', () => {
    const r = resumir([{ total: 40, acertos: 26, erros: 10, brancos: 4 }], { acerto: 1, erro: -1, branco: 0 });
    expect(r).toMatchObject({ pctAcertos: 65, pctErros: 25, aproveitamento: 40, amostraSuficiente: true });
    expect(resumir([{ total: 5, acertos: 5, erros: 0, brancos: 0 }], { acerto: 1, erro: -1, branco: 0 }).amostraSuficiente).toBe(false);
    expect(resumir([], { acerto: 1, erro: -1, branco: 0 }).pctAcertos).toBeNull();
  });

  it('evolução por semana', async () => {
    await lancarQuestoes(entrada());
    await lancarQuestoes({ ...entrada(), data: '2026-11-24', acertos: 5, erros: 5, brancos: 0 });
    const ev = evolucaoSemanal(await questoesDoConcurso(c.id), { acerto: 1, erro: -1, branco: 0 });
    expect(ev.map((e) => [e.semana, e.resumo.pctAcertos])).toEqual([['2026-11-23', 50], ['2026-11-30', 65]]);
  });
});
