import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { db, limparBanco } from '../../core/dados/db';
import { criarConcurso, garantirBancasPadrao, modeloInss2022 } from '../../core/dados/concursos';
import { adicionarDisciplina } from '../../core/dados/edital';
import { ativos } from '../../core/dados/repositorio';

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 5, 14, 0, 0));
  await limparBanco();
  await garantirBancasPadrao();
  localStorage.clear();
  const c = await criarConcurso(modeloInss2022());
  const provas = ativos(await db.provas_config.where('concurso_id').equals(c.id).toArray()).sort((a, b) => a.ordem - b.ordem);
  await adicionarDisciplina(c.id, 'Língua Portuguesa', provas[0].id);
  await adicionarDisciplina(c.id, 'Seguridade Social', provas[1].id);
});
afterEach(() => vi.useRealTimers());

describe('aba Simulados', () => {
  it('agenda, registra o resultado e mostra a nota líquida', async () => {
    window.location.hash = '#/simulados';
    const u = userEvent.setup();
    render(<App />);
    await u.click((await screen.findAllByRole('button', { name: /Agendar simulado/ }))[0]);
    let dlg = await screen.findByRole('dialog');
    await u.click(within(dlg).getByRole('button', { name: 'Agendar' }));
    await u.click(await screen.findByRole('button', { name: /Resultado/ }));
    dlg = await screen.findByRole('dialog');
    await u.type(within(dlg).getByLabelText('Língua Portuguesa: certos'), '30');
    await u.type(within(dlg).getByLabelText('Língua Portuguesa: errados'), '15');
    await u.type(within(dlg).getByLabelText('Seguridade Social: certos'), '50');
    await u.type(within(dlg).getByLabelText('Seguridade Social: errados'), '10');
    expect(within(dlg).getByLabelText('Nota líquida total')).toHaveTextContent('55');
    await u.click(within(dlg).getByRole('button', { name: 'Salvar resultado' }));
    await waitFor(async () => expect((await db.simulados.toArray())[0].status).toBe('realizado'));
    expect(await screen.findByText('Resultados')).toBeInTheDocument();
    // 45 + 60 itens ≠ 50 + 70: mínimos não se aplicam
    expect(await screen.findByText('não se aplica')).toBeInTheDocument();
  });
});

describe('aba Diário', () => {
  it('cria anotação e encontra pela busca sem acento', async () => {
    window.location.hash = '#/diario';
    const u = userEvent.setup();
    render(<App />);
    await u.click((await screen.findAllByRole('button', { name: /Nova anotação|Escrever a primeira/ }))[0]);
    const dlg = await screen.findByRole('dialog');
    await u.selectOptions(within(dlg).getByLabelText('Tipo'), 'dificil');
    await u.type(within(dlg).getByLabelText('Anotação'), 'Regência e crase');
    await u.click(within(dlg).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Regência e crase', { selector: 'p' })).toBeInTheDocument();
    await u.type(screen.getByLabelText('Buscar no diário'), 'regencia');
    expect(screen.getByText('1 de 1 anotações')).toBeInTheDocument();
    await u.clear(screen.getByLabelText('Buscar no diário'));
    await u.type(screen.getByLabelText('Buscar no diário'), 'xyz');
    expect(screen.getByText('Nenhuma anotação com esses filtros.')).toBeInTheDocument();
  });
});
