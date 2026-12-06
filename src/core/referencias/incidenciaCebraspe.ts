/**
 * Referência de incidência de assuntos em provas da Cebraspe (Cespe), por disciplina.
 *
 * Os percentuais foram copiados das fontes abaixo, sem ajustes. São estimativas feitas por terceiros
 * a partir de provas anteriores; servem para priorizar o estudo, não para prever a próxima prova.
 * Cada assunto traz expressões (sem acento, minúsculas) usadas para encontrá-lo nos tópicos do edital.
 */

export interface FonteReferencia {
  id: string;
  titulo: string;
  url: string;
}

export interface AssuntoReferencia {
  nome: string;
  pct: number;
  /** Expressão buscada no título do tópico (normalizado). Sem ela, o assunto não tem tópico próprio no edital. */
  busca?: RegExp;
}

export interface DisciplinaReferencia {
  id: string;
  nome: string;
  /** Reconhece a disciplina pelo nome no edital (normalizado). */
  disciplina: RegExp;
  fonte: string;
  amostra: string;
  assuntos: AssuntoReferencia[];
}

export const FONTES: FonteReferencia[] = [
  {
    id: 'ebook-inss',
    titulo: 'Estratégia Concursos – E-book Técnico do Seguro Social (INSS), 2025',
    url: 'https://mkt.estrategia.com/concursos/wp-content/uploads/sites/2/2025/02/E-book-Tecnico-do-Seguro-Social-INSS.pdf',
  },
  {
    id: 'blog-inss',
    titulo: 'Estratégia Concursos – INSS: análise estatística',
    url: 'https://www.estrategiaconcursos.com.br/blog/inss-analise-estatistica/',
  },
];

const BENEFICIOS = 'plano de beneficios';

