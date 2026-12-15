import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { db, limparBanco } from '../../core/dados/db';
import { criarConcurso, garantirBancasPadrao, modeloInss2022 } from '../../core/dados/concursos';
import { adicionarDisciplina } from '../../core/dados/edital';

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 6, 8, 0, 0));
  await limparBanco();
  await garantirBancasPadrao();
  localStorage.clear();
  const c = await criarConcurso(modeloInss2022());
  for (const n of ['Língua Portuguesa', 'Ética no Serviço Público', 'Noções de Direito Constitucional', 'Noções de Direito Administrativo', 'Noções de Informática', 'Raciocínio Lógico-Matemático', 'Conhecimentos Específicos']) {
    await adicionarDisciplina(c.id, n, null);
  }
});
afterEach(() => vi.useRealTimers());

describe('página do ciclo', () => {
  it('cria o ciclo sugerido, mostra onde parou e avança', async () => {
    window.location.hash = '#/ciclo';
    const u = userEvent.setup();
    render(<App />);
    await u.click(await screen.findByRole('button', { name: 'Usar o ciclo sugerido' }));
    expect(await screen.findByText('Bloco 1 de 15 · volta 1')).toBeInTheDocument();
    const atual = screen.getByRole('listitem', { current: 'step' });
    expect(atual).toHaveTextContent('Conhecimentos Específicos');
    expect(screen.getByText(/Depois:/)).toHaveTextContent('Língua Portuguesa (1h30)');

    await u.click(screen.getByRole('button', { name: /Pular para o próximo/ }));
    expect(await screen.findByText('Bloco 2 de 15 · volta 1')).toBeInTheDocument();
    expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('Língua Portuguesa');

    await u.click(screen.getByRole('button', { name: 'Lançar tempo sem cronômetro' }));
    const dlg = await screen.findByRole('dialog');
    await u.type(within(dlg).getByLabelText(/Tempo/), '01:30');
    expect(within(dlg).getByText('Lançar 1h30 (90 min)')).toBeInTheDocument();
    await u.click(within(dlg).getByRole('button', { name: 'Lançar' }));
    expect(await screen.findByText('Bloco cumprido: pode avançar')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Concluir e ir para o próximo/ })).toBeInTheDocument();
    await waitFor(async () => expect((await db.ciclos.toArray())[0].ajuste_seg).toBe(5400));
  });

  it('painel mostra o bloco atual', async () => {
    window.location.hash = '#/ciclo';
    const u = userEvent.setup();
    const { unmount } = render(<App />);
    await u.click(await screen.findByRole('button', { name: 'Usar o ciclo sugerido' }));
    await screen.findByText('Bloco 1 de 15 · volta 1');
    unmount();
    window.location.hash = '#/';
    render(<App />);
    expect(await screen.findByText('Ciclo de estudos: onde você parou')).toBeInTheDocument();
    expect(screen.getByText('Bloco 1 de 15 · volta 1')).toBeInTheDocument();
  });

  it('troca um ciclo antigo pela distribuição da prova, com confirmação', async () => {
    const c = (await db.concursos.toArray())[0];
    const ds = await db.disciplinas.toArray();
    const rlm = ds.find((d) => d.nome.startsWith('Racioc'))!;
    await (await import('../../core/dados/ciclo')).salvarCiclo(c.id, [{ id: 'a', disciplina_id: rlm.id, minutos: 180, observacao: '' }]);
    window.location.hash = '#/ciclo';
    const u = userEvent.setup();
    render(<App />);
    expect(await screen.findByText('Distribuição pela última prova (INSS 2022)')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Aplicar nova distribuição' }));
    const dlg = await screen.findByRole('dialog');
    await u.click(within(dlg).getByRole('button', { name: 'Aplicar' }));
    expect(await screen.findByText('Bloco 1 de 15 · volta 1')).toBeInTheDocument();
    expect(screen.getByText('Seu ciclo já segue esta distribuição.')).toBeInTheDocument();
  });
  it('pergunta tópico e observação antes de iniciar o cronômetro pelo ciclo', async () => {
    window.location.hash = '#/ciclo';
    const u = userEvent.setup();
    render(<App />);
    await u.click(await screen.findByRole('button', { name: 'Usar o ciclo sugerido' }));
    await u.click(await screen.findByRole('button', { name: /Iniciar cronômetro/ }));
    const dlg = await screen.findByRole('dialog');
    const disc = within(dlg).getByLabelText(/Disciplina/) as HTMLSelectElement;
    expect(disc.selectedOptions[0].textContent).toBe('Conhecimentos Específicos');
    await u.selectOptions(disc, within(dlg).getByRole('option', { name: 'Língua Portuguesa' }));
    expect(within(dlg).getByText(/não no ciclo/)).toBeInTheDocument();
    await u.selectOptions(disc, within(dlg).getByRole('option', { name: 'Conhecimentos Específicos' }));
    await u.type(within(dlg).getByLabelText(/Observação/), 'Lei 8.213');
    await u.click(within(dlg).getByRole('button', { name: 'Iniciar' }));
    await waitFor(() => expect(window.location.hash).toBe('#/cronometro'));
    const s = (await db.sessoes_estudo.toArray())[0];
    const esp = (await db.disciplinas.toArray()).find((d) => d.nome === 'Conhecimentos Específicos')!;
    expect(s).toMatchObject({ disciplina_id: esp.id, observacao: 'Lei 8.213', estado: 'em_andamento' });
  });
});
