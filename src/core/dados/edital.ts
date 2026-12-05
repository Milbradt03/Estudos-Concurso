import { db } from './db';
import { agoraIso, ativos, atualizar, criar, excluir } from './repositorio';
import type { Disciplina, EditalArquivo, StatusTopico, Topico } from './tipos';
import type { NoTopico } from '../edital/parser';
import { garantirRevisoes } from './revisoes';

export class ErroEdital extends Error {}

export interface DisciplinaParaSalvar {
  nome: string;
  prova_config_id: string | null;
  topicos: NoTopico[];
}

export interface ArquivoParaSalvar {
  nome_arquivo: string;
  bytes: Uint8Array;
  texto_extraido: string;
}

export async function hashSha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes.slice().buffer);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function disciplinasDoConcurso(concursoId: string): Promise<Disciplina[]> {
  return ativos(await db.disciplinas.where('concurso_id').equals(concursoId).toArray()).sort((a, b) => a.ordem - b.ordem);
}

export async function topicosDoConcurso(concursoId: string): Promise<Topico[]> {
  return ativos(await db.topicos.where('concurso_id').equals(concursoId).toArray());
}

/**
 * Grava o conteúdo conferido pelo usuário. Em modo "substituir", o conteúdo anterior
 * é excluído logicamente (continua no backup e pode ser restaurado).
 */
export async function salvarConteudoProgramatico(
  concursoId: string,
  disciplinas: DisciplinaParaSalvar[],
  modo: 'adicionar' | 'substituir',
  arquivo?: ArquivoParaSalvar,
): Promise<{ disciplinas: number; topicos: number }> {
  if (!(await db.concursos.get(concursoId))) throw new ErroEdital('Concurso não encontrado.');
  const validas = disciplinas.filter((d) => d.nome.trim());
  if (!validas.length) throw new ErroEdital('Não há disciplinas para salvar.');

  // Calculado fora da transação: operações assíncronas externas encerrariam a transação do IndexedDB.
  const hash = arquivo ? await hashSha256(arquivo.bytes) : '';
  let totalTopicos = 0;
  await db.transaction('rw', [db.disciplinas, db.topicos, db.editais_arquivo, db.auditoria, db.concursos], async () => {
    const existentes = await disciplinasDoConcurso(concursoId);
    if (modo === 'substituir') {
      for (const t of await topicosDoConcurso(concursoId)) await excluir('topicos', t.id);
      for (const d of existentes) await excluir('disciplinas', d.id);
    }
    let ordem = modo === 'substituir' ? 0 : existentes.length;
    for (const d of validas) {
      const disc = await criar<Disciplina>('disciplinas', {
        concurso_id: concursoId,
        prova_config_id: d.prova_config_id,
        nome: d.nome.trim(),
        ordem: ordem++,
        peso: 1,
      });
      totalTopicos += await gravarArvore(concursoId, disc.id, null, d.topicos, 1, 'importado');
    }
    if (arquivo) {
      await criar<EditalArquivo>('editais_arquivo', {
        concurso_id: concursoId,
        nome_arquivo: arquivo.nome_arquivo,
        hash,
        tamanho_bytes: arquivo.bytes.byteLength,
        texto_extraido: arquivo.texto_extraido,
        importado_em: agoraIso(),
        arquivo: arquivo.bytes,
        tipo_mime: 'application/pdf',
      });
    }
  });
  return { disciplinas: validas.length, topicos: totalTopicos };
}

async function gravarArvore(
  concursoId: string,
  disciplinaId: string,
  parentId: string | null,
  nos: NoTopico[],
  nivel: number,
  origem: Topico['origem'],
): Promise<number> {
  let total = 0;
  for (const [ordem, n] of nos.entries()) {
    if (!n.titulo.trim()) continue;
    const t = await criar<Topico>('topicos', {
      concurso_id: concursoId,
      disciplina_id: disciplinaId,
      parent_id: parentId,
      codigo: n.codigo,
      titulo: n.titulo.trim(),
      ordem,
      nivel,
      status: 'nao_iniciado',
      prioridade_manual: null,
      origem,
    });
    total += 1 + (await gravarArvore(concursoId, disciplinaId, t.id, n.filhos, nivel + 1, origem));
  }
  return total;
}

// ---- Edição manual ----

