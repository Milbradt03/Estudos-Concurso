import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, limparBanco } from './db';
import { criarConcurso, garantirBancasPadrao, modeloInss2022 } from './concursos';
import { adicionarDisciplina, adicionarTopico } from './edital';
import { adiarSimulado, agendarSimulado, calcularResultado, ErroSimulado, itensDoSimulado, proximoSimulado, registrarResultado, simuladosDoConcurso } from './simulados';
import { ErroMeta, planoSemanal, progressoMetas, salvarMeta, salvarPlanoSemanal } from './metas';
import { anotacoesDoConcurso, criarAnotacao, ErroDiario, normalizar } from './diario';
import { lancarSessaoManual } from './sessoes';
import { lancarQuestoes } from './questoes';
import { periodoSemana } from '../calculos/horas';
import { ativos } from './repositorio';

let c: { id: string };
let p1: string, p2: string, port: string, esp: string;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 5, 14, 0, 0)); // sábado
  await limparBanco();
  await garantirBancasPadrao();
  c = await criarConcurso(modeloInss2022());
  const provas = ativos(await db.provas_config.where('concurso_id').equals(c.id).toArray()).sort((a, b) => a.ordem - b.ordem);
  [p1, p2] = provas.map((p) => p.id);
  port = (await adicionarDisciplina(c.id, 'Língua Portuguesa', p1)).id;
  esp = (await adicionarDisciplina(c.id, 'Seguridade Social', p2)).id;
});
afterEach(() => vi.useRealTimers());

async function contexto() {
  const disciplinas = ativos(await db.disciplinas.where('concurso_id').equals(c.id).toArray());
  const provas = ativos(await db.provas_config.where('concurso_id').equals(c.id).toArray());
  return { disciplinas, provas };
}

describe('simulados', () => {
  it('agenda semanalmente no mesmo dia da semana', async () => {
    const l = await agendarSimulado({ concurso_id: c.id, nome: 'Simulado INSS', banca: 'CEBRASPE', data_prevista: '2026-12-12', observacao: '' }, { semanas: 4 });
    expect(l.map((s) => s.data_prevista)).toEqual(['2026-12-12', '2026-12-19', '2026-12-26', '2027-01-02']);
    expect(l[3].nome).toBe('Simulado INSS 4');
    await adiarSimulado(l[0].id, '2026-12-13');
    const prox = proximoSimulado(await simuladosDoConcurso(c.id));
    expect(prox?.data_prevista).toBe('2026-12-13');
    expect(prox?.status).toBe('adiado');
  });

  it('calcula nota líquida por prova e verifica os mínimos do INSS 2022 só no tamanho real', async () => {
    const [s] = await agendarSimulado({ concurso_id: c.id, nome: 'S1', banca: 'CEBRASPE', data_prevista: '2026-12-05', observacao: '' });
    // P1: 50 itens, 30 certos 15 errados 5 brancos = 15 (mín. 10). P2: 70 itens, 40 C 25 E 5 B = 15 (mín. 21) → reprovado.
    await registrarResultado(s.id, '2026-12-05', [
      { disciplina_id: port, acertos: 30, erros: 15, brancos: 5 },
      { disciplina_id: esp, acertos: 40, erros: 25, brancos: 5 },
    ], '');
    const { disciplinas, provas } = await contexto();
    const r = calcularResultado(await itensDoSimulado(s.id), disciplinas, provas, { acerto: 1, erro: -1, branco: 0 }, 36);
    expect(r.porProva.map((p) => p.nota)).toEqual([15, 15]);
    expect(r.nota).toBe(30);
    expect(r.tamanhoReal).toBe(true);
    expect(r.minimos?.aprovado).toBe(false);
    expect(r.minimos?.motivos.join(' ')).toMatch(/abaixo do mínimo de 21/);
    expect(r.minimos?.motivos.join(' ')).toMatch(/Total: 30 pontos, abaixo do mínimo de 36/);
    const salvo = await db.simulados.get(s.id);
    expect([salvo?.status, salvo?.total, salvo?.acertos]).toEqual(['realizado', 120, 70]);
  });

  it('simulado menor que a prova não é avaliado pelos mínimos; correção substitui os itens', async () => {
    const [s] = await agendarSimulado({ concurso_id: c.id, nome: 'S2', banca: 'CEBRASPE', data_prevista: '2026-12-01', observacao: '' });
    await registrarResultado(s.id, '2026-12-01', [{ disciplina_id: port, acertos: 8, erros: 2, brancos: 0 }], '');
    await registrarResultado(s.id, '2026-12-01', [{ disciplina_id: port, acertos: 7, erros: 3, brancos: 0 }], 'corrigido');
    const itens = await itensDoSimulado(s.id);
    expect(itens).toHaveLength(1);
    const { disciplinas, provas } = await contexto();
    const r = calcularResultado(itens, disciplinas, provas, { acerto: 1, erro: -1, branco: 0 }, 36);
    expect(r.nota).toBe(4);
    expect(r.minimos).toBeNull();
  });

  it('valida o resultado', async () => {
    const [s] = await agendarSimulado({ concurso_id: c.id, nome: 'S3', banca: '', data_prevista: '2026-12-01', observacao: '' });
    await expect(registrarResultado(s.id, '2026-12-01', [], '')).rejects.toThrow(ErroSimulado);
    await expect(registrarResultado(s.id, '2026-12-09', [{ disciplina_id: port, acertos: 1, erros: 0, brancos: 0 }], '')).rejects.toThrow(/futuro/);
    await expect(agendarSimulado({ concurso_id: c.id, nome: ' ', banca: '', data_prevista: '2026-12-01', observacao: '' })).rejects.toThrow(/nome/);
  });
});

