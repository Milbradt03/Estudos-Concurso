import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { limparBanco } from './db';
import { criarConcurso, garantirBancasPadrao, modeloInss2022 } from './concursos';
import { adicionarDisciplina, adicionarTopico, alterarStatus } from './edital';
import { criarFonte, definirIncidencia, ErroIncidencia, excluirFonte } from './incidencia';
import { carregarDiagnostico, historicoIndice, registrarIndiceDoDia } from './diagnostico';
import { lancarQuestoes } from './questoes';
import { lancarSessaoManual } from './sessoes';
import { calcularIndice } from '../calculos/diagnostico';
import { resumir } from '../calculos/desempenho';

let c: { id: string };
let d1: string;
let t: Record<string, { id: string }>;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 5, 14, 0, 0));
  await limparBanco();
  await garantirBancasPadrao();
  c = await criarConcurso(modeloInss2022());
  d1 = (await adicionarDisciplina(c.id, 'Direito Administrativo', null)).id;
  const atos = await adicionarTopico(d1, null, 'Atos administrativos');
  t = {
    atos,
    elementos: await adicionarTopico(d1, atos.id, 'Elementos'),
    vicios: await adicionarTopico(d1, atos.id, 'Vícios'),
    licit: await adicionarTopico(d1, null, 'Licitações'),
    poderes: await adicionarTopico(d1, null, 'Poderes'),
  };
});
afterEach(() => vi.useRealTimers());

const fonte = (total: number, ano = 2022) => criarFonte({ banca: 'CEBRASPE', orgao: 'INSS', cargo: 'Técnico', ano, url: 'https://exemplo.org/prova.pdf', total_itens: total });

describe('incidência', () => {
  it('sem provas classificadas não há percentual nem peso', async () => {
    const dg = await carregarDiagnostico(c.id);
    expect(dg.incidencia.totalClassificado).toBe(0);
    expect(dg.incidencia.suficiente).toBe(false);
    expect(dg.recomendacoes[0].incidencia).toMatch(/sem provas classificadas/);
  });

  it('amostra pequena mostra contagem com "dados insuficientes"; somente com 30+ itens mostra %', async () => {
    const f = await fonte(120);
    await definirIncidencia(f.id, t.elementos.id, 4);
    await definirIncidencia(f.id, t.vicios.id, 2);
    await definirIncidencia(f.id, t.licit.id, 6);
    let dg = await carregarDiagnostico(c.id);
    expect(dg.incidencia.porTopico.get(t.atos.id)).toEqual({ itens: 6, provas: 1, pct: null }); // soma dos subtópicos
    expect(dg.recomendacoes.find((r) => r.topico.id === t.licit.id)?.incidencia).toBe('Incidência: 6 de 12 itens em 1 prova (dados insuficientes)');
    const f2 = await fonte(120, 2016);
    await definirIncidencia(f2.id, t.licit.id, 18);
    dg = await carregarDiagnostico(c.id);
    expect(dg.incidencia.suficiente).toBe(true);
    expect(dg.incidencia.porTopico.get(t.licit.id)).toEqual({ itens: 24, provas: 2, pct: 80 });
    // excluir a prova tira os itens dela
    await excluirFonte(f2.id);
    dg = await carregarDiagnostico(c.id);
    expect(dg.incidencia.totalClassificado).toBe(12);
  });

  it('não deixa classificar mais itens do que a prova tem', async () => {
    const f = await fonte(10);
    await definirIncidencia(f.id, t.licit.id, 8);
    await expect(definirIncidencia(f.id, t.poderes.id, 3)).rejects.toThrow(/sobram 2/);
    await expect(fonte(0)).rejects.toThrow(ErroIncidencia);
  });
});

describe('o que estudar agora', () => {
  it('ordena: revisão vencida, ponto fraco, em andamento, pouca prática, não iniciado', async () => {
    // elementos: estudado em 20/11 → revisão 1 (27/11) vencida
    await lancarSessaoManual({ concurso_id: c.id, disciplina_id: d1, topico_id: t.elementos.id, data: '2026-11-20', hora_inicio: '09:00', hora_fim: '10:00', minutos_efetivos: null, observacao: '' });
    await alterarStatus(t.elementos.id, 'estudado');
    // vícios: estudado hoje, 20 questões com 40%
    await alterarStatus(t.vicios.id, 'estudado');
    await lancarQuestoes({ concurso_id: c.id, disciplina_id: d1, topico_id: t.vicios.id, banca: '', origem: '', data: '2026-12-05', acertos: 8, erros: 12, brancos: 0, observacao: '' });
    // licitações: estudado hoje, sem questões
    await alterarStatus(t.licit.id, 'estudado');
    const dg = await carregarDiagnostico(c.id);
    expect(dg.recomendacoes.map((r) => [r.topico.titulo, r.tipo])).toEqual([
      ['Elementos', 'revisar'], ['Vícios', 'reforcar'], ['Licitações', 'praticar'], ['Poderes', 'iniciar'],
    ]);
    expect(dg.recomendacoes[0].motivo).toBe('Revisão 1 atrasada há 8 dias');
    expect(dg.recomendacoes[1].motivo).toBe('Acertos de 40% em 20 questões');
    expect(dg.pontosFracos.map((p) => p.topico.titulo)).toEqual(['Vícios']);
  });
});

describe('índice de preparação', () => {
  it('com menos de 2 componentes com dados mostra dados insuficientes', async () => {
    const dg = await carregarDiagnostico(c.id);
    expect(dg.indice.componentes.cobertura).toBe(0);
    expect(dg.indice.valor).toBeNull();
    expect(dg.indice.motivo).toMatch(/insuficientes/);
  });

  it('reescala os pesos só entre os componentes com dados', () => {
    const r = calcularIndice({
      cobertura: 50,
      questoes: resumir([{ total: 40, acertos: 30, erros: 10, brancos: 0 }], { acerto: 1, erro: -1, branco: 0 }), // líquido 50%
      revisoes: [], aproveitamentoSimulados: [], sessoes: [], hoje: '2026-12-05',
    });
    expect(r.componentes.desempenho).toBe(50);
    expect(r.pesosUsados).toEqual({ cobertura: 50, desempenho: 50 });
    expect(r.valor).toBe(50);
  });

  it('desempenho com menos de 30 questões fica fora; snapshot um por dia', async () => {
    await alterarStatus(t.licit.id, 'estudado');
    await lancarQuestoes({ concurso_id: c.id, disciplina_id: d1, topico_id: null, banca: '', origem: '', data: '2026-12-05', acertos: 10, erros: 0, brancos: 0, observacao: '' });
    await lancarSessaoManual({ concurso_id: c.id, disciplina_id: d1, topico_id: t.poderes.id, data: '2026-12-04', hora_inicio: '09:00', hora_fim: '10:00', minutos_efetivos: null, observacao: '' });
    const dg = await carregarDiagnostico(c.id);
    expect(dg.indice.componentes.desempenho).toBeNull();
    expect(dg.indice.componentes.constancia).toBeCloseTo(100 / 14);
    expect(dg.indice.valor).not.toBeNull();
    await registrarIndiceDoDia(c.id, dg.indice, dg.pesos);
    await registrarIndiceDoDia(c.id, dg.indice, dg.pesos);
    expect(await historicoIndice(c.id)).toHaveLength(1);
  });
});
