import { describe, expect, it } from 'vitest';
import {
  aproveitamentoLiquido, ErroValidacao, percentualAcertos, pontuacaoLiquida, verificarMinimos,
} from './pontuacao';

const CEBRASPE = { acerto: 1, erro: -1, branco: 0 };
const SEM_DESCONTO = { acerto: 1, erro: 0, branco: 0 };

describe('pontuação líquida', () => {
  it('CEBRASPE: um erro anula um acerto', () => {
    expect(pontuacaoLiquida({ total: 120, acertos: 80, erros: 30, brancos: 10 }, CEBRASPE)).toBe(50);
  });
  it('banca sem desconto conta só acertos', () => {
    expect(pontuacaoLiquida({ total: 10, acertos: 6, erros: 4, brancos: 0 }, SEM_DESCONTO)).toBe(6);
  });
  it('pode ser negativa', () => {
    expect(pontuacaoLiquida({ total: 10, acertos: 2, erros: 8, brancos: 0 }, CEBRASPE)).toBe(-6);
  });
  it('rejeita soma inconsistente', () => {
    expect(() => pontuacaoLiquida({ total: 10, acertos: 5, erros: 5, brancos: 1 }, CEBRASPE)).toThrow(ErroValidacao);
  });
  it('rejeita negativos e frações', () => {
    expect(() => pontuacaoLiquida({ total: 1, acertos: -1, erros: 2, brancos: 0 }, CEBRASPE)).toThrow(ErroValidacao);
    expect(() => pontuacaoLiquida({ total: 1, acertos: 0.5, erros: 0.5, brancos: 0 }, CEBRASPE)).toThrow(ErroValidacao);
  });
});

describe('percentuais', () => {
  it('sem questões não há percentual (ausência de dados ≠ desempenho ruim)', () => {
    expect(percentualAcertos({ total: 0, acertos: 0, erros: 0, brancos: 0 })).toBeNull();
    expect(aproveitamentoLiquido({ total: 0, acertos: 0, erros: 0, brancos: 0 }, CEBRASPE)).toBeNull();
  });
  it('calcula acertos e aproveitamento líquido', () => {
    const r = { total: 40, acertos: 26, erros: 10, brancos: 4 };
    expect(percentualAcertos(r)).toBe(65);
    expect(aproveitamentoLiquido(r, CEBRASPE)).toBe(40);
  });
});

describe('mínimos do edital INSS 2022', () => {
  const provas = (p1: number, p2: number) => [
    { nome: 'P1', nota: p1, nota_minima: 10 },
    { nome: 'P2', nota: p2, nota_minima: 21 },
  ];
  it('aprova quando todos os mínimos são atingidos', () => {
    expect(verificarMinimos(provas(10, 26), 36).aprovado).toBe(true);
  });
  it('reprova por P1 abaixo de 10', () => {
    const v = verificarMinimos(provas(9, 40), 36);
    expect(v.aprovado).toBe(false);
    expect(v.motivos[0]).toContain('P1');
  });
  it('reprova pelo total mesmo com mínimos por prova atingidos', () => {
    const v = verificarMinimos(provas(10, 21), 36);
    expect(v.aprovado).toBe(false);
    expect(v.motivos[0]).toContain('Total');
  });
});
