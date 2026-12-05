import { db, type TabelaDados } from './db';
import type { RegistroBase } from './tipos';

const CHAVE_DISPOSITIVO = 'dispositivo_id';

export function novoId(): string {
  return crypto.randomUUID();
}

/** Identificador estável deste aparelho/navegador, usado na sincronização. */
export function dispositivoId(): string {
  try {
    let id = localStorage.getItem(CHAVE_DISPOSITIVO);
    if (!id) {
      id = novoId();
      localStorage.setItem(CHAVE_DISPOSITIVO, id);
    }
    return id;
  } catch {
    return 'desconhecido';
  }
}

export function agoraIso(): string {
  return new Date().toISOString();
}

type SemBase<T> = Omit<T, keyof RegistroBase>;

function tabela<T extends RegistroBase>(nome: TabelaDados) {
  return db.table<T, string>(nome);
}

async function auditar(
  nomeTabela: string,
  registroId: string,
  acao: 'criar' | 'atualizar' | 'excluir' | 'restaurar',
  antes: unknown,
  depois: unknown,
) {
  await db.auditoria.add({
    id: novoId(),
    tabela: nomeTabela,
    registro_id: registroId,
    acao,
    antes,
    depois,
    instante: agoraIso(),
  });
}

/** Cria um registro preenchendo os campos de sincronização e grava a auditoria. */
export async function criar<T extends RegistroBase>(
  nomeTabela: TabelaDados,
  dados: SemBase<T> & { id?: string },
): Promise<T> {
  const agora = agoraIso();
  const registro = {
    ...dados,
    id: dados.id ?? novoId(),
    user_id: null,
    criado_em: agora,
    atualizado_em: agora,
    excluido_em: null,
    versao: 1,
    dispositivo_origem: dispositivoId(),
  } as unknown as T;
  await db.transaction('rw', [db.table(nomeTabela), db.auditoria], async () => {
    await tabela<T>(nomeTabela).add(registro);
    await auditar(nomeTabela, registro.id, 'criar', null, registro);
  });
  return registro;
}

/** Atualiza campos de um registro, incrementando a versão e registrando o "antes". */
export async function atualizar<T extends RegistroBase>(
  nomeTabela: TabelaDados,
  id: string,
  mudancas: Partial<SemBase<T>>,
): Promise<T> {
  let resultado!: T;
  await db.transaction('rw', [db.table(nomeTabela), db.auditoria], async () => {
    const atual = await tabela<T>(nomeTabela).get(id);
    if (!atual) throw new Error(`Registro não encontrado em ${nomeTabela}: ${id}`);
    resultado = {
      ...atual,
      ...mudancas,
      atualizado_em: agoraIso(),
      versao: atual.versao + 1,
    };
    await tabela<T>(nomeTabela).put(resultado);
    await auditar(nomeTabela, id, 'atualizar', atual, resultado);
  });
  return resultado;
}

/** Exclusão lógica: o registro continua no banco com `excluido_em` preenchido. */
export async function excluir(nomeTabela: TabelaDados, id: string): Promise<void> {
  await marcarExclusao(nomeTabela, id, agoraIso(), 'excluir');
}

export async function restaurar(nomeTabela: TabelaDados, id: string): Promise<void> {
  await marcarExclusao(nomeTabela, id, null, 'restaurar');
}

async function marcarExclusao(
  nomeTabela: TabelaDados,
  id: string,
  valor: string | null,
  acao: 'excluir' | 'restaurar',
) {
  await db.transaction('rw', [db.table(nomeTabela), db.auditoria], async () => {
    const atual = await tabela<RegistroBase>(nomeTabela).get(id);
    if (!atual) throw new Error(`Registro não encontrado em ${nomeTabela}: ${id}`);
    const novo = { ...atual, excluido_em: valor, atualizado_em: agoraIso(), versao: atual.versao + 1 };
    await tabela<RegistroBase>(nomeTabela).put(novo);
    await auditar(nomeTabela, id, acao, atual, novo);
  });
}

/** Filtra registros excluídos logicamente. */
export function ativos<T extends RegistroBase>(lista: T[]): T[] {
  return lista.filter((r) => r.excluido_em === null);
}

// ---- Configurações (chave/valor) ----

export async function lerConfig<T>(chave: string, padrao: T): Promise<T> {
  const item = await db.config.get(chave);
  return item ? (item.valor as T) : padrao;
}

export async function gravarConfig(chave: string, valor: unknown): Promise<void> {
  await db.config.put({ chave, valor });
}
