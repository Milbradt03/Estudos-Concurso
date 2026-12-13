/**
 * Tipos das tabelas do banco local. Todo registro carrega os campos de
 * sincronização de `RegistroBase`, usados pela sincronização com a nuvem.
 */

export interface RegistroBase {
  /** UUID gerado no dispositivo: evita duplicatas ao sincronizar. */
  id: string;
  /** Fica null no aparelho: a nuvem grava o dono na própria linha ao sincronizar. */
  user_id: string | null;
  criado_em: string; // ISO 8601
  atualizado_em: string; // ISO 8601
  /** Exclusão lógica: registro some das telas, mas sincroniza e pode ser restaurado. */
  excluido_em: string | null;
  versao: number;
  dispositivo_origem: string;
}

export interface RegraPontuacao {
  acerto: number;
  erro: number; // valor negativo para bancas que descontam (CEBRASPE: -1)
  branco: number;
}

export interface Banca extends RegistroBase {
  nome: string;
  regra_pontuacao: RegraPontuacao;
  /** CEBRASPE usa itens Certo/Errado; outras bancas usam múltipla escolha. */
  formato: 'certo_errado' | 'multipla_escolha';
}

export type StatusConcurso = 'ativo' | 'arquivado';

export interface Concurso extends RegistroBase {
  nome: string;
  instituicao: string;
  cargo: string;
  banca_id: string;
  data_prova: string | null; // AAAA-MM-DD
  status: StatusConcurso;
  cor: string;
  observacoes: string;
}

export interface ProvaConfig extends RegistroBase {
  concurso_id: string;
  nome: string; // ex.: P1 - Conhecimentos básicos
  num_itens: number;
  nota_minima: number | null;
  ordem: number;
}

/** Nota mínima no conjunto das provas (ex.: INSS 2022: 36 pontos). */
export interface ConcursoRegraGeral extends RegistroBase {
  concurso_id: string;
  nota_minima_total: number | null;
}

export interface EditalArquivo extends RegistroBase {
  concurso_id: string;
  nome_arquivo: string;
  hash: string;
  tamanho_bytes: number;
  texto_extraido: string;
  importado_em: string;
  /** Bytes do PDF original (Uint8Array funciona em todos os navegadores e no desktop). */
  arquivo: Uint8Array | null;
  tipo_mime: string;
}

export type StatusTopico =
  | 'nao_iniciado'
  | 'em_andamento'
  | 'estudado'
  | 'revisao_pendente'
  | 'revisado'
  | 'dominado';

export interface Disciplina extends RegistroBase {
  concurso_id: string;
  prova_config_id: string | null;
  nome: string;
  ordem: number;
  peso: number;
}

export interface Topico extends RegistroBase {
  concurso_id: string;
  disciplina_id: string;
  parent_id: string | null;
  codigo: string; // ex.: "5.3.2"
  titulo: string;
  ordem: number;
  nivel: number;
  status: StatusTopico;
  prioridade_manual: number | null;
  origem: 'importado' | 'manual';
}

export interface SessaoEstudo extends RegistroBase {
  concurso_id: string;
  disciplina_id: string;
  topico_id: string | null;
  inicio: string;
  fim: string | null;
  duracao_efetiva_seg: number;
  origem: 'cronometro' | 'manual';
  estado: 'em_andamento' | 'pausada' | 'concluida' | 'descartada';
  observacao: string;
}

export interface SessaoEvento extends RegistroBase {
  sessao_id: string;
  tipo: 'iniciar' | 'pausar' | 'continuar' | 'finalizar' | 'descartar';
  instante: string;
}

export interface PlanoRevisao extends RegistroBase {
  concurso_id: string;
  intervalos_dias: number[];
}

export interface Revisao extends RegistroBase {
  concurso_id: string;
  topico_id: string;
  numero: number;
  data_prevista: string; // AAAA-MM-DD
  data_realizada: string | null;
  status: 'pendente' | 'concluida' | 'cancelada';
  desempenho_pct: number | null;
  observacao: string;
}

export interface LancamentoQuestoes extends RegistroBase {
  concurso_id: string;
  disciplina_id: string;
  topico_id: string | null;
  banca: string;
  origem: string;
  data: string;
  total: number;
  acertos: number;
  erros: number;
  brancos: number;
  observacao: string;
}

