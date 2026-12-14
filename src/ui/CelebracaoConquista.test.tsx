import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { limparBanco } from '../core/dados/db';
import { criarConcurso, garantirBancasPadrao, modeloInss2022 } from '../core/dados/concursos';
import { adicionarDisciplina } from '../core/dados/edital';
import { lancarSessaoManual } from '../core/dados/sessoes';

let ids: { c: string; d: string };
const sessao = (data: string) => lancarSessaoManual({ concurso_id: ids.c, disciplina_id: ids.d, topico_id: null, data, hora_inicio: '09:00', hora_fim: '10:00', minutos_efetivos: null, observacao: '' });

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 14, 12, 0, 0));
  await limparBanco();
  await garantirBancasPadrao();
  localStorage.clear();
  const c = await criarConcurso(modeloInss2022());
  const d = await adicionarDisciplina(c.id, 'Língua Portuguesa', null);
  ids = { c: c.id, d: d.id };
});
afterEach(() => vi.useRealTimers());

describe('animação de conquista', () => {
  it('não comemora conquistas antigas ao abrir, e comemora a nova no momento em que acontece', async () => {
    await sessao('2026-12-13');
    window.location.hash = '#/horas';
    const u = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { name: 'Horas estudadas' });
    await waitFor(() => expect(localStorage.getItem(`conquistas_vistas:${ids.c}`)).toContain('primeira-sessao'));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();

    // mais 2 dias seguidos: 3 dias seguidos de estudo
    await act(async () => { await sessao('2026-12-12'); await sessao('2026-12-14'); });
    const dlg = await screen.findByRole('alertdialog', { name: '3 dias seguidos' });
    expect(dlg).toHaveTextContent('Conquista desbloqueada!');
    await u.click(screen.getByRole('button', { name: 'Continuar' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  });
});
