import { db } from '../dados/db';
import { ativos } from '../dados/repositorio';
import { carregarDiagnostico } from '../dados/diagnostico';
import { simuladosDoConcurso, itensDoSimulado, calcularResultado } from '../dados/simulados';
import { anotacoesDoConcurso, TIPOS_DIARIO } from '../dados/diario';
import { formatarData, hojeIso } from '../calculos/datas';
import { diaDaSessao } from '../calculos/horas';
import { ROTULO_STATUS } from '../calculos/progresso';
import { DESCRICAO_COMPONENTE, ROTULO_RECOMENDACAO, type ComponenteIndice } from '../calculos/diagnostico';
import type { Tabela } from './xlsx';

const um = (n: number) => Math.round(n * 10) / 10;
const hora = (iso: string | null) => (iso ? new Date(iso).toTimeString().slice(0, 5) : '');

export const RELATORIOS = ['Resumo', 'Edital verticalizado', 'Estudar agora', 'Horas', 'Questões', 'Revisões', 'Simulados', 'Diário'] as const;
export type Relatorio = (typeof RELATORIOS)[number];

/** Monta as tabelas exportáveis do concurso (os mesmos números mostrados nas telas). */
export async function tabelasDoConcurso(concursoId: string, escolha: readonly Relatorio[] = RELATORIOS): Promise<{ nomeConcurso: string; tabelas: Tabela[] }> {
  const concurso = await db.concursos.get(concursoId);
  if (!concurso) throw new Error('Concurso não encontrado.');
  const dg = await carregarDiagnostico(concursoId);
  const nomeDisc = new Map(dg.disciplinas.map((d) => [d.id, d.nome]));
  const topico = new Map(dg.topicos.map((t) => [t.id, t]));
  const nomeTopico = (id: string | null) => (id && topico.get(id) ? `${topico.get(id)!.codigo} ${topico.get(id)!.titulo}` : '');
  const revisoes = ativos(await db.revisoes.where('concurso_id').equals(concursoId).toArray()).filter((r) => topico.has(r.topico_id));
  const tabelas: Tabela[] = [];
  const quer = (r: Relatorio) => escolha.includes(r);

  if (quer('Resumo')) {
    const q = dg.resumoQuestoes;
    tabelas.push({
      titulo: 'Resumo', colunas: ['Indicador', 'Valor', 'Observação'],
      linhas: [
        ['Concurso', concurso.nome, `${concurso.instituicao} · ${concurso.cargo}`],
        ['Gerado em', formatarData(hojeIso()), ''],
        ['Edital estudado (%)', dg.edital ? um(dg.edital.conclusao) : null, dg.edital ? `${dg.edital.folhasConcluidas} de ${dg.edital.folhas} assuntos` : 'edital não cadastrado'],
        ['Horas estudadas', um(dg.sessoes.reduce((a, s) => a + s.duracao_efetiva_seg, 0) / 3600), 'tempo efetivo, sem pausas'],
        ['Questões resolvidas', q.total, ''],
        ['Acertos (%)', q.pctAcertos === null ? null : um(q.pctAcertos), q.amostraSuficiente ? '' : 'poucos dados'],
        ['Aproveitamento líquido (%)', q.aproveitamento === null ? null : um(q.aproveitamento), 'regra da banca'],
        ['Índice de Preparação', dg.indice.valor === null ? 'dados insuficientes' : um(dg.indice.valor), 'indicador interno, não é previsão de aprovação'],
        ...(Object.keys(dg.indice.componentes) as ComponenteIndice[]).map((k): (string | number | null)[] => [
          `  ${DESCRICAO_COMPONENTE[k].nome}`, dg.indice.componentes[k] === null ? 'sem dados' : um(dg.indice.componentes[k]!), dg.indice.pesosUsados[k] != null ? `peso usado ${um(dg.indice.pesosUsados[k]!)}%` : 'fora do cálculo']),
        ['Incidência: itens classificados', dg.incidencia.totalClassificado, `${dg.incidencia.fontes} provas${dg.incidencia.suficiente ? '' : ' · dados insuficientes para percentuais'}`],
      ],
    });
  }

  if (quer('Edital verticalizado')) {
    const pendente = (id: string) => revisoes.filter((r) => r.topico_id === id && r.status === 'pendente').sort((a, b) => a.data_prevista.localeCompare(b.data_prevista))[0];
    const ordenados = dg.disciplinas.flatMap((d) => {
      const filhos = (pai: string | null) => dg.topicos.filter((t) => t.disciplina_id === d.id && t.parent_id === pai).sort((a, b) => a.ordem - b.ordem);
      const saida: typeof dg.topicos = [];
      const visitar = (pai: string | null) => { for (const t of filhos(pai)) { saida.push(t); visitar(t.id); } };
      visitar(null);
      return saida;
    });
    tabelas.push({
      titulo: 'Edital verticalizado',
      colunas: ['Disciplina', 'Código', 'Assunto', 'Status', 'Conclusão (%)', 'Horas', 'Questões', 'Acertos (%)', 'Próxima revisão', 'Itens em provas anteriores'],
      linhas: ordenados.map((t) => {
        const m = dg.metricas.get(t.id)!;
        const inc = dg.incidencia.porTopico.get(t.id);
        const prox = pendente(t.id);
        return [nomeDisc.get(t.disciplina_id) ?? '', t.codigo, `${'   '.repeat(t.nivel - 1)}${t.titulo}`, ROTULO_STATUS[t.status], um(m.conclusao), um(m.segundos / 3600),
          m.questoes, m.percentualAcertos === null ? null : um(m.percentualAcertos), prox ? formatarData(prox.data_prevista) : '', inc?.itens ?? (dg.incidencia.totalClassificado ? 0 : null)];
      }),
    });
  }

  if (quer('Estudar agora')) {
    tabelas.push({
      titulo: 'O que estudar agora', colunas: ['Prioridade', 'Ação', 'Disciplina', 'Assunto', 'Motivo', 'Incidência'],
      linhas: dg.recomendacoes.map((r, i) => [i + 1, ROTULO_RECOMENDACAO[r.tipo], nomeDisc.get(r.topico.disciplina_id) ?? '', `${r.topico.codigo} ${r.topico.titulo}`, r.motivo, r.incidencia.replace(/^Incidência: /, '')]),
    });
  }

  if (quer('Horas')) {
    tabelas.push({
      titulo: 'Horas', colunas: ['Data', 'Início', 'Fim', 'Disciplina', 'Assunto', 'Minutos efetivos', 'Origem', 'Observação'],
      linhas: [...dg.sessoes].sort((a, b) => b.inicio.localeCompare(a.inicio)).map((s) => [formatarData(diaDaSessao(s)), hora(s.inicio), hora(s.fim), nomeDisc.get(s.disciplina_id) ?? '', nomeTopico(s.topico_id), um(s.duracao_efetiva_seg / 60), s.origem === 'manual' ? 'manual' : 'cronômetro', s.observacao]),
    });
  }

  if (quer('Questões')) {
    tabelas.push({
      titulo: 'Questões', colunas: ['Data', 'Disciplina', 'Assunto', 'Banca', 'Origem', 'Total', 'Acertos', 'Erros', 'Em branco', 'Acertos (%)', 'Observação'],
      linhas: [...dg.questoes].sort((a, b) => b.data.localeCompare(a.data)).map((q) => [formatarData(q.data), nomeDisc.get(q.disciplina_id) ?? '', nomeTopico(q.topico_id), q.banca, q.origem, q.total, q.acertos, q.erros, q.brancos, um((q.acertos / q.total) * 100), q.observacao]),
    });
  }

  if (quer('Revisões')) {
    const rot = { pendente: 'pendente', concluida: 'concluída', cancelada: 'cancelada' } as const;
    tabelas.push({
      titulo: 'Revisões', colunas: ['Prevista', 'Realizada', 'Disciplina', 'Assunto', 'Revisão nº', 'Situação', 'Acertos (%)', 'Observação'],
      linhas: [...revisoes].filter((r) => r.status !== 'cancelada').sort((a, b) => a.data_prevista.localeCompare(b.data_prevista)).map((r) => {
        const t = topico.get(r.topico_id)!;
        return [formatarData(r.data_prevista), r.data_realizada ? formatarData(r.data_realizada) : '', nomeDisc.get(t.disciplina_id) ?? '', nomeTopico(t.id), r.numero, rot[r.status], r.desempenho_pct === null ? null : um(r.desempenho_pct), r.observacao];
      }),
    });
  }

  if (quer('Simulados')) {
    const provas = ativos(await db.provas_config.where('concurso_id').equals(concursoId).toArray()).sort((a, b) => a.ordem - b.ordem);
    const regraGeral = await db.concurso_regras.where('concurso_id').equals(concursoId).first();
    const linhas: (string | number | null)[][] = [];
    for (const s of (await simuladosDoConcurso(concursoId)).sort((a, b) => (a.data_realizada ?? a.data_prevista).localeCompare(b.data_realizada ?? b.data_prevista))) {
      const r = s.status === 'realizado' ? calcularResultado(await itensDoSimulado(s.id), dg.disciplinas, provas, dg.regra, regraGeral?.nota_minima_total ?? null) : null;
      linhas.push([s.nome, s.banca, formatarData(s.data_prevista), s.data_realizada ? formatarData(s.data_realizada) : '', s.status, s.total || null, s.acertos || null, s.erros || null, s.brancos || null,
        r ? r.nota : null, r ? r.porProva.map((p) => `${p.nome.split(' ')[0]}: ${p.nota}`).join(' · ') : '', r?.minimos ? (r.minimos.aprovado ? 'atingidos' : 'abaixo') : r ? 'não se aplica' : '']);
    }
    tabelas.push({ titulo: 'Simulados', colunas: ['Simulado', 'Banca', 'Previsto', 'Realizado', 'Situação', 'Itens', 'Certos', 'Errados', 'Em branco', 'Nota líquida', 'Por prova', 'Mínimos do edital'], linhas });
  }

  if (quer('Diário')) {
    tabelas.push({
      titulo: 'Diário', colunas: ['Data', 'Tipo', 'Disciplina', 'Assunto', 'Anotação'],
      linhas: (await anotacoesDoConcurso(concursoId)).map((a) => [formatarData(a.data), TIPOS_DIARIO[a.tipo], a.disciplina_id ? nomeDisc.get(a.disciplina_id) ?? '' : '', nomeTopico(a.topico_id), a.texto]),
    });
  }
  return { nomeConcurso: concurso.nome, tabelas };
}

export function nomeArquivoRelatorio(nomeConcurso: string, ext: 'xlsx' | 'pdf'): string {
  const base = nomeConcurso.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'concurso';
  return `estudos-${base}-${hojeIso()}.${ext}`;
}
