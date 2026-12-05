import type { NoTopico, ResultadoExtracao } from '../../core/edital/parser';

/** Estrutura plana e editável usada na tela de conferência. */
export interface LinhaConferencia {
  chave: string;
  codigo: string;
  titulo: string;
  nivel: number; // 1 = tópico, 2 = subtópico...
}

export interface DisciplinaConferencia {
  chave: string;
  nome: string;
  linhas: LinhaConferencia[];
}

export interface SecaoConferencia {
  chave: string;
  nome: string;
  prova_config_id: string | null;
  disciplinas: DisciplinaConferencia[];
}

let contador = 0;
const chave = () => `k${++contador}`;

function achatar(nos: NoTopico[], nivel: number): LinhaConferencia[] {
  return nos.flatMap((n) => [{ chave: chave(), codigo: n.codigo, titulo: n.titulo, nivel }, ...achatar(n.filhos, nivel + 1)]);
}

export function paraConferencia(r: ResultadoExtracao, provas: { id: string }[]): SecaoConferencia[] {
  return r.secoes.map((s, i) => ({
    chave: chave(),
    nome: s.nome,
    prova_config_id: provas[Math.min(i, provas.length - 1)]?.id ?? null,
    disciplinas: s.disciplinas.map((d) => ({ chave: chave(), nome: d.nome, linhas: achatar(d.topicos, 1) })),
  }));
}

/** Reconstrói a árvore a partir dos níveis, ignorando linhas sem texto. */
export function paraArvore(linhas: LinhaConferencia[]): NoTopico[] {
  const raiz: NoTopico[] = [];
  const pilha: { nivel: number; no: NoTopico }[] = [];
  for (const l of linhas) {
    if (!l.titulo.trim()) continue;
    const no: NoTopico = { codigo: l.codigo.trim(), titulo: l.titulo.trim(), filhos: [] };
    while (pilha.length && pilha[pilha.length - 1].nivel >= l.nivel) pilha.pop();
    if (pilha.length) pilha[pilha.length - 1].no.filhos.push(no);
    else raiz.push(no);
    pilha.push({ nivel: l.nivel, no });
  }
  return raiz;
}

export function novaLinha(nivel: number): LinhaConferencia {
  return { chave: chave(), codigo: '', titulo: '', nivel };
}

export function novaDisciplina(): DisciplinaConferencia {
  return { chave: chave(), nome: '', linhas: [novaLinha(1)] };
}
