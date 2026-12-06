import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { db, limparBanco } from '../../core/dados/db';
import { criarConcurso, garantirBancasPadrao, modeloInss2022 } from '../../core/dados/concursos';
import { adicionarDisciplina, adicionarTopico } from '../../core/dados/edital';
import { lancarSessaoManual } from '../../core/dados/sessoes';
import { lancarQuestoes } from '../../core/dados/questoes';

let discId = '';
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 5, 14, 0, 0));
  await limparBanco();
  await garantirBancasPadrao();
  localStorage.clear();
  const c = await criarConcurso(modeloInss2022());
  const d = await adicionarDisciplina(c.id, 'Direito Administrativo', null);
  await adicionarDisciplina(c.id, 'Língua Portuguesa', null);
  await adicionarTopico(d.id, null, 'Atos administrativos');
  discId = d.id;
  for (const data of ['2026-12-03', '2026-12-04']) {
    await lancarSessaoManual({ concurso_id: c.id, disciplina_id: d.id, topico_id: null, data, hora_inicio: '08:00', hora_fim: '09:30', minutos_efetivos: null, observacao: '' });
  }
  await lancarQuestoes({ concurso_id: c.id, disciplina_id: d.id, topico_id: null, banca: 'CEBRASPE', origem: '', data: '2026-12-04', acertos: 6, erros: 4, brancos: 0, observacao: '' });
});
afterEach(() => vi.useRealTimers());

describe('Painel', () => {
  it('mostra sequência, controle por disciplina, resumo da semana e conquistas com dados reais', async () => {
    window.location.hash = '#/';
    render(<App />);
    expect(await screen.findByText('2 dias')).toBeInTheDocument();
    expect(screen.getByText('estude hoje para manter')).toBeInTheDocument();

    const tabela = screen.getByText('Controle por disciplina').closest('div.rounded-xl') as HTMLElement;
    const linha = within(tabela).getByText('Direito Administrativo').closest('tr')!;
    expect(within(linha).getByText('3h00')).toBeInTheDocument();
    expect(within(linha).getByText('60%')).toBeInTheDocument();
    expect(within(within(tabela).getByText('Língua Portuguesa').closest('tr')!).getByText('sem estudo')).toBeInTheDocument();

    const resumo = screen.getByText('Resumo da semana').closest('div.rounded-xl') as HTMLElement;
    expect(within(resumo).getByText('Total da semana').closest('tr')).toHaveTextContent('03:00:00');

    const conquistas = screen.getByText('Conquistas').closest('div.rounded-xl') as HTMLElement;
    expect(within(conquistas).getByText(/^\d+ de 21$/)).toHaveTextContent('1 de 21');
    expect(within(conquistas).getByTitle(/Registrar a primeira sessão de estudo · conquistada/)).toBeInTheDocument();
  });

  it('inicia o cronômetro rápido pela disciplina e registra estudo manual', async () => {
    window.location.hash = '#/';
    const u = userEvent.setup();
    render(<App />);
    const sel = await screen.findByLabelText('Disciplina do cronômetro');
    await within(sel).findByText('Direito Administrativo');
    await u.selectOptions(sel, discId);
    await u.click(screen.getByRole('button', { name: /Iniciar/ }));
    await waitFor(async () => expect((await db.sessoes_estudo.toArray()).some((s) => s.estado === 'em_andamento')).toBe(true));
    expect(await screen.findByRole('button', { name: /Finalizar/ })).toBeInTheDocument();

    await u.click(screen.getByRole('button', { name: /Registrar estudo/ }));
    expect(await screen.findByRole('dialog', { name: 'Registrar estudo' })).toBeInTheDocument();
  });
});