export interface Simulado extends RegistroBase {
  concurso_id: string;
  nome: string;
  banca: string;
  data_prevista: string;
  data_realizada: string | null;
  status: 'agendado' | 'realizado' | 'adiado' | 'cancelado';
  total: number;
  acertos: number;
  erros: number;
  brancos: number;
  observacao: string;
}

export interface SimuladoItem extends RegistroBase {
  simulado_id: string;
  disciplina_id: string;
  topico_id: string | null;
  total: number;
  acertos: number;
  erros: number;
  brancos: number;
}

export interface BlocoCiclo {
  id: string;
  disciplina_id: string;
  minutos: number;
  observacao: string;
}

/** Ciclo de estudos: sequência de blocos que se repete; guarda onde a pessoa parou. */
export interface CicloEstudo extends RegistroBase {
  concurso_id: string;
  blocos: BlocoCiclo[];
  /** Índice do bloco atual. */
  posicao: number;
  /** A partir deste instante as sessões da disciplina contam para o bloco atual. */
  inicio_bloco: string;
  /** Voltas completas no ciclo. */
  voltas: number;
  /** Segundos lançados à mão no bloco atual (podem ser negativos para corrigir). */
  ajuste_seg: number;
}

export interface Meta extends RegistroBase {
  concurso_id: string;
  tipo: 'horas' | 'questoes' | 'revisoes' | 'simulados';
  disciplina_id: string | null;
  valor: number;
  periodo: 'semanal';
}

export interface DiaEstudo extends RegistroBase {
  concurso_id: string;
  dia_semana: number; // 0 = domingo
  horas_planejadas: number;
}

export interface Diario extends RegistroBase {
  concurso_id: string;
  disciplina_id: string | null;
  topico_id: string | null;
  data: string;
  tipo: 'aprendi' | 'dificil' | 'duvida' | 'reforcar' | 'simulado' | 'revisao' | 'outro';
  texto: string;
}

export interface FonteIncidencia extends RegistroBase {
  banca: string;
  orgao: string;
  cargo: string;
  ano: number;
  url: string;
  total_itens: number;
}

export interface IncidenciaItem extends RegistroBase {
  fonte_id: string;
  concurso_id: string;
  topico_id: string;
  qtd_itens: number;
  classificado_por: string;
}

export interface IndiceSnapshot extends RegistroBase {
  concurso_id: string;
  data: string;
  valor: number;
  componentes: Record<string, number | null>;
  pesos: Record<string, number>;
}

export interface Auditoria {
  id: string;
  tabela: string;
  registro_id: string;
  acao: 'criar' | 'atualizar' | 'excluir' | 'restaurar' | 'sincronizar';
  antes: unknown;
  depois: unknown;
  instante: string;
}

/** Configurações chave/valor locais (tema, concurso ativo, pesos...). */
export interface ConfigItem {
  chave: string;
  valor: unknown;
}

export interface SyncEstado {
  tabela: string;
  ultimo_checkpoint: string | null;
}

/** Por que a questão foi errada (ou acertada no chute). */
export type MotivoErro = 'nao_sabia' | 'confundiu' | 'leu_rapido' | 'pegadinha' | 'chute';

/** Entrada do caderno de erros: uma afirmação errada (ou acertada no chute) e a regra certa. */
export interface ErroCaderno extends RegistroBase {
  concurso_id: string;
  disciplina_id: string;
  topico_id: string | null;
  /** Dia em que o erro foi anotado pela primeira vez (AAAA-MM-DD). */
  data: string;
  /** A afirmação da questão, resumida. */
  afirmacao: string;
  /** Gabarito da afirmação na Cebraspe: certo ou errado. */
  gabarito: 'certo' | 'errado';
  motivo: MotivoErro;
  /** A regra certa, curta e com as próprias palavras. */
  regra: string;
  /** Quantas vezes errou esta regra (1 na primeira anotação). */
  vezes: number;
  /** Dia do erro mais recente: base das revisões de 1, 7 e 30 dias. */
  ultimo_erro: string;
  /** Revisões já feitas desde o último erro (0 a 3). */
  revisoes_feitas: number;
  /** Próxima revisão (AAAA-MM-DD) ou null quando as 3 já foram feitas. */
  proxima_revisao: string | null;
}
