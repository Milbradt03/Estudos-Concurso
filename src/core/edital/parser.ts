/**
 * Interpreta o conteúdo programático de um edital a partir do texto extraído do PDF.
 *
 * Princípios:
 * - Recorta apenas o conteúdo programático (descarta regras administrativas, vagas, anexos).
 * - Preserva o texto original de cada tópico; só normaliza espaços e quebras de linha.
 * - Nunca inventa tópicos: o que não for reconhecido vira aviso para conferência manual.
 */

export interface NoTopico {
  codigo: string; // "5.3.2"
  titulo: string;
  filhos: NoTopico[];
}

export interface DisciplinaExtraida {
  nome: string; // como aparece no edital, em formato de título
  nomeOriginal: string;
  topicos: NoTopico[];
}

export interface SecaoExtraida {
  nome: string; // ex.: "Conhecimentos Básicos"
  disciplinas: DisciplinaExtraida[];
}

export interface ResultadoExtracao {
  secoes: SecaoExtraida[];
  avisos: string[];
  /** Trecho do texto efetivamente interpretado, para conferência lado a lado. */
  trechoUsado: string;
}

const MAIUSC = 'A-ZÀ-ÖØ-Ý';
const RE_SECAO = new RegExp(`(?:^|\\s)(?:\\d+(?:\\.\\d+)*\\.?[ ]+)?(CONHECIMENTOS[ ]+[${MAIUSC}]{3,}(?:[ ]+[${MAIUSC}]{3,})*)(?=\\s|$)`, 'g');
const RE_INICIO_ALTERNATIVO = /CONTE[ÚU]DO\s+PROGRAM[ÁA]TICO|OBJETOS\s+DE\s+AVALIA[ÇC][ÃA]O/;
// Nome de disciplina: trecho todo em maiúsculas terminado por ":" (ex.: "NOÇÕES DE INFORMÁTICA:").
const RE_DISCIPLINA = new RegExp(
  `(?:^|(?<=[.;)]\\s)|(?<=\\n))([${MAIUSC}][${MAIUSC}0-9 ,/()\\-–]*[${MAIUSC})])\\s*:\\s`,
  'g',
);
const RE_NUMERO = /(^|\s)(\d{1,3}(?:\.\d{1,3})*)\.?\s+(?=[A-ZÀ-ÖØ-Ý"“(])/g;

const PALAVRAS_MINUSCULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'no', 'na', 'nos', 'nas', 'a', 'o', 'à', 'ao', 'aos', 'às', 'com', 'para', 'por']);

export function formatarTitulo(s: string): string {
  return s
    .toLocaleLowerCase('pt-BR')
    .split(/(\s+|-)/)
    .map((p, i) => {
      if (/^\s+$|^-$/.test(p) || p === '') return p;
      if (i > 0 && PALAVRAS_MINUSCULAS.has(p)) return p;
      return p.charAt(0).toLocaleUpperCase('pt-BR') + p.slice(1);
    })
    .join('');
}

/** Remove números de página, quebras de página e assinaturas; junta palavras hifenizadas. */
export function limparTexto(texto: string): string {
  const linhas = texto.replace(/\r/g, '').split('\n');
  const saida: string[] = [];
  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i].trim();
    if (!l || l === '\f' || /^\d{1,3}$/.test(l)) continue; // vazia, quebra ou número de página
    // Assinatura: linha em maiúsculas seguida de cargo ("Presidente do INSS").
    if (/^(Presidente|Presidenta|Diretor|Diretora|Secret[áa]ri[oa]|Ministr[oa])\b/.test(l)) {
      const anterior = saida[saida.length - 1];
      if (anterior && new RegExp(`^[${MAIUSC} ]+$`).test(anterior)) saida.pop();
      continue;
    }
    saida.push(l);
  }
  return saida.join('\n');
}

function normalizarEspacos(s: string) {
  return s.replace(/\s+/g, ' ').trim();
}

function limparTitulo(s: string) {
  return normalizarEspacos(s).replace(/[.;,]\s*$/, '');
}

/** Localiza o trecho do conteúdo programático. */
function recortar(texto: string, avisos: string[]): string {
  RE_SECAO.lastIndex = 0;
  const primeiraSecao = RE_SECAO.exec(texto);
  let inicio: number;
  if (primeiraSecao) {
    inicio = primeiraSecao.index;
  } else {
    const alt = RE_INICIO_ALTERNATIVO.exec(texto);
    if (alt) {
      inicio = alt.index + alt[0].length;
    } else {
      inicio = 0;
      avisos.push('Não encontrei o título do conteúdo programático; interpretei o texto inteiro. Confira com atenção.');
    }
  }
  const resto = texto.slice(inicio);
  const fim = resto.search(/\n\s*ANEXO\b/);
  return fim >= 0 ? resto.slice(0, fim) : resto;
}

