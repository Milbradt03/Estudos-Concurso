import { db } from './db';
import { agoraIso, ativos, atualizar, criar, dispositivoId, excluir, gravarConfig, lerConfig } from './repositorio';
import type { Banca, Concurso, ConcursoRegraGeral, PlanoRevisao, ProvaConfig, RegraPontuacao } from './tipos';

export const INTERVALOS_REVISAO_PADRAO = [7, 14, 24, 34, 44, 54];
export const CHAVE_CONCURSO_ATIVO = 'concurso_ativo_id';

interface BancaPadrao {
  id: string;
  nome: string;
  formato: Banca['formato'];
  regra: RegraPontuacao;
}

/**
 * Bancas pré-cadastradas. Os ids são fixos para que dois aparelhos não criem
 * cópias da mesma banca. A regra pode ser editada caso um edital específico
 * determine outra pontuação.
 */
export const BANCAS_PADRAO: BancaPadrao[] = [
  { id: 'banca-cebraspe', nome: 'CEBRASPE', formato: 'certo_errado', regra: { acerto: 1, erro: -1, branco: 0 } },
  { id: 'banca-fgv', nome: 'FGV', formato: 'multipla_escolha', regra: { acerto: 1, erro: 0, branco: 0 } },
  { id: 'banca-fcc', nome: 'FCC', formato: 'multipla_escolha', regra: { acerto: 1, erro: 0, branco: 0 } },
  { id: 'banca-cesgranrio', nome: 'Cesgranrio', formato: 'multipla_escolha', regra: { acerto: 1, erro: 0, branco: 0 } },
  { id: 'banca-vunesp', nome: 'Vunesp', formato: 'multipla_escolha', regra: { acerto: 1, erro: 0, branco: 0 } },
];

export async function garantirBancasPadrao(): Promise<void> {
  const agora = agoraIso();
  await db.transaction('rw', db.bancas, async () => {
    for (const b of BANCAS_PADRAO) {
      const existe = await db.bancas.get(b.id);
      if (existe) continue;
      await db.bancas.add({
        id: b.id,
        nome: b.nome,
        formato: b.formato,
        regra_pontuacao: b.regra,
        user_id: null,
        criado_em: agora,
        atualizado_em: agora,
        excluido_em: null,
        versao: 1,
        dispositivo_origem: dispositivoId(),
      });
    }
  });
}

export interface ProvaEntrada {
  id?: string;
  nome: string;
  num_itens: number;
  nota_minima: number | null;
}

export interface ConcursoEntrada {
  nome: string;
  instituicao: string;
  cargo: string;
  banca_id: string;
  data_prova: string | null;
  cor: string;
  observacoes: string;
  provas: ProvaEntrada[];
  nota_minima_total: number | null;
}

export class ErroConcurso extends Error {}

function validar(e: ConcursoEntrada) {
  if (!e.nome.trim()) throw new ErroConcurso('Informe o nome do concurso.');
  if (!e.banca_id) throw new ErroConcurso('Selecione a banca.');
  if (e.data_prova && !/^\d{4}-\d{2}-\d{2}$/.test(e.data_prova)) {
    throw new ErroConcurso('Data da prova inválida.');
  }
  for (const p of e.provas) {
    if (!p.nome.trim()) throw new ErroConcurso('Toda prova precisa de um nome.');
    if (!Number.isInteger(p.num_itens) || p.num_itens <= 0) {
      throw new ErroConcurso(`Número de itens inválido na prova "${p.nome}".`);
    }
  }
}

/** Modelo do INSS 2022 (Técnico do Seguro Social), conforme o edital nº 1/2022. */
export function modeloInss2022(): ConcursoEntrada {
  return {
    nome: 'INSS',
    instituicao: 'Instituto Nacional do Seguro Social',
    cargo: 'Técnico do Seguro Social',
    banca_id: 'banca-cebraspe',
    data_prova: null,
    cor: '#3b82f6',
    observacoes: 'Baseado no edital nº 1 – INSS, de 2022 (CEBRASPE). Atualize quando sair o novo edital.',
    provas: [
      { nome: 'P1 – Conhecimentos básicos', num_itens: 50, nota_minima: 10 },
      { nome: 'P2 – Conhecimentos específicos', num_itens: 70, nota_minima: 21 },
    ],
    nota_minima_total: 36,
  };
}

