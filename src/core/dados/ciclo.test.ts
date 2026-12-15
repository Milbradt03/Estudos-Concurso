import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, limparBanco } from './db';
import { criarConcurso, garantirBancasPadrao, modeloInss2022 } from './concursos';
import { adicionarDisciplina } from './edital';
import { ajustarTempoBloco, aplicarCicloSugerido, avancarBloco, blocosSugeridos, cicloDoConcurso, irParaBloco, ITENS_PROVA_INSS_2022, salvarCiclo, segueSugestao, voltarBloco } from './ciclo';
import { lerDuracao, minutosPorDisciplina } from '../calculos/ciclo';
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
  it('monta o ciclo sugerido do INSS com 15 blocos, 20 horas e o peso da prova de 2022', () => {
    const b = blocosSugeridos(ds);
    expect(b).toHaveLength(15);
    expect(b.reduce((s, x) => s + x.minutos, 0)).toBe(1200);
    expect(b[0].disciplina_id).toBe(ds[6].id);
    expect(b[10]).toMatchObject({ disciplina_id: ds[0].id, minutos: 60, observacao: 'Só questões' });
    expect(ITENS_PROVA_INSS_2022.reduce((s, m) => s + m.itens, 0)).toBe(120);
    const min = Object.fromEntries(minutosPorDisciplina({ blocos: b }).map((d) => [d.disciplina_id, d.minutos]));
    // Português, Ética, Constitucional, Administrativo, Informática, RLM, Específicos
    expect(ds.map((d) => min[d.id])).toEqual([150, 60, 120, 120, 60, 60, 630]);
    // nenhuma disciplina repete em blocos seguidos
    b.forEach((x, i) => expect(x.disciplina_id).not.toBe(b[(i + 1) % b.length].disciplina_id));
  });

  it('aplica a nova distribuição num ciclo já existente, recomeçando do bloco 1', async () => {
    const antigo = await salvarCiclo(cid, [{ id: 'a', disciplina_id: ds[5].id, minutos: 180, observacao: '' }, { id: 'b', disciplina_id: ds[0].id, minutos: 90, observacao: '' }]);
    await avancarBloco(antigo.id);
    await avancarBloco(antigo.id);
    const sug = blocosSugeridos(ds);
    expect(segueSugestao((await cicloDoConcurso(cid))!.blocos, sug)).toBe(false);
    const c = await aplicarCicloSugerido(cid, sug);
    expect(c).toMatchObject({ id: antigo.id, posicao: 0, voltas: 1 });
    expect(segueSugestao(c.blocos, blocosSugeridos(ds))).toBe(true);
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
    x = await irParaBloco(c.id, 14);
    x = await avancarBloco(c.id);
    expect(x).toMatchObject({ posicao: 0, voltas: 1 });
    x = await voltarBloco(c.id);
    expect(x).toMatchObject({ posicao: 14, voltas: 0 });
    // editar: remove o primeiro bloco; o bloco atual (o último) continua sendo o atual
    const blocos = x.blocos.slice(1);
    x = await salvarCiclo(cid, blocos);
    expect(x.posicao).toBe(13);
    expect(x.blocos[x.posicao].disciplina_id).toBe(ds[4].id);
  });

  it('valida os blocos', async () => {
    await expect(salvarCiclo(cid, [])).rejects.toThrow('pelo menos um bloco');
    await expect(salvarCiclo(cid, [{ id: 'a', disciplina_id: '', minutos: 60, observacao: '' }])).rejects.toThrow('disciplina do bloco 1');
    await expect(salvarCiclo(cid, [{ id: 'a', disciplina_id: ds[0].id, minutos: 2, observacao: '' }])).rejects.toThrow('5 a 600');
  });

  it('lê o tempo em horas e minutos', () => {
    expect(lerDuracao('01:24')).toBe(84);
    expect(lerDuracao('1:24')).toBe(84);
    expect(lerDuracao('1h24')).toBe(84);
    expect(lerDuracao('1h')).toBe(60);
    expect(lerDuracao('0:45')).toBe(45);
    expect(lerDuracao('90')).toBe(90);
    expect(lerDuracao(' -0:15 ')).toBe(-15);
    expect(lerDuracao('1:75')).toBeNull();
    expect(lerDuracao('abc')).toBeNull();
    expect(lerDuracao('')).toBeNull();
  });
  it('conta a sessão do cronômetro iniciada antes do bloco começar, só a parte depois do início do bloco', async () => {
    const { iniciarSessao, finalizarSessao } = await import('./sessoes');
    const s = await iniciarSessao({ concurso_id: cid, disciplina_id: ds[6].id, topico_id: null });
    vi.setSystemTime(new Date(2026, 11, 6, 8, 30, 0));
    await salvarCiclo(cid, blocosSugeridos(ds)); // bloco começa 8h30, com o cronômetro já rodando
    vi.setSystemTime(new Date(2026, 11, 6, 9, 30, 0));
    await finalizarSessao(s.id);
    expect((await progresso()).segundos).toBe(3600);
  });
});
