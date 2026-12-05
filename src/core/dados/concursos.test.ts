import { beforeEach, describe, expect, it } from 'vitest';
import { db, limparBanco } from './db';
import {
  CHAVE_CONCURSO_ATIVO, carregarEntrada, criarConcurso, definirStatus, excluirConcurso,
  garantirBancasPadrao, modeloInss2022, atualizarConcurso, ErroConcurso,
} from './concursos';
import { lerConfig } from './repositorio';

beforeEach(async () => {
  await limparBanco();
  await garantirBancasPadrao();
});

describe('bancas padrão', () => {
  it('não duplica ao rodar duas vezes', async () => {
    await garantirBancasPadrao();
    const cebraspe = await db.bancas.where('nome').equals('CEBRASPE').toArray();
    expect(cebraspe).toHaveLength(1);
    expect(cebraspe[0].regra_pontuacao).toEqual({ acerto: 1, erro: -1, branco: 0 });
  });
});

describe('concursos', () => {
  it('cria o INSS com provas, mínimos, plano de revisão e o torna ativo', async () => {
    const c = await criarConcurso(modeloInss2022());
    const provas = await db.provas_config.where('concurso_id').equals(c.id).sortBy('ordem');
    expect(provas.map((p) => [p.num_itens, p.nota_minima])).toEqual([[50, 10], [70, 21]]);
    const regra = await db.concurso_regras.where('concurso_id').equals(c.id).first();
    expect(regra?.nota_minima_total).toBe(36);
    const plano = await db.planos_revisao.where('concurso_id').equals(c.id).first();
    expect(plano?.intervalos_dias).toEqual([7, 14, 24, 34, 44, 54]);
    expect(await lerConfig(CHAVE_CONCURSO_ATIVO, null)).toBe(c.id);
    expect(c.versao).toBe(1);
    expect(c.dispositivo_origem).toBeTruthy();
  });

  it('valida campos obrigatórios', async () => {
    await expect(criarConcurso({ ...modeloInss2022(), nome: '  ' })).rejects.toThrow(ErroConcurso);
    await expect(
      criarConcurso({ ...modeloInss2022(), provas: [{ nome: 'P1', num_itens: 0, nota_minima: null }] }),
    ).rejects.toThrow(ErroConcurso);
  });

  it('edita provas: atualiza, adiciona e remove', async () => {
    const c = await criarConcurso(modeloInss2022());
    const e = await carregarEntrada(c.id);
    e.provas = [{ ...e.provas[0], num_itens: 60 }, { nome: 'Discursiva', num_itens: 1, nota_minima: null }];
    await atualizarConcurso(c.id, e);
    const depois = await carregarEntrada(c.id);
    expect(depois.provas.map((p) => [p.nome, p.num_itens])).toEqual([
      ['P1 – Conhecimentos básicos', 60],
      ['Discursiva', 1],
    ]);
    const atualizado = await db.concursos.get(c.id);
    expect(atualizado?.versao).toBe(2);
  });

  it('mantém concursos independentes e troca o ativo ao arquivar/excluir', async () => {
    const a = await criarConcurso(modeloInss2022());
    const b = await criarConcurso({ ...modeloInss2022(), nome: 'TRF' });
    expect(await lerConfig(CHAVE_CONCURSO_ATIVO, null)).toBe(a.id);
    await definirStatus(a.id, 'arquivado');
    expect(await lerConfig(CHAVE_CONCURSO_ATIVO, null)).toBe(b.id);
    await excluirConcurso(b.id);
    expect(await lerConfig(CHAVE_CONCURSO_ATIVO, null)).toBeNull();
    // Exclusão é lógica: o registro continua no banco.
    expect((await db.concursos.get(b.id))?.excluido_em).not.toBeNull();
  });

  it('registra auditoria das alterações', async () => {
    const c = await criarConcurso(modeloInss2022());
    await definirStatus(c.id, 'arquivado');
    const log = await db.auditoria.where('registro_id').equals(c.id).toArray();
    expect(log.map((l) => l.acao).sort()).toEqual(['atualizar', 'criar']);
  });
});
