import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contarTopicos, formatarTitulo, interpretarEdital, limparTexto, percorrer } from './parser';
import { trechosParaLinhas } from './extrairTexto';

// Texto extraído com pdf.js do edital nº 1 – INSS, de 2022 (documento público do CEBRASPE).
const EDITAL_INSS = readFileSync(resolve(__dirname, '__fixtures__/inss-2022-edital-completo.txt'), 'utf8');

describe('edital do INSS 2022', () => {
  const r = interpretarEdital(EDITAL_INSS);
  const [basicos, especificos] = r.secoes;

  it('separa conhecimentos básicos e específicos', () => {
    expect(r.secoes.map((s) => s.nome)).toEqual(['Conhecimentos Básicos', 'Conhecimentos Específicos']);
  });

  it('reconhece as 6 disciplinas básicas com seus nomes', () => {
    expect(basicos.disciplinas.map((d) => d.nome)).toEqual([
      'Língua Portuguesa',
      'Ética no Serviço Público',
      'Noções de Direito Constitucional',
      'Noções de Direito Administrativo',
      'Noções de Informática',
      'Raciocínio Lógico-Matemático',
    ]);
    expect(basicos.disciplinas.map((d) => d.topicos.length)).toEqual([12, 1, 2, 9, 6, 4]);
  });

  it('preserva o texto original dos tópicos, sem confundir números de leis', () => {
    const adm = basicos.disciplinas[3];
    expect(adm.topicos[8]).toEqual({ codigo: '9', titulo: 'Lei nº 9.784/1999 (Lei do Processo Administrativo)', filhos: [] });
    expect(adm.topicos[3].titulo).toContain('Regime Jurídico Único (Lei nº 8.112/1990 e suas alterações)');
    const info = basicos.disciplinas[4];
    expect(info.topicos[3].titulo).toBe('Conceitos e modos de utilização de sistemas operacionais Windows 7 e 10');
  });

  it('monta a hierarquia dos conhecimentos específicos', () => {
    const d = especificos.disciplinas[0];
    expect(d.topicos).toHaveLength(23);
    const t5 = d.topicos[4];
    expect(t5.titulo).toBe('Financiamento da Seguridade Social');
    expect(t5.filhos.map((f) => f.codigo)).toEqual(['5.1', '5.2', '5.3', '5.4']);
    expect(t5.filhos[2].filhos.map((f) => f.codigo)).toEqual(['5.3.1', '5.3.2', '5.3.3', '5.3.4', '5.3.5']);
    expect(d.topicos[11].filhos).toHaveLength(8);
    expect(d.topicos[22].titulo).toBe('Saúde e qualidade de vida no serviço público');
  });

  it('não mistura informações administrativas nem a assinatura', () => {
    const textos = r.secoes.flatMap((s) => s.disciplinas).flatMap((d) => percorrer(d.topicos)).map((t) => t.titulo).join(' ');
    expect(textos).not.toMatch(/GUILHERME|Presidente do INSS|REMUNERAÇÃO|ANEXO|GEX/);
    expect(r.trechoUsado).not.toMatch(/REQUISITO:/);
  });

  it('avisa sobre a numeração 15.4 repetida e mantém os dois tópicos', () => {
    expect(r.avisos).toEqual(['Conhecimentos Específicos: a numeração 15.4 aparece repetida no edital; mantive as duas.']);
    const t15 = especificos.disciplinas[0].topicos[14];
    expect(t15.filhos.map((f) => f.titulo)).toEqual([
      'Certidão de Tempo de Contribuição',
      'Contagem recíproca',
      'Compensação previdenciária',
      'Lei nº 9.796/1999 e suas alterações',
      'Decreto nº 10.188/2019 e suas alterações',
    ]);
  });

  it('conta 101 tópicos e subtópicos', () => {
    expect(contarTopicos(r)).toBe(101);
  });
});

describe('outros formatos', () => {
  it('aceita edital com "CONTEÚDO PROGRAMÁTICO" e disciplinas sem seção', () => {
    const r = interpretarEdital(
      'Regras gerais. 1 Inscrições abertas.\nCONTEÚDO PROGRAMÁTICO\nMATEMÁTICA: 1 Frações. 2 Porcentagem. 2.1 Juros simples.\nPORTUGUÊS: 1 Crase.',
    );
    expect(r.secoes).toHaveLength(1);
    expect(r.secoes[0].disciplinas.map((d) => d.nome)).toEqual(['Matemática', 'Português']);
    expect(r.secoes[0].disciplinas[0].topicos[1].filhos[0].titulo).toBe('Juros simples');
  });

  it('disciplina sem numeração vira um tópico e gera aviso', () => {
    const r = interpretarEdital('CONHECIMENTOS GERAIS\nATUALIDADES: Fatos relevantes de política e economia.');
    expect(r.secoes[0].disciplinas[0].topicos[0].titulo).toBe('Fatos relevantes de política e economia');
    expect(r.avisos[0]).toMatch(/não encontrei tópicos numerados/);
  });

  it('texto sem nada reconhecível gera aviso em vez de inventar conteúdo', () => {
    const r = interpretarEdital('documento qualquer sem estrutura');
    expect(r.avisos.join(' ')).toMatch(/Não encontrei o título/);
  });

  it('formata nomes de disciplinas', () => {
    expect(formatarTitulo('NOÇÕES DE DIREITO ADMINISTRATIVO')).toBe('Noções de Direito Administrativo');
    expect(formatarTitulo('RACIOCÍNIO LÓGICO-MATEMÁTICO')).toBe('Raciocínio Lógico-Matemático');
  });

  it('remove números de página', () => {
    expect(limparTexto('texto\n\f\n27\ncontinua')).toBe('texto\ncontinua');
  });
});

describe('extração de linhas do PDF', () => {
  const t = (str: string, x: number, y: number, width: number, hasEOL = false) => ({ str, transform: [10, 0, 0, 10, x, y], width, hasEOL });
  it('junta trechos colados e separa trechos distantes', () => {
    const linhas = trechosParaLinhas([
      t('CONSTITUCIONA', 0, 100, 80), t('L', 80, 100, 6), t(': 1 Direitos', 86, 100, 50, true),
      t('Linha', 0, 88, 25), t('dois', 30, 88, 20),
    ]);
    expect(linhas).toEqual(['CONSTITUCIONAL: 1 Direitos', 'Linha dois']);
  });
});
