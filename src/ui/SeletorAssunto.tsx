import { useLiveQuery } from 'dexie-react-hooks';
import { disciplinasDoConcurso, topicosDoConcurso } from '../core/dados/edital';
import type { Topico } from '../core/dados/tipos';
import { Campo, Selecao } from './componentes';

/** Ordena os tópicos em profundidade (pai, depois filhos) para exibir como árvore numa lista. */
export function topicosEmArvore(topicos: Topico[], disciplinaId: string): Topico[] {
  const daDisc = topicos.filter((t) => t.disciplina_id === disciplinaId);
  const filhos = (pai: string | null) => daDisc.filter((t) => t.parent_id === pai).sort((a, b) => a.ordem - b.ordem);
  const saida: Topico[] = [];
  const visitar = (pai: string | null) => {
    for (const t of filhos(pai)) {
      saida.push(t);
      visitar(t.id);
    }
  };
  visitar(null);
  return saida;
}

export interface Assunto {
  disciplina_id: string;
  topico_id: string | null;
}

/** Seleção de disciplina e tópico/subtópico do concurso, ligada ao edital verticalizado. */
export function SeletorAssunto({ concursoId, valor, aoMudar, desabilitado, topicoOpcional, disciplinaOpcional }: {
  concursoId: string; valor: Assunto; aoMudar: (a: Assunto) => void; desabilitado?: boolean; topicoOpcional?: boolean; disciplinaOpcional?: boolean;
}) {
  const dados = useLiveQuery(async () => ({
    disciplinas: await disciplinasDoConcurso(concursoId),
    topicos: await topicosDoConcurso(concursoId),
  }), [concursoId]);
  const lista = dados && valor.disciplina_id ? topicosEmArvore(dados.topicos, valor.disciplina_id) : [];
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Campo rotulo={disciplinaOpcional ? 'Disciplina' : 'Disciplina *'}>
        <Selecao disabled={desabilitado} value={valor.disciplina_id} onChange={(e) => aoMudar({ disciplina_id: e.target.value, topico_id: null })}>
          <option value="">{disciplinaOpcional ? 'Nenhuma (anotação geral)' : 'Selecione…'}</option>
          {dados?.disciplinas.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
        </Selecao>
      </Campo>
      <Campo rotulo={lista.length && !topicoOpcional ? 'Tópico ou subtópico *' : 'Tópico ou subtópico'}>
        <Selecao disabled={desabilitado || !lista.length} value={valor.topico_id ?? ''} onChange={(e) => aoMudar({ ...valor, topico_id: e.target.value || null })}>
          <option value="">{!valor.disciplina_id ? '—' : !lista.length ? 'Disciplina sem tópicos' : topicoOpcional ? 'Vários tópicos / disciplina inteira' : 'Selecione…'}</option>
          {lista.map((t) => (
            <option key={t.id} value={t.id}>{`${'  '.repeat(t.nivel - 1)}${t.codigo} ${t.titulo.length > 90 ? `${t.titulo.slice(0, 90)}…` : t.titulo}`}</option>
          ))}
        </Selecao>
      </Campo>
    </div>
  );
}

/** Tópico obrigatório quando a disciplina tem tópicos cadastrados. */
export async function validarAssunto(concursoId: string, a: Assunto): Promise<string | null> {
  if (!a.disciplina_id) return 'Selecione a disciplina.';
  if (!a.topico_id) {
    const temTopicos = (await topicosDoConcurso(concursoId)).some((t) => t.disciplina_id === a.disciplina_id);
    if (temTopicos) return 'Selecione o tópico estudado.';
  }
  return null;
}
