import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../core/dados/db';
import { ativos } from '../core/dados/repositorio';
import { hojeIso } from '../core/calculos/datas';
import { errosParaRevisar } from '../core/dados/erros';

/** Revisões atrasadas e do dia, e regras do caderno de erros para reler hoje, do concurso informado (para avisos no menu e no dashboard). */
export function useResumoRevisoes(concursoId: string | undefined) {
  return useLiveQuery(async () => {
    if (!concursoId) return { atrasadas: 0, hoje: 0, erros: 0 };
    const hoje = hojeIso();
    const pend = ativos(await db.revisoes.where('concurso_id').equals(concursoId).toArray()).filter((r) => r.status === 'pendente');
    const erros = errosParaRevisar(ativos(await db.erros.where('concurso_id').equals(concursoId).toArray()), hoje).length;
    return { atrasadas: pend.filter((r) => r.data_prevista < hoje).length, hoje: pend.filter((r) => r.data_prevista === hoje).length, erros };
  }, [concursoId]);
}
