import { unzipSync, strFromU8 } from 'fflate';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { limparBanco } from '../dados/db';
import { criarConcurso, garantirBancasPadrao, modeloInss2022 } from '../dados/concursos';
import { adicionarDisciplina, adicionarTopico } from '../dados/edital';
import { lancarQuestoes } from '../dados/questoes';
import { lancarSessaoManual } from '../dados/sessoes';
import { gerarXlsx, nomeAba } from './xlsx';
import { nomeArquivoRelatorio, tabelasDoConcurso } from './relatorios';
import { writeFileSync } from 'node:fs';

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 5, 14, 0, 0));
  await limparBanco();
  await garantirBancasPadrao();
});
afterEach(() => vi.useRealTimers());

describe('xlsx', () => {
  it('gera um pacote válido com abas, cabeçalho e tipos', () => {
    const bytes = gerarXlsx([{ titulo: 'Questões: <teste>', colunas: ['A', 'B'], linhas: [['x & y', 3.5], [null, 0]] }, { titulo: 'Vazia', colunas: ['C'], linhas: [] }]);
    const z = unzipSync(bytes);
    expect(Object.keys(z)).toContain('xl/worksheets/sheet2.xml');
    expect(strFromU8(z['xl/workbook.xml'])).toContain('name="Questões  &lt;teste&gt;"');
    const s1 = strFromU8(z['xl/worksheets/sheet1.xml']);
    expect(s1).toContain('<t xml:space="preserve">x &amp; y</t>');
    expect(s1).toContain('<c r="B2"><v>3.5</v></c>');
    expect(s1).toContain('<c r="A3"/>');
    if (process.env.SALVAR_XLSX) writeFileSync(process.env.SALVAR_XLSX, bytes);
  });
  it('nomes de aba únicos e com até 31 caracteres', () => {
    const u = new Set<string>();
    expect(nomeAba('Uma aba com um nome muito comprido demais', u)).toHaveLength(31);
    expect(nomeAba('Horas', u)).toBe('Horas');
    expect(nomeAba('horas', u)).toBe('horas 2');
  });
});

describe('relatórios', () => {
  it('exporta os mesmos números das telas', async () => {
    const c = await criarConcurso(modeloInss2022());
    const d = await adicionarDisciplina(c.id, 'Língua Portuguesa', null);
    const t = await adicionarTopico(d.id, null, 'Crase');
    await lancarSessaoManual({ concurso_id: c.id, disciplina_id: d.id, topico_id: t.id, data: '2026-12-01', hora_inicio: '09:00', hora_fim: '10:30', minutos_efetivos: null, observacao: '' });
    await lancarQuestoes({ concurso_id: c.id, disciplina_id: d.id, topico_id: t.id, banca: 'CEBRASPE', origem: 'Prova 2016', data: '2026-12-02', acertos: 7, erros: 3, brancos: 0, observacao: '' });
    const { tabelas } = await tabelasDoConcurso(c.id);
    const por = Object.fromEntries(tabelas.map((x) => [x.titulo, x]));
    expect(Object.keys(por)).toEqual(['Resumo', 'Edital verticalizado', 'O que estudar agora', 'Horas', 'Questões', 'Revisões', 'Simulados', 'Diário']);
    expect(por['Edital verticalizado'].linhas[0]).toEqual(['Língua Portuguesa', '1', 'Crase', 'Em andamento', 0, 1.5, 10, 70, '08/12/2026', null]);
    expect(por['Horas'].linhas[0].slice(0, 6)).toEqual(['01/12/2026', '09:00', '10:30', 'Língua Portuguesa', '1 Crase', 90]);
    expect(por['Revisões'].linhas).toHaveLength(6);
    expect(por['Resumo'].linhas.find((l) => l[0] === 'Índice de Preparação')?.[1]).not.toBeUndefined();
    expect(nomeArquivoRelatorio('INSS – Técnico', 'xlsx')).toBe('estudos-inss-tecnico-2026-12-05.xlsx');
  });
});
