import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { interpretarEdital, type NoTopico } from '../edital/parser';
import type { Disciplina, Topico } from '../dados/tipos';
import { calcularIncidenciaReferencia, faixaIncidencia, referenciaDaDisciplina } from './incidenciaReferencia';
import { REFERENCIA_CEBRASPE } from '../referencias/incidenciaCebraspe';

const base = { user_id: 'u', criado_em: '', atualizado_em: '', excluido_em: null, versao: 1, dispositivo_origem: 'x' };

/** Monta disciplinas e tópicos em memória a partir do edital real do INSS 2022. */
function montarInss() {
  const r = interpretarEdital(readFileSync(resolve(__dirname, '../edital/__fixtures__/inss-2022-edital-completo.txt'), 'utf8'));
  const disciplinas: Disciplina[] = [];
  const topicos: Topico[] = [];
  let n = 0;
  for (const s of r.secoes) for (const d of s.disciplinas) {
    const disc: Disciplina = { ...base, id: `d${disciplinas.length}`, concurso_id: 'c', prova_config_id: null, nome: d.nome, ordem: disciplinas.length, peso: 1 };
    disciplinas.push(disc);
    const add = (nos: NoTopico[], pai: string | null, nivel: number) => nos.forEach((no, i) => {
      const t: Topico = { ...base, id: `t${n++}`, concurso_id: 'c', disciplina_id: disc.id, parent_id: pai, codigo: no.codigo, titulo: no.titulo, ordem: i, nivel, status: 'nao_iniciado', prioridade_manual: null, origem: 'importado' };
      topicos.push(t);
      add(no.filhos, t.id, nivel + 1);
    });
    add(d.topicos, null, 1);
  }
  return { disciplinas, topicos };
}

describe('referência de incidência da Cebraspe', () => {
  it('cada disciplina da fonte soma cerca de 100%', () => {
    for (const r of REFERENCIA_CEBRASPE) {
      const soma = r.assuntos.reduce((s, a) => s + a.pct, 0);
      expect(Math.abs(soma - 100), r.nome).toBeLessThan(0.6);
    }
  });

  it('reconhece as disciplinas do edital do INSS pelo nome', () => {
    const { disciplinas } = montarInss();
    expect(disciplinas.map((d) => referenciaDaDisciplina(d.nome)?.id)).toEqual(['portugues', 'etica', 'constitucional', 'administrativo', 'informatica', 'raciocinio', 'previdenciario']);
  });

  it('liga os assuntos aos tópicos do edital do INSS sem contar duas vezes', () => {
    const { disciplinas, topicos } = montarInss();
    const r = calcularIncidenciaReferencia(disciplinas, topicos);
    const pct = (disc: number, codigo: string) => r.porTopico.get(topicos.find((t) => t.disciplina_id === `d${disc}` && t.codigo === codigo)!.id)!.pct;
    // Português: interpretação 37,15%; ortografia/acentuação/crase dividido em 3 tópicos
    expect(pct(0, '1')).toBeCloseTo(37.15);
    expect(pct(0, '3')).toBeCloseTo(6.06 / 3);
    expect(pct(0, '7')).toBeCloseTo(2.56 + 1.48);
    expect(pct(0, '12')).toBe(0);
    // Constitucional: dois tópicos somam 100%
    expect(pct(2, '1') + pct(2, '2')).toBeCloseTo(99.99);
    // Previdenciário: LOAS fica só no tópico 14 (os subtópicos não repetem o percentual)
    expect(pct(6, '14')).toBeCloseTo(11.93);
    expect(r.porTopico.get(topicos.find((t) => t.disciplina_id === 'd6' && t.codigo === '14.1')!.id)!.partes).toEqual([]);
    expect(r.porTopico.get(topicos.find((t) => t.disciplina_id === 'd6' && t.codigo === '14.1')!.id)!.contadoEm).toBe('14');
    expect(r.porTopico.get(topicos.find((t) => t.disciplina_id === 'd6' && t.codigo === '12.1')!.id)!.contadoEm).toBeNull();
    expect(pct(6, '5')).toBeCloseTo(5.15 + 3.09 + 0.15 + 4.27 + 3.68);
    // A soma das raízes de cada disciplina é igual à cobertura
    for (const d of disciplinas) {
      const raizes = topicos.filter((t) => t.disciplina_id === d.id && !t.parent_id);
      const info = r.porDisciplina.get(d.id)!;
      expect(raizes.reduce((s, t) => s + r.porTopico.get(t.id)!.pct, 0), d.nome).toBeCloseTo(info.cobertura);
    }
    expect(r.porDisciplina.get('d0')!.semTopico.map((a) => a.nome)).toEqual(['Reescrita de frases', 'Palavras "se", "que" e "como"', 'Colocação pronominal', 'Linguagem']);
  });

  it('classifica em faixas', () => {
    expect([faixaIncidencia(37), faixaIncidencia(5), faixaIncidencia(1), faixaIncidencia(0), faixaIncidencia(null)]).toEqual(['alta', 'media', 'baixa', 'sem_dado', 'sem_dado']);
  });

  it('resumo para conferência', () => {
    const { disciplinas, topicos } = montarInss();
    const r = calcularIncidenciaReferencia(disciplinas, topicos);
    const linhas: string[] = [];
    for (const d of disciplinas) {
      const info = r.porDisciplina.get(d.id)!;
      linhas.push(`## ${d.nome} — cobertura ${info.cobertura.toFixed(1)}% · sem tópico: ${info.semTopico.map((a) => a.nome).join('; ')}`);
      for (const t of topicos.filter((x) => x.disciplina_id === d.id)) linhas.push(`${t.codigo} ${r.porTopico.get(t.id)!.pct.toFixed(2)} ${t.titulo.slice(0, 60)}`);
    }
    if (process.env.DUMP) console.log(linhas.join('\n'));
  });
});
