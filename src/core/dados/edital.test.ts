import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, limparBanco } from './db';
import { criarConcurso, garantirBancasPadrao, modeloInss2022 } from './concursos';
import {
  adicionarTopico, alterarStatus, disciplinasDoConcurso, excluirTopico, salvarConteudoProgramatico, topicosDoConcurso,
} from './edital';
import { interpretarEdital } from '../edital/parser';

const TEXTO = readFileSync(resolve(__dirname, '../edital/__fixtures__/inss-2022-edital-completo.txt'), 'utf8');

beforeEach(async () => {
  await limparBanco();
  await garantirBancasPadrao();
});

async function importarInss() {
  const c = await criarConcurso(modeloInss2022());
  const provas = await db.provas_config.where('concurso_id').equals(c.id).sortBy('ordem');
  const r = interpretarEdital(TEXTO);
  const disciplinas = r.secoes.flatMap((s, i) => s.disciplinas.map((d) => ({ nome: d.nome, prova_config_id: provas[i].id, topicos: d.topicos })));
  const res = await salvarConteudoProgramatico(c.id, disciplinas, 'adicionar', {
    nome_arquivo: 'edital.pdf', bytes: new Uint8Array([37, 80, 68, 70]), texto_extraido: TEXTO,
  });
  return { c, provas, res };
}

describe('gravação do conteúdo programático', () => {
  it('grava 7 disciplinas e 101 tópicos com hierarquia e prova', async () => {
    const { c, provas, res } = await importarInss();
    expect(res).toEqual({ disciplinas: 7, topicos: 101 });
    const discs = await disciplinasDoConcurso(c.id);
    expect(discs.map((d) => d.prova_config_id)).toEqual([...Array(6).fill(provas[0].id), provas[1].id]);
    const topicos = await topicosDoConcurso(c.id);
    const t531 = topicos.find((t) => t.codigo === '5.3.1')!;
    const t53 = topicos.find((t) => t.id === t531.parent_id)!;
    expect(t53.codigo).toBe('5.3');
    expect(t531.nivel).toBe(3);
    const arq = await db.editais_arquivo.where('concurso_id').equals(c.id).first();
    expect(arq?.hash).toHaveLength(64);
  });

  it('substituir exclui logicamente o conteúdo anterior', async () => {
    const { c } = await importarInss();
    await salvarConteudoProgramatico(c.id, [{ nome: 'Nova', prova_config_id: null, topicos: [{ codigo: '1', titulo: 'A', filhos: [] }] }], 'substituir');
    expect((await disciplinasDoConcurso(c.id)).map((d) => d.nome)).toEqual(['Nova']);
    expect(await topicosDoConcurso(c.id)).toHaveLength(1);
    expect(await db.topicos.count()).toBe(102); // anteriores continuam guardados
  });

  it('concursos diferentes não compartilham tópicos', async () => {
    const { c } = await importarInss();
    const outro = await criarConcurso({ ...modeloInss2022(), nome: 'Outro' });
    expect(await topicosDoConcurso(outro.id)).toHaveLength(0);
    expect(await topicosDoConcurso(c.id)).toHaveLength(101);
  });

  it('adiciona tópicos manuais com numeração seguinte e exclui com subtópicos', async () => {
    const { c } = await importarInss();
    const disc = (await disciplinasDoConcurso(c.id))[6];
    const topicos = await topicosDoConcurso(c.id);
    const t5 = topicos.find((t) => t.codigo === '5' && t.disciplina_id === disc.id)!;
    const novo = await adicionarTopico(disc.id, t5.id, 'Contribuição do MEI');
    expect(novo.codigo).toBe('5.5');
    expect(novo.nivel).toBe(2);
    const raiz = await adicionarTopico(disc.id, null, 'Tema novo');
    expect(raiz.codigo).toBe('24');
    await excluirTopico(t5.id);
    const depois = await topicosDoConcurso(c.id);
    expect(depois.some((t) => t.codigo.startsWith('5.') && t.disciplina_id === disc.id)).toBe(false);
    expect(depois).toHaveLength(101 + 2 - 1 - 4 - 5 - 4 - 1); // 5, 5.1–5.4, 5.3.x, 5.4.x, 5.5
  });

  it('altera a situação do tópico', async () => {
    const { c } = await importarInss();
    const t = (await topicosDoConcurso(c.id))[0];
    await alterarStatus(t.id, 'dominado');
    expect((await db.topicos.get(t.id))?.status).toBe('dominado');
  });
});
