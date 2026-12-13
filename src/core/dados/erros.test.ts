import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, limparBanco, TABELAS_DADOS } from './db';
import { criarConcurso, garantirBancasPadrao, modeloInss2022 } from './concursos';
import { adicionarDisciplina, adicionarTopico } from './edital';
import {
  anotarErro, editarErro, ehPrioridade, errarDeNovo, errosDoConcurso, errosParaRevisar, errosPorAssunto, proximaRevisaoErro, revisarErro,
  type EntradaErro,
} from './erros';

let base: EntradaErro;
let outroTopico = '';
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 13, 10, 0, 0));
  await limparBanco();
  await garantirBancasPadrao();
  const c = await criarConcurso(modeloInss2022());
  const d = await adicionarDisciplina(c.id, 'Conhecimentos Específicos', null);
  const t = await adicionarTopico(d.id, null, 'Carência');
  outroTopico = (await adicionarTopico(d.id, null, 'Pensão por morte')).id;
  base = { concurso_id: c.id, disciplina_id: d.id, topico_id: t.id, data: '2026-12-13', afirmacao: ' Pensão por morte exige 12 contribuições ', gabarito: 'errado', motivo: 'confundiu', regra: ' Pensão por morte não tem carência ' };
});
afterEach(() => vi.useRealTimers());

describe('caderno de erros', () => {
  it('sincroniza: a tabela está entre as tabelas de dados', () => {
    expect(TABELAS_DADOS).toContain('erros');
  });

  it('anota o erro e agenda a releitura para o dia seguinte', async () => {
    const e = await anotarErro(base);
    expect(e).toMatchObject({ afirmacao: 'Pensão por morte exige 12 contribuições', regra: 'Pensão por morte não tem carência', vezes: 1, revisoes_feitas: 0, proxima_revisao: '2026-12-14', ultimo_erro: '2026-12-13' });
    expect(errosParaRevisar([e], '2026-12-13')).toHaveLength(0);
    expect(errosParaRevisar([e], '2026-12-14')).toHaveLength(1);
  });

  it('releituras em 1, 7 e 30 dias, depois encerra', async () => {
    const e = await anotarErro(base);
    vi.setSystemTime(new Date(2026, 11, 14, 9));
    let x = await revisarErro(e.id);
    expect(x).toMatchObject({ revisoes_feitas: 1, proxima_revisao: '2026-12-20' });
    vi.setSystemTime(new Date(2026, 11, 20, 9));
    x = await revisarErro(e.id);
    expect(x).toMatchObject({ revisoes_feitas: 2, proxima_revisao: '2027-01-12' });
    vi.setSystemTime(new Date(2027, 0, 12, 9));
    x = await revisarErro(e.id);
    expect(x).toMatchObject({ revisoes_feitas: 3, proxima_revisao: null });
  });

  it('releitura atrasada não agenda a próxima no passado', () => {
    expect(proximaRevisaoErro('2026-12-01', 1, '2026-12-20')).toBe('2026-12-21');
    expect(proximaRevisaoErro('2026-12-01', 0, '2026-12-20')).toBe('2026-12-02');
  });

  it('errar de novo soma e recomeça; na 3ª vez vira prioridade', async () => {
    const e = await anotarErro(base);
    await revisarErro(e.id);
    vi.setSystemTime(new Date(2026, 11, 18, 9));
    let x = await errarDeNovo(e.id);
    expect(x).toMatchObject({ vezes: 2, ultimo_erro: '2026-12-18', revisoes_feitas: 0, proxima_revisao: '2026-12-19' });
    expect(ehPrioridade(x)).toBe(false);
    x = await errarDeNovo(e.id);
    expect(ehPrioridade(x)).toBe(true);
  });

  it('ranking de tópicos conta as repetições', async () => {
    const a = await anotarErro(base);
    await errarDeNovo(a.id);
    await anotarErro({ ...base, topico_id: outroTopico });
    await anotarErro({ ...base, topico_id: null });
    const r = errosPorAssunto(await errosDoConcurso(base.concurso_id));
    expect(r[0]).toMatchObject({ topico_id: base.topico_id, erros: 2, anotacoes: 1 });
    expect(r).toHaveLength(3);
  });

  it('valida e edita', async () => {
    await expect(anotarErro({ ...base, regra: '  ' })).rejects.toThrow('regra certa');
    await expect(anotarErro({ ...base, afirmacao: '' })).rejects.toThrow('afirmação');
    await expect(anotarErro({ ...base, disciplina_id: '' })).rejects.toThrow('disciplina');
    await expect(anotarErro({ ...base, data: '2027-01-01' })).rejects.toThrow('futuro');
    const e = await anotarErro(base);
    await editarErro(e.id, { ...base, regra: 'Pensão por morte: sem carência' });
    expect((await db.erros.get(e.id))!.regra).toBe('Pensão por morte: sem carência');
  });
});
