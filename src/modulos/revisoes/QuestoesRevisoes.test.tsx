import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { db, limparBanco } from '../../core/dados/db';
import { criarConcurso, garantirBancasPadrao, modeloInss2022 } from '../../core/dados/concursos';
import { adicionarDisciplina, adicionarTopico } from '../../core/dados/edital';
import { lancarSessaoManual } from '../../core/dados/sessoes';

let ids: { c: string; d: string; t: string };

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 5, 14, 0, 0));
  await limparBanco();
  await garantirBancasPadrao();
  localStorage.clear();
  const c = await criarConcurso(modeloInss2022());
  const d = await adicionarDisciplina(c.id, 'Direito Administrativo', null);
  const t = await adicionarTopico(d.id, null, 'Atos administrativos');
  ids = { c: c.id, d: d.id, t: t.id };
});
afterEach(() => vi.useRealTimers());

describe('aba Questões', () => {
  it('lança questões, mostra o total calculado e o aviso de poucos dados', async () => {
    window.location.hash = '#/questoes';
    const u = userEvent.setup();
    render(<App />);
    await u.click((await screen.findAllByRole('button', { name: /Lançar questões/ })).at(-1)!);
    const dialogo = await screen.findByRole('dialog');
    const [disc, topico] = within(dialogo).getAllByRole('combobox');
    await u.selectOptions(disc, 'Direito Administrativo');
    await u.selectOptions(topico, '1 Atos administrativos');
    await u.type(within(dialogo).getByLabelText('Acertos'), '6');
    await u.type(within(dialogo).getByLabelText('Erros'), '3');
    await u.type(within(dialogo).getByLabelText('Em branco'), '1');
    expect(within(dialogo).getByLabelText('Total de questões')).toHaveTextContent('10');
    await u.click(within(dialogo).getByRole('button', { name: 'Lançar' }));

    await waitFor(async () => expect((await db.lancamentos_questoes.toArray())[0]?.total).toBe(10));
    // CEBRASPE: (6 − 3) / 10 = 30% líquido; 60% de acertos
    expect(await screen.findByText('Aproveitamento líquido')).toBeInTheDocument();
    expect(screen.getByText('Aproveitamento líquido').parentElement).toHaveTextContent('30%');
    expect(screen.getByText('Acertos', { selector: 'p' }).parentElement).toHaveTextContent('60%');
  });
});

describe('aba Revisões', () => {
  it('lista a revisão atrasada e conclui com questões, que entram na aba Questões', async () => {
    await lancarSessaoManual({ concurso_id: ids.c, disciplina_id: ids.d, topico_id: ids.t, data: '2026-11-27', hora_inicio: '09:00', hora_fim: '10:00', minutos_efetivos: null, observacao: '' });
    window.location.hash = '#/revisoes';
    const u = userEvent.setup();
    render(<App />);
    expect(await screen.findByText('1 dia de atraso')).toBeInTheDocument();
    await u.click(screen.getAllByRole('button', { name: 'Concluir' })[0]);
    const dialogo = await screen.findByRole('dialog');
    await u.type(within(dialogo).getByLabelText('Acertos'), '8');
    await u.type(within(dialogo).getByLabelText('Erros'), '2');
    await u.click(within(dialogo).getByRole('button', { name: 'Concluir revisão' }));

    await waitFor(async () => {
      const r = (await db.revisoes.toArray()).find((x) => x.numero === 1)!;
      expect(r.status).toBe('concluida');
      expect(r.desempenho_pct).toBe(80);
    });
    expect((await db.lancamentos_questoes.toArray())[0].origem).toBe('Revisão 1');
    expect((await db.topicos.get(ids.t))?.status).toBe('revisado');
    expect(await screen.findByText('Histórico de revisões')).toBeInTheDocument();
    expect(screen.getByText('1 d')).toBeInTheDocument();
  });
});
