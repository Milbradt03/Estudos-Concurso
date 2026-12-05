import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../core/dados/db';
import { ativos } from '../core/dados/repositorio';
import { hojeIso } from '../core/calculos/datas';

/** Revisões atrasadas e do dia do concurso informado (para avisos no menu e no dashboard). */
export function useResumoRevisoes(concursoId: string | undefined) {
  return useLiveQuery(async () => {
    if (!concursoId) return { atrasadas: 0, hoje: 0 };
    const hoje = hojeIso();
    const pend = ativos(await db.revisoes.where('concurso_id').equals(concursoId).toArray()).filter((r) => r.status === 'pendente');
    return { atrasadas: pend.filter((r) => r.data_prevista < hoje).length, hoje: pend.filter((r) => r.data_prevista === hoje).length };
  }, [concursoId]);
}
