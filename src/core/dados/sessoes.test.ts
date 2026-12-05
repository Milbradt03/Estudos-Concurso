import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, limparBanco } from './db';
import { criarConcurso, garantirBancasPadrao, modeloInss2022 } from './concursos';
import { adicionarDisciplina, adicionarTopico } from './edital';
import {
  continuarSessao, corrigirSessao, descartarSessao, ErroSessao, finalizarSessao, iniciarSessao, lancarSessaoManual, pausarSessao,
  paraFormulario, sessaoAberta,
} from './sessoes';

let alvo: { concurso_id: string; disciplina_id: string; topico_id: string };

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 5, 14, 0, 0));
  await limparBanco();
  await garantirBancasPadrao();
  const c = await criarConcurso(modeloInss2022());
  const d = await adicionarDisciplina(c.id, 'Língua Portuguesa', null);
  const t = await adicionarTopico(d.id, null, 'Morfologia');
  alvo = { concurso_id: c.id, disciplina_id: d.id, topico_id: t.id };
});
afterEach(() => vi.useRealTimers());

const avancar = (min: number) => vi.setSystemTime(new Date(Date.now() + min * 60_000));

describe('cronômetro gravado no banco', () => {
  it('fluxo completo: pausa não conta e o tópico passa a "em andamento"', async () => {
    const s = await iniciarSessao(alvo);
    avancar(25);
    await pausarSessao(s.id);
    avancar(10);
    await continuarSessao(s.id);
    avancar(20);
    const final = await finalizarSessao(s.id, 'Revisei classes de palavras');
    expect(final.duracao_efetiva_seg).toBe(45 * 60);
    expect(final.estado).toBe('concluida');
    expect(final.observacao).toBe('Revisei classes de palavras');
    expect((await db.topicos.get(alvo.topico_id))?.status).toBe('em_andamento');
    expect(await db.sessoes_evento.where('sessao_id').equals(s.id).count()).toBe(4);
    expect(await sessaoAberta()).toBeNull();
  });

  it('recupera a sessão aberta (ex.: após fechar o navegador)', async () => {
    const s = await iniciarSessao(alvo);
    expect((await sessaoAberta())?.id).toBe(s.id);
  });

  it('impede duas sessões ao mesmo tempo', async () => {
    await iniciarSessao(alvo);
    await expect(iniciarSessao(alvo)).rejects.toThrow(ErroSessao);
  });

  it('descartar não conta horas', async () => {
    const s = await iniciarSessao(alvo);
    avancar(30);
    await descartarSessao(s.id);
    expect((await db.sessoes_estudo.get(s.id))?.estado).toBe('descartada');
    expect(await sessaoAberta()).toBeNull();
    await expect(finalizarSessao(s.id)).rejects.toThrow(ErroSessao);
  });

  it('exige disciplina do mesmo concurso', async () => {
    await expect(iniciarSessao({ ...alvo, disciplina_id: 'x' })).rejects.toThrow('Selecione uma disciplina');
  });
});

describe('lançamento e correção manual', () => {
  const manual = () => ({ ...alvo, data: '2026-12-04', hora_inicio: '19:00', hora_fim: '20:30', minutos_efetivos: null, observacao: '' });

  it('lança sessão manual usando o intervalo', async () => {
    const s = await lancarSessaoManual(manual());
    expect(s.duracao_efetiva_seg).toBe(90 * 60);
    expect(s.origem).toBe('manual');
  });

  it('desconta pausas pelo tempo efetivo e valida limites', async () => {
    expect((await lancarSessaoManual({ ...manual(), minutos_efetivos: 70 })).duracao_efetiva_seg).toBe(70 * 60);
    await expect(lancarSessaoManual({ ...manual(), minutos_efetivos: 120 })).rejects.toThrow('não pode ser maior');
    await expect(lancarSessaoManual({ ...manual(), data: '2026-12-06' })).rejects.toThrow('futuro');
  });

  it('aceita sessão que passa da meia-noite', async () => {
    const s = await lancarSessaoManual({ ...manual(), hora_inicio: '23:30', hora_fim: '00:15' });
    expect(s.duracao_efetiva_seg).toBe(45 * 60);
  });

  it('corrige uma sessão do cronômetro e mantém histórico', async () => {
    const s = await iniciarSessao(alvo);
    avancar(60);
    await finalizarSessao(s.id);
    const form = paraFormulario((await db.sessoes_estudo.get(s.id))!);
    expect(form.hora_inicio).toBe('14:00');
    expect(form.hora_fim).toBe('15:00');
    await corrigirSessao(s.id, { ...form, minutos_efetivos: 50 });
    expect((await db.sessoes_estudo.get(s.id))?.duracao_efetiva_seg).toBe(50 * 60);
    const log = await db.auditoria.where('registro_id').equals(s.id).toArray();
    expect(log.length).toBeGreaterThanOrEqual(3);
  });
});
