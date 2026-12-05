import { z } from 'zod';
import { db, TABELAS_BACKUP, TABELAS_DADOS, type TabelaBackup } from '../dados/db';
import { dispositivoId } from '../dados/repositorio';

export const FORMATO_BACKUP = 'estudos-concurso-backup';
export const VERSAO_ESQUEMA = 1;

export interface ArquivoBackup {
  formato: typeof FORMATO_BACKUP;
  versao_esquema: number;
  gerado_em: string;
  dispositivo: string;
  tabelas: Partial<Record<TabelaBackup, unknown[]>>;
}

const esquemaBackup = z.object({
  formato: z.literal(FORMATO_BACKUP),
  versao_esquema: z.number().int().positive(),
  gerado_em: z.string(),
  dispositivo: z.string(),
  tabelas: z.record(z.string(), z.array(z.record(z.string(), z.unknown()))),
});

export class ErroBackup extends Error {}

const MARCA_BYTES = '__bytes_base64__';

export function bytesParaJson(buf: Uint8Array) {
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return { [MARCA_BYTES]: btoa(bin) };
}

export function jsonParaBytes(v: { [MARCA_BYTES]: string }): Uint8Array {
  const bin = atob(v[MARCA_BYTES]);
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return buf;
}

export function ehBytesSerializados(v: unknown): v is { [MARCA_BYTES]: string } {
  return typeof v === 'object' && v !== null && MARCA_BYTES in v;
}

/** Gera o backup completo: todas as tabelas, incluindo registros excluídos logicamente e a auditoria. */
export async function gerarBackup(): Promise<ArquivoBackup> {
  const tabelas: ArquivoBackup['tabelas'] = {};
  for (const nome of TABELAS_BACKUP) {
    const linhas = await db.table(nome).toArray();
    tabelas[nome] = linhas.map((linha: Record<string, unknown>) => {
      const copia: Record<string, unknown> = { ...linha };
      for (const [k, v] of Object.entries(copia)) {
        if (ArrayBuffer.isView(v)) copia[k] = bytesParaJson(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
      }
      return copia;
    });
  }
  return {
    formato: FORMATO_BACKUP,
    versao_esquema: VERSAO_ESQUEMA,
    gerado_em: new Date().toISOString(),
    dispositivo: dispositivoId(),
    tabelas,
  };
}

export function nomeArquivoBackup(data = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `backup-estudos-${data.getFullYear()}-${p(data.getMonth() + 1)}-${p(data.getDate())}_${p(data.getHours())}${p(data.getMinutes())}.json`;
}

export function lerArquivoBackup(texto: string): ArquivoBackup {
  let bruto: unknown;
  try {
    bruto = JSON.parse(texto);
  } catch {
    throw new ErroBackup('O arquivo não é um JSON válido.');
  }
  const r = esquemaBackup.safeParse(bruto);
  if (!r.success) throw new ErroBackup('O arquivo não é um backup deste sistema.');
  if (r.data.versao_esquema > VERSAO_ESQUEMA) {
    throw new ErroBackup('Este backup foi gerado por uma versão mais nova do sistema. Atualize o programa antes de restaurar.');
  }
  return r.data as ArquivoBackup;
}

export type ModoRestauracao = 'substituir' | 'mesclar';

export interface ResumoRestauracao {
  inseridos: number;
  atualizados: number;
  ignorados: number;
}

function reviver(linha: Record<string, unknown>) {
  const copia: Record<string, unknown> = { ...linha };
  for (const [k, v] of Object.entries(copia)) if (ehBytesSerializados(v)) copia[k] = jsonParaBytes(v);
  return copia;
}

/**
 * Restaura um backup.
 * - substituir: apaga tudo e grava exatamente o conteúdo do backup.
 * - mesclar: mantém o que existe; para o mesmo id, fica a versão com `atualizado_em` mais recente.
 *   Nunca cria duplicatas, porque os registros são identificados pelo id.
 */
export async function restaurarBackup(arquivo: ArquivoBackup, modo: ModoRestauracao): Promise<ResumoRestauracao> {
  const resumo: ResumoRestauracao = { inseridos: 0, atualizados: 0, ignorados: 0 };
  const nomesValidos = new Set<string>(TABELAS_BACKUP);
  const sincronizaveis = new Set<string>(TABELAS_DADOS);
  await db.transaction('rw', db.tables, async () => {
    if (modo === 'substituir') await Promise.all(db.tables.map((t) => t.clear()));
    for (const [nome, linhas] of Object.entries(arquivo.tabelas)) {
      if (!nomesValidos.has(nome) || !linhas) continue;
      const tabela = db.table(nome);
      const chave = tabela.schema.primKey.keyPath as string;
      for (const bruta of linhas as Record<string, unknown>[]) {
        const linha = reviver(bruta);
        if (modo === 'substituir') {
          await tabela.put(linha);
          resumo.inseridos++;
          continue;
        }
        const existente = (await tabela.get(linha[chave] as string)) as Record<string, unknown> | undefined;
        if (!existente) {
          await tabela.put(linha);
          resumo.inseridos++;
        } else if (
          sincronizaveis.has(nome) &&
          String(linha.atualizado_em ?? '') > String(existente.atualizado_em ?? '')
        ) {
          await tabela.put(linha);
          resumo.atualizados++;
        } else {
          resumo.ignorados++;
        }
      }
    }
  });
  return resumo;
}