export const REFERENCIA_CEBRASPE: DisciplinaReferencia[] = [
  {
    id: 'portugues', nome: 'Língua Portuguesa', disciplina: /portugu/, fonte: 'ebook-inss',
    amostra: '743 questões de nível médio e superior da Cebraspe em concursos do Poder Executivo, de 2017 a 2020',
    assuntos: [
      { nome: 'Interpretação de textos', pct: 37.15, busca: /compreensao|interpreta/ },
      { nome: 'Reescrita de frases', pct: 14.94, busca: /reescrit/ },
      { nome: 'Pontuação', pct: 8.75, busca: /pontuacao/ },
      { nome: 'Semântica', pct: 7.27, busca: /significacao|semantic/ },
      { nome: 'Classes de palavras; formação e estrutura das palavras', pct: 7.0, busca: /classes de palavras|formacao.*palavras|estrutura das palavras/ },
      { nome: 'Ortografia, acentuação e crase', pct: 6.06, busca: /ortografi|acentuacao|crase/ },
      { nome: 'Concordância verbal, nominal e vozes verbais', pct: 5.79, busca: /concordancia|vozes verbais/ },
      { nome: 'Tipologia textual', pct: 3.1, busca: /tipologia|tipos textuais/ },
      { nome: 'Termos da oração', pct: 2.56, busca: /sintaxe da oracao|termos da oracao/ },
      { nome: 'Palavras "se", "que" e "como"', pct: 1.88 },
      { nome: 'Regência nominal e verbal', pct: 1.62, busca: /regencia/ },
      { nome: 'Colocação pronominal', pct: 1.62, busca: /colocacao pronominal/ },
      { nome: 'Coordenação e subordinação das orações', pct: 1.48, busca: /periodo|coordenacao|subordinacao/ },
      { nome: 'Linguagem', pct: 0.81, busca: /niveis de linguagem|variacao linguistica/ },
    ],
  },
  {
    id: 'etica', nome: 'Ética no Serviço Público', disciplina: /etica/, fonte: 'ebook-inss',
    amostra: 'provas de nível superior da Cebraspe para o Poder Executivo e tribunais, nos últimos 6 anos (tamanho da amostra não informado)',
    assuntos: [
      { nome: 'Decreto nº 1.171/1994 – Código de Ética', pct: 90, busca: /1\.?171|codigo de etica/ },
      { nome: 'Decreto nº 6.029/2007 – Sistema de Gestão da Ética', pct: 10, busca: /6\.?029|gestao da etica/ },
    ],
  },
  {
    id: 'constitucional', nome: 'Direito Constitucional', disciplina: /constitucional/, fonte: 'ebook-inss',
    amostra: 'provas gerais de nível médio da Cebraspe nos últimos 4 anos (tamanho da amostra não informado)',
    assuntos: [
      { nome: 'Administração pública (arts. 37 a 41 da CF)', pct: 38.6, busca: /administracao publica|artigos? de 37/ },
      { nome: 'Direitos e garantias fundamentais; direitos e deveres individuais e coletivos', pct: 36.85, busca: /direitos e garantias fundamentais|individuais e coletivos/ },
      { nome: 'Direitos políticos', pct: 15.78, busca: /politicos|cidadania/ },
      { nome: 'Nacionalidade', pct: 7.01, busca: /nacionalidade/ },
      { nome: 'Direitos sociais', pct: 1.75, busca: /direitos sociais/ },
    ],
  },
  {
    id: 'administrativo', nome: 'Direito Administrativo', disciplina: /administrativo/, fonte: 'ebook-inss',
    amostra: 'provas gerais de nível médio da Cebraspe nos últimos 4 anos (tamanho da amostra não informado)',
    assuntos: [
      { nome: 'Lei nº 8.112/1990 (regime jurídico único)', pct: 23.14, busca: /8\.?112|regime juridico unico/ },
      { nome: 'Organização administrativa; administração direta e indireta', pct: 18.19, busca: /organizacao administrativa|direta e indireta/ },
      { nome: 'Controle e responsabilização da administração', pct: 13.22, busca: /controle e responsabilizacao|controle administrativo/ },
      { nome: 'Ato administrativo', pct: 12.4, busca: /\batos? administrativos?\b/ },
      { nome: 'Poderes administrativos', pct: 9.09, busca: /poderes administrativos|poder de policia/ },
      { nome: 'Lei nº 9.784/1999 (processo administrativo)', pct: 9.09, busca: /9\.?784|processo administrativo/ },
      { nome: 'Agentes públicos', pct: 4.95, busca: /agentes publicos/ },
      { nome: 'Princípios', pct: 3.31, busca: /principios/ },
      { nome: 'Responsabilidade civil do Estado', pct: 2.48, busca: /responsabilidade civil do estado/ },
      { nome: 'Lei nº 8.429/1992 (improbidade)', pct: 2.48, busca: /8\.?429|improbidade/ },
      { nome: 'Serviços públicos', pct: 1.66, busca: /servicos publicos/ },
      { nome: 'Estado, governo e administração pública', pct: 0, busca: /estado, governo/ },
      { nome: 'Direito administrativo: conceito e fontes', pct: 0, busca: /conceito, fontes/ },
    ],
  },
  {
    id: 'informatica', nome: 'Noções de Informática', disciplina: /informatica/, fonte: 'ebook-inss',
    amostra: '260 questões de provas gerais de nível médio e superior da Cebraspe nos últimos 8 anos',
    assuntos: [
      { nome: 'Sistemas operacionais Windows 7 e 10', pct: 21.53, busca: /windows|sistemas? operaciona/ },
      { nome: 'Segurança e proteção: vírus, worms e derivados', pct: 20.8, busca: /seguranca|virus|worms/ },
      { nome: 'Ferramentas e aplicativos de navegação', pct: 20.44, busca: /navegacao|navegador/ },
      { nome: 'Correio eletrônico', pct: 12.41, busca: /correio eletronico/ },
      { nome: 'Tecnologias, ferramentas, aplicativos e procedimentos de informática', pct: 6.57, busca: /tecnologias, ferramentas/ },
      { nome: 'Internet e intranet', pct: 5.84, busca: /internet|intranet/ },
      { nome: 'Planilhas (LibreOffice)', pct: 5.47, busca: /planilha/ },
      { nome: 'Edição de textos (LibreOffice)', pct: 4.01, busca: /edicao de textos/ },
      { nome: 'Apresentações (LibreOffice)', pct: 2.92, busca: /apresentac/ },
    ],
  },
  {
    id: 'raciocinio', nome: 'Raciocínio Lógico', disciplina: /raciocinio|logic/, fonte: 'blog-inss',
    amostra: 'questões dos últimos concursos do INSS e da Cebraspe de mesmo nível nos últimos 5 anos (tamanho da amostra não informado)',
    assuntos: [
      { nome: 'Estruturas lógicas (proposições)', pct: 32.43, busca: /proposic|estruturas logicas|sentencas abertas|tabela-?verdade/ },
      { nome: 'Operações com conjuntos', pct: 21.62, busca: /conjuntos/ },
      { nome: 'Conectivos lógicos', pct: 13.51, busca: /conectivos/ },
      { nome: 'Diagramas lógicos', pct: 13.51, busca: /diagramas/ },
      { nome: 'Cálculos com porcentagens', pct: 13.51, busca: /porcentage/ },
      { nome: 'Equivalências lógicas', pct: 5.41, busca: /equivalenc/ },
    ],
  },
  {
    id: 'previdenciario', nome: 'Direito Previdenciário', disciplina: /previdenc|seguridade|conhecimentos especificos/, fonte: 'ebook-inss',
    amostra: 'provas objetivas gerais de nível médio e superior da Cebraspe de 2010 a 2020 (tamanho da amostra não informado)',
    assuntos: [
      { nome: 'LOAS', pct: 11.93, busca: /loas|assistencia social|8\.?742|prestacao continuada/ },
      { nome: 'Princípios e objetivos da Seguridade Social', pct: 6.92, busca: /principios/ },
      { nome: 'Financiamento da Seguridade Social', pct: 5.15, busca: /financiamento/ },
      { nome: 'Saúde, Assistência Social e Previdência Social', pct: 4.71, busca: /^seguridade social$/ },
      { nome: 'Origem e evolução legislativa da Seguridade Social', pct: 4.57, busca: /origem e evolucao/ },
      { nome: 'Salário de contribuição', pct: 4.27, busca: /salario de contribuicao/ },
      { nome: 'Dependentes', pct: 3.83, busca: /dependentes|beneficiarios/ },
      { nome: 'Empregado', pct: 3.83, busca: /\bempregado\b/ },
      { nome: 'Arrecadação e recolhimento', pct: 3.68, busca: /arrecadacao/ },
      { nome: 'Pensão por morte', pct: 3.53, busca: new RegExp(`pensao por morte|${BENEFICIOS}`) },
      { nome: 'Aposentadoria por invalidez', pct: 3.24, busca: new RegExp(`invalidez|${BENEFICIOS}`) },
      { nome: 'Segurado facultativo', pct: 3.24, busca: /facultativo/ },
      { nome: 'Receitas das contribuições sociais', pct: 3.09, busca: /receitas das contribuicoes sociais/ },
      { nome: 'Aposentadoria por tempo de contribuição', pct: 3.09, busca: new RegExp(`aposentadoria por tempo|${BENEFICIOS}`) },
      { nome: 'Carência', pct: 2.95, busca: /carencia/ },
      { nome: 'Auxílio-acidente', pct: 2.95, busca: new RegExp(`auxilio-acidente|${BENEFICIOS}`) },
      { nome: 'Auxílio-doença', pct: 2.8, busca: new RegExp(`auxilio-doenca|${BENEFICIOS}`) },
      { nome: 'Manutenção e perda da qualidade de segurado', pct: 2.65, busca: /qualidade de segurado/ },
      { nome: 'Segurado especial', pct: 2.65, busca: /segurado especial/ },
      { nome: 'Cálculo do valor do benefício', pct: 2.36, busca: /salario de beneficio|renda mensal/ },
      { nome: 'Aposentadoria por idade', pct: 2.36, busca: new RegExp(`aposentadoria por idade|${BENEFICIOS}`) },
      { nome: 'Contribuinte individual', pct: 2.21, busca: /contribuinte individual/ },
      { nome: 'Conceito de seguridade social', pct: 2.06, busca: /conceituacao/ },
      { nome: 'Legislação previdenciária', pct: 1.91, busca: /legislacao previdenciaria/ },
      { nome: 'Reconhecimento da filiação', pct: 1.77, busca: /filiacao/ },
      { nome: 'Salário-maternidade', pct: 1.18, busca: new RegExp(`salario-maternidade|${BENEFICIOS}`) },
      { nome: 'Aposentadoria especial', pct: 1.18, busca: new RegExp(`aposentadoria especial|${BENEFICIOS}`) },
      { nome: 'Salário-família', pct: 1.18, busca: new RegExp(`salario-familia|${BENEFICIOS}`) },
      { nome: 'Auxílio-reclusão', pct: 1.18, busca: new RegExp(`auxilio-reclusao|${BENEFICIOS}`) },
      { nome: 'Conceito de empresa e empregador doméstico', pct: 1.03, busca: /empresa e empregador/ },
      { nome: 'Inscrição', pct: 0.44, busca: /inscricao/ },
      { nome: 'Recursos das decisões administrativas', pct: 0.44, busca: /recursos? das decisoes/ },
      { nome: 'Empregado doméstico', pct: 0.44, busca: /empregado domestico/ },
      { nome: 'Espécies de prestações', pct: 0.29, busca: /especies de prestacoes/ },
      { nome: 'Justificação administrativa', pct: 0.29, busca: /justificacao administrativa/ },
      { nome: 'Trabalhador avulso', pct: 0.29, busca: /avulso/ },
      { nome: 'Habilitação e reabilitação profissional', pct: 0.15, busca: /reabilitacao/ },
      { nome: 'Receitas de outras fontes', pct: 0.15, busca: /outras fontes/ },
    ],
  },
];
