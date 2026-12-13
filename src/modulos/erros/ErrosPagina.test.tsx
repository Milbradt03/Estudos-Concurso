import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { db, limparBanco } from '../../core/dados/db';
import { criarConcurso, garantirBancasPadrao, modeloInss2022 } from '../../core/dados/concursos';
import { adicionarDisciplina, adicionarTopico } from '../../core/dados/edital';
import { anotarErro, errarDeNovo } from '../../core/dados/erros';

let ids: { c: string; d: string; t: string };
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 13, 14, 0, 0));
  await limparBanco();
  await garantirBancasPadrao();
  localStorage.clear();
  const c = await criarConcurso(modeloInss2022());
  const d = await adicionarDisciplina(c.id, 'Conhecimentos Específicos', null);
  const t = await adicionarTopico(d.id, null, 'Carência');
  ids = { c: c.id, d: d.id, t: t.id };
});
afterEach(() => vi.useRealTimers());

describe('caderno de erros', () => {
  it('depois de lançar questões com erro, oferece anotar já com a matéria e o tópico', async () => {
    window.location.hash = '#/questoes';
    const u = userEvent.setup();
    render(<App />);
    await u.click((await screen.findAllByRole('button', { name: /Lançar questões/ })).at(-1)!);
    let dlg = await screen.findByRole('dialog');
    const [disc, topico] = within(dlg).getAllByRole('combobox');
    await u.selectOptions(disc, 'Conhecimentos Específicos');
    await u.selectOptions(topico, '1 Carência');
    await u.type(within(dlg).getByLabelText('Acertos'), '8');
    await u.type(within(dlg).getByLabelText('Erros'), '2');
    await u.click(within(dlg).getByRole('button', { name: 'Lançar' }));

    await u.click(await screen.findByRole('button', { name: /Anotar no caderno de erros/ }));
    dlg = await screen.findByRole('dialog', { name: 'Anotar no caderno de erros' });
    expect(within(dlg).getAllByRole('combobox')[1]).toHaveDisplayValue('1 Carência');
    await u.type(within(dlg).getByLabelText(/Afirmação/), 'Pensão por morte exige 12 contribuições');
    await u.click(within(dlg).getByRole('button', { name: 'Confundi com outra regra' }));
    await u.type(within(dlg).getByLabelText(/Regra certa/), 'Pensão por morte não tem carência');
    await u.click(within(dlg).getByRole('button', { name: 'Salvar e anotar outro' }));
    expect(await within(dlg).findByText(/1 erro anotado/)).toBeInTheDocument();
    expect(within(dlg).getByLabelText(/Afirmação/)).toHaveValue('');
    expect(within(dlg).getAllByRole('combobox')[1]).toHaveDisplayValue('1 Carência');

    await waitFor(async () => expect(await db.erros.count()).toBe(1));
    expect((await db.erros.toArray())[0]).toMatchObject({ topico_id: ids.t, motivo: 'confundiu', gabarito: 'errado', proxima_revisao: '2026-12-14' });
  });

  it('mostra o que reler, a prioridade de teoria e os tópicos com mais erros', async () => {
    const base = { concurso_id: ids.c, disciplina_id: ids.d, topico_id: ids.t, data: '2026-12-10', gabarito: 'errado' as const, motivo: 'nao_sabia' as const };
    const a = await anotarErro({ ...base, afirmacao: 'Auxílio-acidente exige carência', regra: 'Auxílio-acidente NÃO exige carência' });
    await anotarErro({ ...base, afirmacao: 'Salário-família exige carência', regra: 'Salário-família não tem carência' });
    await errarDeNovo(a.id, '2026-12-11');
    await errarDeNovo(a.id, '2026-12-12');

    window.location.hash = '#/erros';
    const u = userEvent.setup();
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Caderno de erros' })).toBeInTheDocument();
    const prioridade = (await screen.findByRole('heading', { name: /Prioridade de teoria/ })).parentElement!;
    expect(prioridade).toHaveTextContent('Auxílio-acidente NÃO exige carência');
    expect(prioridade).not.toHaveTextContent('Salário-família');
    expect(screen.getByRole('heading', { name: 'Tópicos com mais erros' }).parentElement).toHaveTextContent('4 erros');
    expect(await screen.findByLabelText('2 regras para reler')).toBeInTheDocument();

    const reler = screen.getByRole('heading', { name: 'Reler agora' }).parentElement!;
    await u.click(within(reler).getAllByRole('button', { name: /Lembrei/ })[0]);
    await waitFor(() => expect(screen.getByLabelText('1 regra para reler')).toBeInTheDocument());
  });
});