describe('metas e plano semanal', () => {
  it('soma o realizado da semana (segunda a domingo) por tipo e disciplina', async () => {
    await salvarMeta({ concurso_id: c.id, tipo: 'horas', disciplina_id: null, valor: 10 });
    await salvarMeta({ concurso_id: c.id, tipo: 'questoes', disciplina_id: port, valor: 50 });
    await salvarMeta({ concurso_id: c.id, tipo: 'questoes', disciplina_id: port, valor: 40 }); // atualiza, não duplica
    const t = await adicionarTopico(port, null, 'Ortografia');
    await lancarSessaoManual({ concurso_id: c.id, disciplina_id: port, topico_id: t.id, data: '2026-12-01', hora_inicio: '08:00', hora_fim: '10:30', minutos_efetivos: null, observacao: '' });
    await lancarSessaoManual({ concurso_id: c.id, disciplina_id: port, topico_id: t.id, data: '2026-11-29', hora_inicio: '08:00', hora_fim: '10:00', minutos_efetivos: null, observacao: '' }); // semana anterior
    await lancarQuestoes({ concurso_id: c.id, disciplina_id: port, topico_id: null, banca: '', origem: '', data: '2026-12-02', acertos: 15, erros: 5, brancos: 0, observacao: '' });
    await lancarQuestoes({ concurso_id: c.id, disciplina_id: esp, topico_id: null, banca: '', origem: '', data: '2026-12-02', acertos: 5, erros: 5, brancos: 0, observacao: '' });
    const pr = await progressoMetas(c.id, periodoSemana());
    expect(pr).toHaveLength(2);
    const horas = pr.find((x) => x.meta.tipo === 'horas')!;
    expect(horas.realizado).toBeCloseTo(2.5);
    expect(horas.pct).toBeCloseTo(25);
    const q = pr.find((x) => x.meta.tipo === 'questoes')!;
    expect([q.meta.valor, q.realizado, q.pct]).toEqual([40, 20, 50]);
    await expect(salvarMeta({ concurso_id: c.id, tipo: 'questoes', disciplina_id: null, valor: 0 })).rejects.toThrow(ErroMeta);
  });

  it('grava as horas planejadas de segunda a domingo', async () => {
    await salvarPlanoSemanal(c.id, [3, 3, 3, 3, 3, 5, 0]);
    expect(await planoSemanal(c.id)).toEqual([3, 3, 3, 3, 3, 5, 0]);
    await salvarPlanoSemanal(c.id, [2, 3, 3, 3, 3, 5, 1]);
    expect(await planoSemanal(c.id)).toEqual([2, 3, 3, 3, 3, 5, 1]);
    await expect(salvarPlanoSemanal(c.id, [25, 0, 0, 0, 0, 0, 0])).rejects.toThrow(ErroMeta);
  });
});

describe('diário', () => {
  it('grava anotações vinculadas e valida', async () => {
    await criarAnotacao({ concurso_id: c.id, disciplina_id: port, topico_id: null, data: '2026-12-04', tipo: 'dificil', texto: 'Crase antes de palavra feminina' });
    await criarAnotacao({ concurso_id: c.id, disciplina_id: null, topico_id: null, data: '2026-12-05', tipo: 'aprendi', texto: 'Revisar acentuação' });
    const l = await anotacoesDoConcurso(c.id);
    expect(l.map((a) => a.data)).toEqual(['2026-12-05', '2026-12-04']);
    expect(normalizar('Acentuação')).toBe('acentuacao');
    await expect(criarAnotacao({ concurso_id: c.id, disciplina_id: null, topico_id: null, data: '2026-12-05', tipo: 'outro', texto: '  ' })).rejects.toThrow(ErroDiario);
  });
});