export async function adicionarDisciplina(concursoId: string, nome: string, provaId: string | null): Promise<Disciplina> {
  if (!nome.trim()) throw new ErroEdital('Informe o nome da disciplina.');
  const ordem = (await disciplinasDoConcurso(concursoId)).length;
  return criar<Disciplina>('disciplinas', { concurso_id: concursoId, prova_config_id: provaId, nome: nome.trim(), ordem, peso: 1 });
}

export async function editarDisciplina(id: string, dados: { nome?: string; prova_config_id?: string | null }) {
  if (dados.nome !== undefined && !dados.nome.trim()) throw new ErroEdital('Informe o nome da disciplina.');
  await atualizar<Disciplina>('disciplinas', id, { ...dados, ...(dados.nome ? { nome: dados.nome.trim() } : {}) });
}

export async function excluirDisciplina(id: string) {
  const topicos = ativos(await db.topicos.where('disciplina_id').equals(id).toArray());
  for (const t of topicos) await excluir('topicos', t.id);
  await excluir('disciplinas', id);
}

/** Próximo código de numeração para um novo tópico (ex.: após "5.3" e "5.4", sob "5" → "5.5"). */
export function proximoCodigo(irmaos: Topico[], pai: Topico | null): string {
  const prefixo = pai ? `${pai.codigo}.` : '';
  const ultimos = irmaos
    .map((t) => Number(t.codigo.startsWith(prefixo) ? t.codigo.slice(prefixo.length).split('.')[0] : NaN))
    .filter((n) => Number.isFinite(n));
  return `${prefixo}${ultimos.length ? Math.max(...ultimos) + 1 : 1}`;
}

export async function adicionarTopico(disciplinaId: string, parentId: string | null, titulo: string): Promise<Topico> {
  if (!titulo.trim()) throw new ErroEdital('Informe o texto do tópico.');
  const disc = await db.disciplinas.get(disciplinaId);
  if (!disc) throw new ErroEdital('Disciplina não encontrada.');
  const pai = parentId ? ((await db.topicos.get(parentId)) ?? null) : null;
  const irmaos = ativos(await db.topicos.where('disciplina_id').equals(disciplinaId).toArray()).filter((t) => t.parent_id === parentId);
  return criar<Topico>('topicos', {
    concurso_id: disc.concurso_id,
    disciplina_id: disciplinaId,
    parent_id: parentId,
    codigo: proximoCodigo(irmaos, pai),
    titulo: titulo.trim(),
    ordem: irmaos.length ? Math.max(...irmaos.map((t) => t.ordem)) + 1 : 0,
    nivel: pai ? pai.nivel + 1 : 1,
    status: 'nao_iniciado',
    prioridade_manual: null,
    origem: 'manual',
  });
}

export async function editarTopico(id: string, dados: Partial<Pick<Topico, 'titulo' | 'codigo' | 'prioridade_manual'>>) {
  if (dados.titulo !== undefined && !dados.titulo.trim()) throw new ErroEdital('O texto do tópico não pode ficar vazio.');
  await atualizar<Topico>('topicos', id, { ...dados, ...(dados.titulo ? { titulo: dados.titulo.trim() } : {}) });
}

/** Marcar como estudado (ou além) sem sessão registrada também inicia o calendário de revisões, a partir de hoje. */
export async function alterarStatus(id: string, status: StatusTopico) {
  await atualizar<Topico>('topicos', id, { status });
  if (status !== 'nao_iniciado' && status !== 'em_andamento') {
    await garantirRevisoes(id);
  } else if (status === 'nao_iniciado') {
    // Desmarcado (ex.: marcado por engano): remove o calendário se ainda não houve estudo nem revisão feita.
    const sessoes = ativos(await db.sessoes_estudo.where('topico_id').equals(id).toArray()).filter((s) => s.estado === 'concluida');
    const revisoes = ativos(await db.revisoes.where('topico_id').equals(id).toArray());
    if (!sessoes.length && !revisoes.some((r) => r.status === 'concluida')) {
      for (const r of revisoes) await excluir('revisoes', r.id);
    }
  }
}

/** Exclui o tópico e todos os seus subtópicos (exclusão lógica). */
export async function excluirTopico(id: string) {
  const t = await db.topicos.get(id);
  if (!t) return;
  const todos = ativos(await db.topicos.where('disciplina_id').equals(t.disciplina_id).toArray());
  const remover = [id];
  for (let i = 0; i < remover.length; i++) {
    for (const f of todos.filter((x) => x.parent_id === remover[i])) remover.push(f.id);
  }
  for (const r of remover) await excluir('topicos', r);
}
