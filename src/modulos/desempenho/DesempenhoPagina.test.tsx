import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { db, limparBanco } from '../../core/dados/db';
import { criarConcurso, garantirBancasPadrao, modeloInss2022 } from '../../core/dados/concursos';
import { adicionarDisciplina, adicionarTopico, alterarStatus } from '../../core/dados/edital';

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 5, 14, 0, 0));
  await limparBanco();
  await garantirBancasPadrao();
  localStorage.clear();
  const c = await criarConcurso(modeloInss2022());
  const d = await adicionarDisciplina(c.id, 'Direito Administrativo', null);
  const t = await adicionarTopico(d.id, null, 'Atos administrativos');
  await adicionarTopico(d.id, null, 'Licitações');
  await alterarStatus(t.id, 'em_andamento');
});
afterEach(() => vi.useRealTimers());

describe('aba Desempenho', () => {
  it('lista o que estudar agora com o motivo e a incidência sem dados', async () => {
    window.location.hash = '#/desempenho';
    render(<App />);
    expect(await screen.findByText('Estudo começado e ainda não concluído · Incidência: sem provas classificadas')).toBeInTheDocument();
    expect(screen.getByText('Ainda não estudado · Incidência: sem provas classificadas')).toBeInTheDocument();
  });

  it('cadastra prova anterior, classifica itens e mostra contagem com dados insuficientes', async () => {
    window.location.hash = '#/desempenho?aba=incidencia';
    const u = userEvent.setup();
    render(<App />);
    await u.click(await screen.findByRole('button', { name: /Cadastrar prova/ }));
    const dlg = await screen.findByRole('dialog');
    await u.type(within(dlg).getByLabelText('Órgão'), 'INSS');
    await u.type(within(dlg).getByLabelText(/Link da fonte/), 'https://exemplo.org/inss2022.pdf');
    await u.click(within(dlg).getByRole('button', { name: 'Salvar' }));
    const campo = await screen.findByLabelText('Itens de 2 Licitações');
    await u.type(campo, '5');
    fireEvent.blur(campo);
    await waitFor(async () => expect((await db.incidencia_itens.toArray())[0]?.qtd_itens).toBe(5));
    expect(await screen.findByText('5 de 120 itens classificados')).toBeInTheDocument();
    expect(screen.getAllByText('dados insuficientes').length).toBeGreaterThan(0);
  });

  it('índice mostra dados insuficientes sem registros', async () => {
    window.location.hash = '#/desempenho?aba=indice';
    render(<App />);
    expect(await screen.findByText('Dados insuficientes')).toBeInTheDocument();
  });
});
