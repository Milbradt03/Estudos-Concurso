import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, limparBanco } from '../dados/db';
import { criarConcurso, garantirBancasPadrao, modeloInss2022 } from '../dados/concursos';
import { adicionarDisciplina, editarDisciplina, salvarConteudoProgramatico } from '../dados/edital';
import { sincronizar } from './motor';
import { ServidorMemoria } from './servidorMemoria';

let s: ServidorMemoria;
const U = 'usuario-1';
const avancar = (min: number) => vi.setSystemTime(new Date(Date.now() + min * 60_000));

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 5, 14, 0, 0));
  await limparBanco();
  await garantirBancasPadrao();
  s = new ServidorMemoria();
});
afterEach(() => vi.useRealTimers());

describe('sincronização', () => {
  it('primeiro ciclo envia tudo; o seguinte não reenvia nada', async () => {
    const c = await criarConcurso(modeloInss2022());
    const r1 = await sincronizar(s, U);
    expect(r1.enviados).toBeGreaterThan(5);
    expect(s.linhas.has(`concursos/${c.id}`)).toBe(true);
    const r2 = await sincronizar(s, U);
    expect(r2).toEqual({ enviados: 0, recebidos: 0, conflitos: 0 });
  });

  it('aparelho novo (banco vazio) recebe tudo da nuvem, inclusive bytes do PDF', async () => {
    const c = await criarConcurso(modeloInss2022());
    await salvarConteudoProgramatico(c.id, [{ nome: 'Português', prova_config_id: null, topicos: [{ codigo: '1', titulo: 'Crase', filhos: [] }] }], 'substituir',
      { nome_arquivo: 'edital.pdf', bytes: new Uint8Array([37, 80, 68, 70]), texto_extraido: 'texto' });
    await sincronizar(s, U);
    await limparBanco();
    const r = await sincronizar(s, U + '-novo-aparelho');
    expect(r.recebidos).toBe(s.linhas.size);
    expect((await db.concursos.get(c.id))?.nome).toBe(c.nome);
    const pdf = (await db.editais_arquivo.toArray())[0];
    expect(Array.from(pdf.arquivo!)).toEqual([37, 80, 68, 70]);
  });

  it('alteração de outro aparelho chega aqui; exclusão também', async () => {
    const c = await criarConcurso(modeloInss2022());
    const d = await adicionarDisciplina(c.id, 'Português', null);
    await sincronizar(s, U);
    avancar(5);
    await s.alterarComoOutroAparelho('disciplinas', d.id, { nome: 'Língua Portuguesa' }, new Date().toISOString());
    let r = await sincronizar(s, U);
    expect(r.recebidos).toBe(1);
    expect(r.conflitos).toBe(0);
    expect((await db.disciplinas.get(d.id))?.nome).toBe('Língua Portuguesa');
    avancar(5);
    const quando = new Date().toISOString();
    await s.alterarComoOutroAparelho('disciplinas', d.id, { excluido_em: quando }, quando);
    r = await sincronizar(s, U);
    expect((await db.disciplinas.get(d.id))?.excluido_em).toBe(quando);
  });

  it('conflito: os dois alteraram; vence a alteração mais recente e o conflito fica na auditoria', async () => {
    const c = await criarConcurso(modeloInss2022());
    const d = await adicionarDisciplina(c.id, 'Português', null);
    await sincronizar(s, U);
    // outro aparelho altera às 14:10; este aparelho altera às 14:20 (mais recente)
    avancar(10);
    await s.alterarComoOutroAparelho('disciplinas', d.id, { nome: 'Do outro aparelho' }, new Date().toISOString());
    avancar(10);
    await editarDisciplina(d.id, { nome: 'Deste aparelho' });
    let r = await sincronizar(s, U);
    expect((await db.disciplinas.get(d.id))?.nome).toBe('Deste aparelho');
    expect((s.linhas.get(`disciplinas/${d.id}`)!.dados as { nome: string }).nome).toBe('Deste aparelho');
    expect(r.conflitos).toBe(0); // o daqui era mais novo: nada sobrescrito aqui

    // agora o inverso: este aparelho altera primeiro, o outro depois → o outro vence
    avancar(10);
    await editarDisciplina(d.id, { nome: 'Antiga daqui' });
    avancar(10);
    await s.alterarComoOutroAparelho('disciplinas', d.id, { nome: 'Nova do outro' }, new Date().toISOString());
    r = await sincronizar(s, U);
    expect(r.conflitos).toBe(1);
    expect((await db.disciplinas.get(d.id))?.nome).toBe('Nova do outro');
    const aud = (await db.auditoria.toArray()).filter((a) => a.acao === 'sincronizar' && a.registro_id === d.id).at(-1)!;
    expect((aud.antes as { nome: string }).nome).toBe('Antiga daqui');
    // a versão perdedora não volta para a nuvem
    expect((s.linhas.get(`disciplinas/${d.id}`)!.dados as { nome: string }).nome).toBe('Nova do outro');
  });

  it('recebe em lotes', async () => {
    const c = await criarConcurso(modeloInss2022());
    for (let i = 0; i < 30; i++) await adicionarDisciplina(c.id, `D${i}`, null);
    await sincronizar(s, U);
    await limparBanco();
    let chamadas = 0;
    const original = s.receber.bind(s);
    s.receber = async (desde, limite) => { chamadas++; return original(desde, limite); };
    const r = await sincronizar(s, 'outro', 7);
    expect(r.recebidos).toBe(s.linhas.size);
    expect(chamadas).toBe(Math.floor(s.linhas.size / 7) + 1);
  });
});
