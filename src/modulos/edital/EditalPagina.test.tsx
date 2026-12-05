import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { db, limparBanco } from '../../core/dados/db';
import { criarConcurso, garantirBancasPadrao, modeloInss2022 } from '../../core/dados/concursos';

const TEXTO = `14.2.2 CONHECIMENTOS BÁSICOS
LÍNGUA PORTUGUESA: 1 Compreensão e interpretação de textos. 2 Tipologia textual.
NOÇÕES DE INFORMÁTICA: 1 Conceitos de Internet e intranet.
14.2.3 CONHECIMENTOS ESPECÍFICOS
1 Seguridade Social. 1.1 Origem e evolução legislativa no Brasil. 1.2 Conceituação. 2 Legislação Previdenciária.`;

beforeEach(async () => {
  await limparBanco();
  await garantirBancasPadrao();
  await criarConcurso(modeloInss2022());
  localStorage.clear();
});

describe('importação e edital verticalizado', () => {
  it('importa por texto colado, permite corrigir e grava no banco', async () => {
    const u = userEvent.setup();
    window.location.hash = '#/edital/importar';
    render(<App />);
    await u.click(await screen.findByLabelText('Texto do conteúdo programático'));
    await u.paste(TEXTO);
    await u.click(screen.getByRole('button', { name: 'Interpretar texto' }));

    expect(await screen.findByText(/Encontrei/)).toHaveTextContent('Encontrei 3 disciplinas e 7 tópicos');
    // Correção manual: renomeia a disciplina e remove um tópico.
    const nomes = screen.getAllByLabelText('Nome da disciplina');
    await u.clear(nomes[2]);
    await u.type(nomes[2], 'Direito Previdenciário');
    await u.click(screen.getAllByRole('button', { name: 'Remover tópico' })[0]);
    await u.click(screen.getByRole('button', { name: 'Salvar 3 disciplinas e 6 tópicos' }));

    expect(await screen.findByRole('heading', { name: 'Edital verticalizado' })).toBeInTheDocument();
    const disciplinas = (await db.disciplinas.toArray()).sort((a, b) => a.ordem - b.ordem);
    expect(disciplinas.map((d) => d.nome)).toEqual(['Língua Portuguesa', 'Noções de Informática', 'Direito Previdenciário']);
    const provas = (await db.provas_config.toArray()).sort((a, b) => a.ordem - b.ordem);
    expect(disciplinas[2].prova_config_id).toBe(provas[1].id);
    expect(await db.topicos.count()).toBe(6);
  });

  it('marca assunto como concluído, atualiza o percentual e filtra pela pesquisa', async () => {
    const u = userEvent.setup();
    window.location.hash = '#/edital/importar';
    render(<App />);
    await u.click(await screen.findByLabelText('Texto do conteúdo programático'));
    await u.paste(TEXTO);
    await u.click(screen.getByRole('button', { name: 'Interpretar texto' }));
    await u.click(await screen.findByRole('button', { name: /^Salvar/ }));

    await u.click(await screen.findByRole('button', { name: 'Expandir tudo' }));
    // Folhas: LP 1, LP 2, Info 1, 1.1, 1.2 e 2 → 6; uma concluída = 17%
    await u.click(screen.getByLabelText('Marcar 1.1 como concluído'));
    await waitFor(() => expect(screen.getByRole('progressbar', { name: 'Conclusão do edital' })).toHaveAttribute('aria-valuenow', '17'));
    const t = (await db.topicos.toArray()).find((x) => x.codigo === '1.1');
    expect(t?.status).toBe('estudado');

    await u.selectOptions(screen.getAllByLabelText('Situação de 2', { exact: true }).at(-1)!, 'dominado');
    await waitFor(async () => expect((await db.topicos.toArray()).filter((x) => x.codigo === '2').some((x) => x.status === 'dominado')).toBe(true));

    await u.type(screen.getByLabelText('Pesquisar assunto'), 'conceituacao');
    await waitFor(() => expect(screen.queryByText('Tipologia textual')).not.toBeInTheDocument());
    expect(screen.getByText('Conceituação')).toBeInTheDocument();
    expect(screen.getByText('Seguridade Social')).toBeInTheDocument(); // ancestral continua visível
  });

  it('adiciona tópico manualmente', async () => {
    const u = userEvent.setup();
    window.location.hash = '#/edital';
    render(<App />);
    await u.click(await screen.findByRole('button', { name: 'Disciplina' }));
    let dialogo = await screen.findByRole('dialog');
    await u.type(within(dialogo).getByLabelText('Nome'), 'Atualidades');
    await u.click(within(dialogo).getByRole('button', { name: 'Adicionar' }));
    await u.click(await screen.findByRole('button', { name: 'Adicionar tópico em Atualidades' }));
    dialogo = await screen.findByRole('dialog');
    await u.type(within(dialogo).getByLabelText('Assunto'), 'Reforma da Previdência');
    await u.click(within(dialogo).getByRole('button', { name: 'Adicionar' }));
    expect(await screen.findByText('Reforma da Previdência')).toBeInTheDocument();
    expect((await db.topicos.toArray())[0]).toMatchObject({ codigo: '1', origem: 'manual' });
  });
});
