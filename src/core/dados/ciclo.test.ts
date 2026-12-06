import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, limparBanco } from './db';
import { criarConcurso, garantirBancasPadrao, modeloInss2022 } from './concursos';
import { adicionarDisciplina } from './edital';
import { ajustarTempoBloco, avancarBloco, blocosSugeridos, cicloDoConcurso, irParaBloco, salvarCiclo, voltarBloco } from './ciclo';
import { lancarSessaoManual } from './sessoes';
import { progressoDoBloco } from '../calculos/ciclo';
import type { Disciplina } from './tipos';

let cid = '';
let ds: Disciplina[] = [];
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 6, 8, 0, 0));
  await limparBanco();
  await garantirBancasPadrao();
  cid = (await criarConcurso(modeloInss2022())).id;
  ds = [];
  for (const n of ['Língua Portuguesa', 'Ética no Serviço Público', 'Noções de Direito Constitucional', 'Noções de Direito Administrativo', 'Noções de Informática', 'Raciocínio Lógico-Matemático', 'Conhecimentos Específicos']) {
    ds.push(await adicionarDisciplina(cid, n, null));
  }
});
afterEach(() => vi.useRealTimers());

const progresso = async () => {
  const c = (await cicloDoConcurso(cid))!;
  return progressoDoBloco(c, await db.sessoes_estudo.toArray())!;
};

describe('ciclo de estudos', () => {
  it('monta o ciclo sugerido do INSS com 14 blocos e 20 horas', () => {
    const b = blocosSugeridos(ds);
    expect(b).toHaveLength(14);
    expect(b.reduce((s, x) => s + x.minutos, 0)).toBe(1200);
    expect(b[0].disciplina_id).toBe(ds[6].id);
    expect(b[13]).toMatchObject({ disciplina_id: ds[0].id, minutos: 60, observacao: 'Só questões' });
  });

  it('conta só o tempo da disciplina do bloco atual, desde que o bloco começou', async () => {
    const c = await salvarCiclo(cid, blocosSugeridos(ds));
    expect(c.posicao).toBe(0);
    vi.setSystemTime(new Date(2026, 11, 6, 10, 0, 0));
    await lancarSessaoManual({ concurso_id: cid, disciplina_id: ds[6].id, topico_id: null, data: '2026-12-06', hora_inicio: '08:30', hora_fim: '09:30', minutos_efetivos: null, observacao: '' });
    await lancarSessaoManual({ concurso_id: cid, disciplina_id: ds[0].id, topico_id: null, data: '2026-12-06', hora_inicio: '09:30', hora_fim: '09:50', minutos_efetivos: null, observacao: '' });
    // lançada à mão depois do início do bloco conta, mesmo com horário anterior
    await lancarSessaoManual({ concurso_id: cid, disciplina_id: ds[6].id, topico_id: null, data: '2026-12-05', hora_inicio: '08:00', hora_fim: '08:30', minutos_efetivos: null, observacao: '' });
    expect(await progresso()).toMatchObject({ segundos: 5400, alvo: 7200, cumprido: false, faltam: 1800 });
    // depois de avançar e voltar, a contagem do bloco recomeça
    vi.setSystemTime(new Date(2026, 11, 6, 11, 0, 0));
    await avancarBloco(c.id);
    await voltarBloco(c.id);
    expect(await progresso()).toMatchObject({ segundos: 0 });
    await ajustarTempoBloco(c.id, 120);
    expect(await progresso()).toMatchObject({ segundos: 7200, cumprido: true });
  });

  it('avança, volta, dá a volta no ciclo e mantém o bloco atual ao editar', async () => {
    const c = await salvarCiclo(cid, blocosSugeridos(ds));
    await ajustarTempoBloco(c.id, 30);
    let x = await avancarBloco(c.id);
    expect(x).toMatchObject({ posicao: 1, ajuste_seg: 0, voltas: 0 });
    x = await irParaBloco(c.id, 13);
    x = await avancarBloco(c.id);
    expect(x).toMatchObject({ posicao: 0, voltas: 1 });
    x = await voltarBloco(c.id);
    expect(x).toMatchObject({ posicao: 13, voltas: 0 });
    // editar: remove o primeiro bloco; o bloco atual (o último) continua sendo o atual
    const blocos = x.blocos.slice(1);
    x = await salvarCiclo(cid, blocos);
    expect(x.posicao).toBe(12);
    expect(x.blocos[x.posicao].observacao).toBe('Só questões');
  });

  it('valida os blocos', async () => {
    await expect(salvarCiclo(cid, [])).rejects.toThrow('pelo menos um bloco');
    await expect(salvarCiclo(cid, [{ id: 'a', disciplina_id: '', minutos: 60, observacao: '' }])).rejects.toThrow('disciplina do bloco 1');
    await expect(salvarCiclo(cid, [{ id: 'a', disciplina_id: ds[0].id, minutos: 2, observacao: '' }])).rejects.toThrow('5 a 600');
  });
});
