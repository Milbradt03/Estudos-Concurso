import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { db, limparBanco } from '../../core/dados/db';
import { criarConcurso, garantirBancasPadrao, modeloInss2022 } from '../../core/dados/concursos';
import { adicionarDisciplina, adicionarTopico } from '../../core/dados/edital';

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
  vi.setSystemTime(new Date(2026, 11, 5, 14, 0, 0));
  await limparBanco();
  await garantirBancasPadrao();
  const c = await criarConcurso(modeloInss2022());
  const d = await adicionarDisciplina(c.id, 'Língua Portuguesa', null);
  await adicionarTopico(d.id, null, 'Morfologia');
  localStorage.clear();
  window.location.hash = '#/cronometro';
});
afterEach(() => vi.useRealTimers());

const avancar = async (min: number) => {
  await act(async () => { vi.setSystemTime(new Date(Date.now() + min * 60_000)); vi.advanceTimersByTime(1000); });
};

describe('cronômetro na interface', () => {
  it('exige o assunto, conta só o tempo efetivo e grava a sessão', async () => {
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<App />);
    await u.click(await screen.findByRole('button', { name: 'Iniciar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Selecione a disciplina.');

    const [disc, topico] = screen.getAllByRole('combobox').slice(-2);
    await u.selectOptions(disc, 'Língua Portuguesa');
    await u.click(screen.getByRole('button', { name: 'Iniciar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Selecione o tópico');
    await u.selectOptions(topico, '1 Morfologia');
    await u.click(screen.getByRole('button', { name: 'Iniciar' }));

    expect(await screen.findByRole('timer')).toHaveTextContent('00:00:00');
    await avancar(20);
    await waitFor(() => expect(screen.getByRole('timer')).toHaveTextContent('00:20:01'));
    await u.click(screen.getByRole('button', { name: 'Pausar' }));
    await screen.findByRole('button', { name: 'Continuar' });
    await avancar(15); // pausado: não conta
    await u.click(screen.getByRole('button', { name: 'Continuar' }));
    await avancar(10);
    await u.click(screen.getByRole('button', { name: 'Finalizar' }));
    const dialogo = await screen.findByRole('dialog');
    await u.click(within(dialogo).getByRole('button', { name: 'Salvar sessão' }));

    await waitFor(async () => {
      const s = (await db.sessoes_estudo.toArray())[0];
      expect(s.estado).toBe('concluida');
      expect(Math.round(s.duracao_efetiva_seg / 60)).toBe(30);
    });
    expect(await screen.findByText('Sessões de hoje')).toBeInTheDocument();
    expect(screen.getByText('Total:').parentElement).toHaveTextContent('30min');
  });
});