export async function criarConcurso(e: ConcursoEntrada): Promise<Concurso> {
  validar(e);
  const concurso = await criar<Concurso>('concursos', {
    nome: e.nome.trim(),
    instituicao: e.instituicao.trim(),
    cargo: e.cargo.trim(),
    banca_id: e.banca_id,
    data_prova: e.data_prova || null,
    status: 'ativo',
    cor: e.cor,
    observacoes: e.observacoes,
  });
  await salvarProvas(concurso.id, e.provas);
  await criar<ConcursoRegraGeral>('concurso_regras', {
    concurso_id: concurso.id,
    nota_minima_total: e.nota_minima_total,
  });
  await criar<PlanoRevisao>('planos_revisao', {
    concurso_id: concurso.id,
    intervalos_dias: [...INTERVALOS_REVISAO_PADRAO],
  });
  // O primeiro concurso cadastrado vira o concurso ativo.
  const ativo = await lerConfig<string | null>(CHAVE_CONCURSO_ATIVO, null);
  if (!ativo) await gravarConfig(CHAVE_CONCURSO_ATIVO, concurso.id);
  return concurso;
}

export async function atualizarConcurso(id: string, e: ConcursoEntrada): Promise<void> {
  validar(e);
  await atualizar<Concurso>('concursos', id, {
    nome: e.nome.trim(),
    instituicao: e.instituicao.trim(),
    cargo: e.cargo.trim(),
    banca_id: e.banca_id,
    data_prova: e.data_prova || null,
    cor: e.cor,
    observacoes: e.observacoes,
  });
  await salvarProvas(id, e.provas);
  const regra = await db.concurso_regras.where('concurso_id').equals(id).first();
  if (regra) {
    await atualizar<ConcursoRegraGeral>('concurso_regras', regra.id, { nota_minima_total: e.nota_minima_total });
  } else {
    await criar<ConcursoRegraGeral>('concurso_regras', { concurso_id: id, nota_minima_total: e.nota_minima_total });
  }
}

/** Sincroniza a lista de provas: atualiza as existentes, cria novas e exclui as removidas. */
async function salvarProvas(concursoId: string, provas: ProvaEntrada[]) {
  const atuais = ativos(await db.provas_config.where('concurso_id').equals(concursoId).toArray());
  const manter = new Set(provas.filter((p) => p.id).map((p) => p.id));
  for (const a of atuais) {
    if (!manter.has(a.id)) await excluir('provas_config', a.id);
  }
  for (const [ordem, p] of provas.entries()) {
    const dados = { nome: p.nome.trim(), num_itens: p.num_itens, nota_minima: p.nota_minima, ordem };
    if (p.id) await atualizar<ProvaConfig>('provas_config', p.id, dados);
    else await criar<ProvaConfig>('provas_config', { concurso_id: concursoId, ...dados });
  }
}

export async function carregarEntrada(id: string): Promise<ConcursoEntrada & { id: string }> {
  const c = await db.concursos.get(id);
  if (!c) throw new ErroConcurso('Concurso não encontrado.');
  const provas = ativos(await db.provas_config.where('concurso_id').equals(id).toArray()).sort(
    (a, b) => a.ordem - b.ordem,
  );
  const regra = await db.concurso_regras.where('concurso_id').equals(id).first();
  return {
    id: c.id,
    nome: c.nome,
    instituicao: c.instituicao,
    cargo: c.cargo,
    banca_id: c.banca_id,
    data_prova: c.data_prova,
    cor: c.cor,
    observacoes: c.observacoes,
    provas: provas.map((p) => ({ id: p.id, nome: p.nome, num_itens: p.num_itens, nota_minima: p.nota_minima })),
    nota_minima_total: regra?.nota_minima_total ?? null,
  };
}

export async function definirStatus(id: string, status: Concurso['status']): Promise<void> {
  await atualizar<Concurso>('concursos', id, { status });
  if (status === 'arquivado') await reavaliarAtivo(id);
}

/** Exclusão lógica do concurso. Os registros vinculados continuam no banco e no backup. */
export async function excluirConcurso(id: string): Promise<void> {
  await excluir('concursos', id);
  await reavaliarAtivo(id);
}

async function reavaliarAtivo(idRemovido: string) {
  const ativo = await lerConfig<string | null>(CHAVE_CONCURSO_ATIVO, null);
  if (ativo !== idRemovido) return;
  const outro = ativos(await db.concursos.toArray()).find((c) => c.status === 'ativo' && c.id !== idRemovido);
  await gravarConfig(CHAVE_CONCURSO_ATIVO, outro?.id ?? null);
}

export async function selecionarConcurso(id: string): Promise<void> {
  await gravarConfig(CHAVE_CONCURSO_ATIVO, id);
}
