import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../core/dados/db';
import { eventosDa, sessaoAberta } from '../../core/dados/sessoes';
import type { SessaoEstudo, SessaoEvento } from '../../core/dados/tipos';

export interface SessaoComContexto {
  sessao: SessaoEstudo;
  eventos: SessaoEvento[];
  concurso: string;
  disciplina: string;
  topico: string | null;
}

/** Sessão aberta do cronômetro, atualizada em tempo real (também entre abas). */
export function useSessaoAberta(): SessaoComContexto | null | undefined {
  return useLiveQuery(async () => {
    const s = await sessaoAberta();
    if (!s) return null;
    const [eventos, c, d, t] = await Promise.all([
      eventosDa(s.id), db.concursos.get(s.concurso_id), db.disciplinas.get(s.disciplina_id), s.topico_id ? db.topicos.get(s.topico_id) : undefined,
    ]);
    return { sessao: s, eventos, concurso: c?.nome ?? '', disciplina: d?.nome ?? '', topico: t ? `${t.codigo} ${t.titulo}` : null };
  });
}
