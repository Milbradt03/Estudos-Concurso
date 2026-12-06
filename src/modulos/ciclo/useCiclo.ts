import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../core/dados/db';
import { cicloDoConcurso } from '../../core/dados/ciclo';
import { disciplinasDoConcurso } from '../../core/dados/edital';
import { duracaoEfetiva } from '../../core/calculos/cronometro';
import { contaNoBloco, progressoDoBloco } from '../../core/calculos/ciclo';
import { useSessaoAberta } from '../cronometro/useSessaoAberta';
import { useAgora } from '../../ui/useAgora';

/** Ciclo do concurso com o progresso do bloco atual (inclui a sessão do cronômetro em andamento). */
export function useCiclo(concursoId: string | undefined) {
  const dados = useLiveQuery(async () => {
    if (!concursoId) return null;
    const [ciclo, disciplinas] = await Promise.all([cicloDoConcurso(concursoId), disciplinasDoConcurso(concursoId)]);
    const sessoes = ciclo ? await db.sessoes_estudo.where('concurso_id').equals(concursoId).filter((s) => contaNoBloco(s, ciclo.inicio_bloco)).toArray() : [];
    return { ciclo, disciplinas, sessoes };
  }, [concursoId]);
  const aberta = useSessaoAberta();
  const rodando = aberta?.sessao.estado === 'em_andamento';
  const agora = useAgora(!!rodando);
  if (dados === undefined || aberta === undefined) return undefined;
  if (!dados) return null;
  const { ciclo, disciplinas, sessoes } = dados;
  const abertaNoBloco = aberta && ciclo && aberta.sessao.concurso_id === ciclo.concurso_id && aberta.sessao.inicio >= ciclo.inicio_bloco
    ? { disciplina_id: aberta.sessao.disciplina_id, segundos: duracaoEfetiva(aberta.eventos, agora) } : null;
  const nome = new Map(disciplinas.map((d) => [d.id, d.nome]));
  return {
    ciclo, disciplinas, aberta,
    nomeDisciplina: (id: string) => nome.get(id) ?? 'Disciplina excluída',
    progresso: ciclo ? progressoDoBloco(ciclo, sessoes, abertaNoBloco) : null,
  };
}