/** Divide o texto de uma disciplina em tópicos numerados hierárquicos. */
export function extrairTopicos(texto: string, avisos: string[], contexto: string): NoTopico[] {
  const corpo = normalizarEspacos(texto);
  const raiz: NoTopico[] = [];
  const pilha: { partes: number[]; no: NoTopico }[] = [];
  let caminho: number[] = [];
  let ultimoInicioTexto = 0;
  let atual: NoTopico | null = null;
  let antesDoPrimeiro = '';

  const fecharAtual = (fimTexto: number) => {
    const t = corpo.slice(ultimoInicioTexto, fimTexto);
    if (atual) atual.titulo = limparTitulo(t);
    else antesDoPrimeiro = normalizarEspacos(t);
  };

  RE_NUMERO.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = RE_NUMERO.exec(corpo))) {
    const codigo = m[2];
    const partes = codigo.split('.').map(Number);
    const aceito = proximoValido(caminho, partes);
    if (!aceito) continue;
    if (aceito === 'repetido') avisos.push(`${contexto}: a numeração ${codigo} aparece repetida no edital; mantive as duas.`);

    fecharAtual(m.index + m[1].length);
    const no: NoTopico = { codigo, titulo: '', filhos: [] };
    while (pilha.length && pilha[pilha.length - 1].partes.length >= partes.length) pilha.pop();
    if (pilha.length) pilha[pilha.length - 1].no.filhos.push(no);
    else raiz.push(no);
    pilha.push({ partes, no });
    caminho = partes;
    atual = no;
    ultimoInicioTexto = m.index + m[0].length;
  }
  fecharAtual(corpo.length);

  if (!raiz.length && corpo) {
    // Disciplina sem numeração: vira um único tópico com o texto original.
    raiz.push({ codigo: '1', titulo: limparTitulo(corpo), filhos: [] });
    avisos.push(`${contexto}: não encontrei tópicos numerados; o conteúdo virou um único tópico. Divida-o na conferência se quiser.`);
  } else if (antesDoPrimeiro) {
    avisos.push(`${contexto}: texto antes do primeiro tópico não foi atribuído: "${antesDoPrimeiro.slice(0, 120)}".`);
  }
  for (const vazio of percorrer(raiz).filter((n) => !n.titulo)) {
    avisos.push(`${contexto}: o tópico ${vazio.codigo} ficou sem texto.`);
  }
  return raiz;
}

/**
 * Decide se um número encontrado no texto é a próxima numeração de tópico.
 * Evita confundir números de leis, artigos e anos com tópicos.
 */
function proximoValido(caminho: number[], partes: number[]): 'sim' | 'repetido' | false {
  const k = partes.length;
  if (k === 1) {
    if (!caminho.length) return partes[0] === 1 ? 'sim' : false;
    return partes[0] === caminho[0] + 1 ? 'sim' : false;
  }
  // Subtópico: o prefixo precisa coincidir com o caminho atual.
  if (caminho.length < k - 1) return false;
  for (let i = 0; i < k - 1; i++) if (partes[i] !== caminho[i]) return false;
  if (caminho.length === k - 1) return partes[k - 1] === 1 ? 'sim' : false;
  if (partes[k - 1] === caminho[k - 1] + 1) return 'sim';
  if (partes[k - 1] === caminho[k - 1] && caminho.length === k) return 'repetido';
  return false;
}

export function percorrer(nos: NoTopico[]): NoTopico[] {
  return nos.flatMap((n) => [n, ...percorrer(n.filhos)]);
}

function extrairDisciplinas(textoSecao: string, nomeSecao: string, avisos: string[]): DisciplinaExtraida[] {
  const achados: { nome: string; inicio: number; fim: number }[] = [];
  RE_DISCIPLINA.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = RE_DISCIPLINA.exec(textoSecao))) {
    const nome = normalizarEspacos(m[1]);
    // Precisa ter ao menos uma palavra de 4+ letras (evita siglas soltas como "LOAS:").
    if (!new RegExp(`[${MAIUSC}]{4,}`).test(nome) || nome.split(' ').length < 1) continue;
    achados.push({ nome, inicio: m.index, fim: m.index + m[0].length });
  }
  if (!achados.length) {
    // Seção sem cabeçalhos de disciplina (ex.: conhecimentos específicos do INSS): vira uma disciplina.
    return [{ nome: formatarTitulo(nomeSecao), nomeOriginal: nomeSecao, topicos: extrairTopicos(textoSecao, avisos, formatarTitulo(nomeSecao)) }];
  }
  const antes = normalizarEspacos(textoSecao.slice(0, achados[0].inicio));
  if (antes) avisos.push(`${formatarTitulo(nomeSecao)}: texto antes da primeira disciplina não foi atribuído: "${antes.slice(0, 120)}".`);
  return achados.map((d, i) => {
    const corpo = textoSecao.slice(d.fim, i + 1 < achados.length ? achados[i + 1].inicio : undefined);
    const nome = formatarTitulo(d.nome);
    return { nome, nomeOriginal: d.nome, topicos: extrairTopicos(corpo, avisos, nome) };
  });
}

export function interpretarEdital(textoBruto: string): ResultadoExtracao {
  const avisos: string[] = [];
  const texto = limparTexto(textoBruto);
  const trecho = recortar(texto, avisos);

  const marcas: { nome: string; inicio: number; fim: number }[] = [];
  RE_SECAO.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = RE_SECAO.exec(trecho))) {
    marcas.push({ nome: normalizarEspacos(m[1]), inicio: m.index, fim: m.index + m[0].length });
  }

  const secoes: SecaoExtraida[] = [];
  if (!marcas.length) {
    const disciplinas = extrairDisciplinas(trecho, 'Conteúdo programático', avisos);
    secoes.push({ nome: 'Conteúdo programático', disciplinas });
  } else {
    marcas.forEach((s, i) => {
      const corpo = trecho.slice(s.fim, i + 1 < marcas.length ? marcas[i + 1].inicio : undefined);
      const disciplinas = extrairDisciplinas(corpo, s.nome, avisos);
      secoes.push({ nome: formatarTitulo(s.nome), disciplinas });
    });
  }

  const total = secoes.flatMap((s) => s.disciplinas).length;
  if (!total) avisos.push('Nenhuma disciplina foi reconhecida. Use a conferência para montar o conteúdo manualmente.');
  return { secoes, avisos, trechoUsado: trecho };
}

export function contarTopicos(r: ResultadoExtracao): number {
  return r.secoes.flatMap((s) => s.disciplinas).reduce((acc, d) => acc + percorrer(d.topicos).length, 0);
}
