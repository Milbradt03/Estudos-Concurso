import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../core/dados/db';
import { CHAVE_CONCURSO_ATIVO } from '../core/dados/concursos';
import type { Concurso } from '../core/dados/tipos';

/** Concurso selecionado no topo da tela. `undefined` enquanto carrega, `null` se não houver. */
export function useConcursoAtivo(): Concurso | null | undefined {
  return useLiveQuery(async () => {
    const item = await db.config.get(CHAVE_CONCURSO_ATIVO);
    const id = item?.valor as string | null | undefined;
    if (!id) return null;
    const c = await db.concursos.get(id);
    return c && !c.excluido_em ? c : null;
  });
}
