import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { db, limparBanco } from './core/dados/db';

beforeEach(async () => {
  await limparBanco();
  window.location.hash = '#/concursos';
  document.documentElement.classList.add('dark');
  localStorage.clear();
});

describe('fluxo de concursos na interface', () => {
  it('cadastra o INSS pelo modelo, seleciona e grava no banco', async () => {
    const u = userEvent.setup();
    render(<App />);
    await u.click(await screen.findByRole('button', { name: 'Novo concurso' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Novo concurso' });
    await u.click(within(dialogo).getByRole('button', { name: /Preencher com as regras do edital de 2022/ }));
    expect(within(dialogo).getByLabelText('Itens da prova 2')).toHaveValue(70);
    await u.click(within(dialogo).getByRole('button', { name: 'Cadastrar concurso' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByRole('heading', { name: 'INSS' })).toBeInTheDocument();
    expect(screen.getByText('Selecionado')).toBeInTheDocument();
    const concursos = await db.concursos.toArray();
    expect(concursos).toHaveLength(1);
    expect(concursos[0].cargo).toBe('Técnico do Seguro Social');
    // O seletor do topo mostra o concurso ativo.
    expect(screen.getByLabelText('Concurso selecionado')).toHaveDisplayValue('INSS – Técnico do Seguro Social');
  });

  it('mostra erro de validação sem fechar o formulário', async () => {
    const u = userEvent.setup();
    render(<App />);
    await u.click(await screen.findByRole('button', { name: 'Novo concurso' }));
    const dialogo = await screen.findByRole('dialog');
    await u.click(within(dialogo).getByRole('button', { name: 'Cadastrar concurso' }));
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('Informe o nome do concurso.');
    expect(await db.concursos.count()).toBe(0);
  });

  it('alterna o tema e lembra a escolha', async () => {
    const u = userEvent.setup();
    render(<App />);
    await u.click(await screen.findByRole('button', { name: 'Usar tema claro' }));
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(localStorage.getItem('tema')).toBe('claro');
    await u.click(screen.getByRole('button', { name: 'Usar tema escuro' }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('todas as abas do menu estão implementadas', async () => {
    window.location.hash = '#/desempenho';
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Desempenho' })).toBeInTheDocument();
    expect(screen.queryByText(/Disponível na etapa/)).not.toBeInTheDocument();
    expect(screen.getAllByRole('link').length).toBeGreaterThanOrEqual(12);
  });
});
