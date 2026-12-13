import Dexie, { type EntityTable } from 'dexie';
import type {
  Auditoria, Banca, CicloEstudo, ConcursoRegraGeral, Concurso, ConfigItem, DiaEstudo, Diario, Disciplina,
  EditalArquivo, ErroCaderno, FonteIncidencia, IncidenciaItem, IndiceSnapshot, LancamentoQuestoes, Meta,
  PlanoRevisao, ProvaConfig, Revisao, SessaoEstudo, SessaoEvento, Simulado, SimuladoItem,
  SyncEstado, Topico,
} from './tipos';

/** Índices comuns aos registros sincronizáveis. */
const BASE = 'id, atualizado_em, excluido_em';

export class BancoEstudos extends Dexie {
  bancas!: EntityTable<Banca, 'id'>;
  concursos!: EntityTable<Concurso, 'id'>;
  provas_config!: EntityTable<ProvaConfig, 'id'>;
  concurso_regras!: EntityTable<ConcursoRegraGeral, 'id'>;
  editais_arquivo!: EntityTable<EditalArquivo, 'id'>;
  disciplinas!: EntityTable<Disciplina, 'id'>;
  topicos!: EntityTable<Topico, 'id'>;
  sessoes_estudo!: EntityTable<SessaoEstudo, 'id'>;
  sessoes_evento!: EntityTable<SessaoEvento, 'id'>;
  planos_revisao!: EntityTable<PlanoRevisao, 'id'>;
  revisoes!: EntityTable<Revisao, 'id'>;
  lancamentos_questoes!: EntityTable<LancamentoQuestoes, 'id'>;
  simulados!: EntityTable<Simulado, 'id'>;
  simulado_itens!: EntityTable<SimuladoItem, 'id'>;
  metas!: EntityTable<Meta, 'id'>;
  dias_estudo!: EntityTable<DiaEstudo, 'id'>;
  diario!: EntityTable<Diario, 'id'>;
  fontes_incidencia!: EntityTable<FonteIncidencia, 'id'>;
  incidencia_itens!: EntityTable<IncidenciaItem, 'id'>;
  indice_snapshots!: EntityTable<IndiceSnapshot, 'id'>;
  ciclos!: EntityTable<CicloEstudo, 'id'>;
  erros!: EntityTable<ErroCaderno, 'id'>;
  auditoria!: EntityTable<Auditoria, 'id'>;
  config!: EntityTable<ConfigItem, 'chave'>;
  sync_estado!: EntityTable<SyncEstado, 'tabela'>;

  constructor(nome = 'estudos-concurso') {
    super(nome);
    // Versão 1 do esquema. Mudanças futuras entram como .version(2)... com
    // migração, e o app faz backup automático antes de migrar.
    this.version(1).stores({
      bancas: `${BASE}, nome`,
      concursos: `${BASE}, status, nome`,
      provas_config: `${BASE}, concurso_id`,
      concurso_regras: `${BASE}, &concurso_id`,
      editais_arquivo: `${BASE}, concurso_id`,
      disciplinas: `${BASE}, concurso_id, [concurso_id+ordem]`,
      topicos: `${BASE}, concurso_id, disciplina_id, parent_id, status`,
      sessoes_estudo: `${BASE}, concurso_id, disciplina_id, topico_id, inicio, estado`,
      sessoes_evento: `${BASE}, sessao_id, instante`,
      planos_revisao: `${BASE}, &concurso_id`,
      revisoes: `${BASE}, concurso_id, topico_id, data_prevista, status`,
      lancamentos_questoes: `${BASE}, concurso_id, disciplina_id, topico_id, data`,
      simulados: `${BASE}, concurso_id, data_prevista, status`,
      simulado_itens: `${BASE}, simulado_id, disciplina_id`,
      metas: `${BASE}, concurso_id, tipo`,
      dias_estudo: `${BASE}, concurso_id`,
      diario: `${BASE}, concurso_id, disciplina_id, topico_id, data`,
      fontes_incidencia: `${BASE}, banca, ano`,
      incidencia_itens: `${BASE}, fonte_id, concurso_id, topico_id`,
      indice_snapshots: `${BASE}, concurso_id, data`,
      auditoria: 'id, tabela, registro_id, instante',
      config: 'chave',
      sync_estado: 'tabela',
    });
    // Versão 2: ciclo de estudos (tabela nova; nada a migrar).
    this.version(2).stores({ ciclos: `${BASE}, concurso_id` });
    // Versão 3: caderno de erros (tabela nova; nada a migrar).
    this.version(3).stores({ erros: `${BASE}, concurso_id, disciplina_id, topico_id, proxima_revisao` });
  }
}

export const db = new BancoEstudos();

/** Apaga todos os registros de todas as tabelas (usado por testes e pela restauração). */
export async function limparBanco(): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
  });
}

/** Tabelas sincronizáveis (com RegistroBase) — usadas por backup e sync. */
export const TABELAS_DADOS = [
  'bancas', 'concursos', 'provas_config', 'concurso_regras', 'editais_arquivo', 'disciplinas',
  'topicos', 'sessoes_estudo', 'sessoes_evento', 'planos_revisao', 'revisoes',
  'lancamentos_questoes', 'simulados', 'simulado_itens', 'metas', 'dias_estudo', 'diario',
  'fontes_incidencia', 'incidencia_itens', 'indice_snapshots', 'ciclos', 'erros',
] as const;

export type TabelaDados = (typeof TABELAS_DADOS)[number];

/** Todas as tabelas incluídas no backup completo. */
export const TABELAS_BACKUP = [...TABELAS_DADOS, 'auditoria', 'config'] as const;
export type TabelaBackup = (typeof TABELAS_BACKUP)[number];
