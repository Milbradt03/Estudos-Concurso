import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { limparBanco } from '../../core/dados/db';
import { criarConcurso, garantirBancasPadrao, modeloInss2022 } from '../../core/dados/concursos';
import { adicionarDisciplina, adicionarTopico } from '../../core/dados/edital';

beforeEach(async () => {
  await limparBanco();
  await garantirBancasPadrao();
  localStorage.clear();
  const c = await criarConcurso(modeloInss2022());
  const d = await adicionarDisciplina(c.id, 'Língua Portuguesa', null);
  await adicionarTopico(d.id, null, 'Compreensão e interpretação de textos');
  await adicionarTopico(d.id, null, 'Ortografia oficial');
  await adicionarTopico(d.id, null, 'Redação de correspondências oficiais');
  await adicionarTopico(d.id, null, 'Pontuação');
});

describe('incidência da Cebraspe no edital', () => {
  it('mostra porcentagem e faixa por tópico, com a fonte', async () => {
    window.location.hash = '#/edital';
    const u = userEvent.setup();
    render(<App />);
    await u.click(await screen.findByRole('button', { name: 'Expandir tudo' }));
    expect(await screen.findByText(/Muito cobrado · 37,2%/)).toBeInTheDocument();
    expect(screen.getByText(/Médio · 6,1%/)).toBeInTheDocument(); // único tópico com ortografia/acentuação/crase
    expect(screen.getByText('Incidência: sem dado na fonte')).toBeInTheDocument();

    await u.click(screen.getByRole('button', { name: 'Incidência dos assuntos de Língua Portuguesa' }));
    const dlg = await screen.findByRole('dialog');
    expect(within(dlg).getByRole('link', { name: /Estratégia Concursos/ })).toHaveAttribute('href', expect.stringContaining('estrategia.com'));
    expect(within(dlg).getByText(/743 questões/)).toBeInTheDocument();
    expect(within(dlg).getByText('Reescrita de frases').closest('tr')).toHaveTextContent('sem tópico próprio');
  });

  it('ordena os tópicos de uma disciplina do mais cobrado ao menos cobrado', async () => {
    window.location.hash = '#/edital';
    const u = userEvent.setup();
    render(<App />);
    await u.click(await screen.findByRole('button', { name: 'Expandir tudo' }));
    await screen.findByText(/Muito cobrado · 37,2%/);
    const ordemTitulos = () => screen.getAllByText(/^(Compreensão e interpretação de textos|Ortografia oficial|Redação de correspondências oficiais|Pontuação)$/).map((e) => e.textContent!.replace(/^\d+|\(manual\)$/g, ''));
    // padrão: ordem do edital (sequência de cadastro)
    expect(ordemTitulos()).toEqual(['Compreensão e interpretação de textos', 'Ortografia oficial', 'Redação de correspondências oficiais', 'Pontuação']);
    const grupo = screen.getByRole('group', { name: 'Ordem dos tópicos de Língua Portuguesa' });
    await u.click(within(grupo).getByRole('button', { name: 'Mais cobrados primeiro' }));
    expect(within(grupo).getByRole('button', { name: 'Mais cobrados primeiro' })).toHaveAttribute('aria-pressed', 'true');
    expect(ordemTitulos()).toEqual(['Compreensão e interpretação de textos', 'Pontuação', 'Ortografia oficial', 'Redação de correspondências oficiais']);
    await u.click(within(grupo).getByRole('button', { name: 'Ordem do edital' }));
    expect(within(grupo).getByRole('button', { name: 'Ordem do edital' })).toHaveAttribute('aria-pressed', 'true');
    expect(ordemTitulos()).toEqual(['Compreensão e interpretação de textos', 'Ortografia oficial', 'Redação de correspondências oficiais', 'Pontuação']);
  });
});
