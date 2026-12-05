import { beforeEach, describe, expect, it } from 'vitest';
import { db, limparBanco } from '../dados/db';
import { criarConcurso, garantirBancasPadrao, modeloInss2022 } from '../dados/concursos';
import { atualizar, criar } from '../dados/repositorio';
import type { Concurso, EditalArquivo } from '../dados/tipos';
import { ErroBackup, gerarBackup, lerArquivoBackup, restaurarBackup } from './backup';

beforeEach(async () => {
  await limparBanco();
  await garantirBancasPadrao();
});

async function idaEVolta() {
  return lerArquivoBackup(JSON.stringify(await gerarBackup()));
}

describe('backup', () => {
  it('restaura tudo após apagar o banco (modo substituir)', async () => {
    const c = await criarConcurso(modeloInss2022());
    const arquivo = await idaEVolta();
    await limparBanco();
    const r = await restaurarBackup(arquivo, 'substituir');
    expect(r.inseridos).toBeGreaterThan(0);
    expect((await db.concursos.get(c.id))?.nome).toBe('INSS');
    expect(await db.provas_config.where('concurso_id').equals(c.id).count()).toBe(2);
    expect(await db.bancas.count()).toBe(5);
  });

  it('preserva o PDF do edital', async () => {
    const c = await criarConcurso(modeloInss2022());
    await criar<EditalArquivo>('editais_arquivo', {
      concurso_id: c.id, nome_arquivo: 'edital.pdf', hash: 'x', tamanho_bytes: 3,
      texto_extraido: '', importado_em: new Date().toISOString(),
      arquivo: new Uint8Array([1, 2, 3]), tipo_mime: 'application/pdf',
    });
    const arquivo = await idaEVolta();
    await limparBanco();
    await restaurarBackup(arquivo, 'substituir');
    const e = await db.editais_arquivo.toCollection().first();
    expect(Array.from(e!.arquivo!)).toEqual([1, 2, 3]);
  });

  it('mesclar não duplica e mantém a versão mais recente', async () => {
    const c = await criarConcurso(modeloInss2022());
    const antigo = await idaEVolta();
    await new Promise((r) => setTimeout(r, 5));
    await atualizar<Concurso>('concursos', c.id, { cargo: 'Analista' });
    const r = await restaurarBackup(antigo, 'mesclar');
    expect(r.inseridos).toBe(0);
    expect((await db.concursos.get(c.id))?.cargo).toBe('Analista');
    expect(await db.concursos.count()).toBe(1);
  });

  it('mesclar traz registros que só existem no backup', async () => {
    await criarConcurso(modeloInss2022());
    const arquivo = await idaEVolta();
    await limparBanco();
    await criarConcurso({ ...modeloInss2022(), nome: 'TRF' });
    await restaurarBackup(arquivo, 'mesclar');
    expect(await db.concursos.count()).toBe(2);
  });

  it('recusa arquivos inválidos', () => {
    expect(() => lerArquivoBackup('não é json')).toThrow(ErroBackup);
    expect(() => lerArquivoBackup('{"a":1}')).toThrow(ErroBackup);
    expect(() =>
      lerArquivoBackup(JSON.stringify({ formato: 'estudos-concurso-backup', versao_esquema: 99, gerado_em: '', dispositivo: '', tabelas: {} })),
    ).toThrow(/versão mais nova/);
  });
});
