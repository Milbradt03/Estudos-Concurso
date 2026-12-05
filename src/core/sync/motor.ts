import { db, TABELAS_DADOS, type TabelaDados } from '../dados/db';
import type { RegistroBase } from '../dados/tipos';
import { novoId } from '../dados/repositorio';
import { bytesParaJson, ehBytesSerializados, jsonParaBytes } from '../backup/backup';

/** Uma linha da tabela "registros" na nuvem. */
export interface LinhaRemota {
  tabela: string;
  id: string;
  dados: Record<string, unknown>;
  atualizado_em: string;
  excluido_em: string | null;
  versao: number;
  dispositivo_origem: string;
  /** Preenchido pelo servidor; usado como marcador do que já foi recebido. */
  servidor_em?: string;
}

/** O que o motor precisa do servidor. A implementação real usa o Supabase; os testes usam um servidor em memória. */
export interface Remoto {
  /** Envia (upsert). O servidor ignora versões mais antigas que a que já tem. */
  enviar(linhas: LinhaRemota[]): Promise<void>;
  /** Linhas alteradas no servidor depois de `desde` (servidor_em), em ordem crescente. */
  receber(desde: string | null, limite: number): Promise<LinhaRemota[]>;
}

export interface ResultadoSync {
  enviados: number;
  recebidos: number;
  conflitos: number;
}

const LOTE = 500;
const chave = (tipo: 'envio' | 'recebimento', usuario: string) => `${tipo}:${usuario}`;

/** O mais recente vence: atualizado_em, depois versão. */
export function maisNovo(a: Pick<RegistroBase, 'atualizado_em' | 'versao'>, b: Pick<RegistroBase, 'atualizado_em' | 'versao'>): boolean {
  return a.atualizado_em > b.atualizado_em || (a.atualizado_em === b.atualizado_em && a.versao > b.versao);
}

function serializar(r: Record<string, unknown>): Record<string, unknown> {
  const s: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(r)) s[k] = v instanceof Uint8Array ? bytesParaJson(v) : v;
  return s;
}

function desserializar(r: Record<string, unknown>): Record<string, unknown> {
  const s: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(r)) s[k] = ehBytesSerializados(v) ? jsonParaBytes(v) : v;
  return s;
}

async function lerMarcador(c: string): Promise<string | null> {
  return (await db.sync_estado.get(c))?.ultimo_checkpoint ?? null;
}

async function gravarMarcador(c: string, valor: string | null) {
  await db.sync_estado.put({ tabela: c, ultimo_checkpoint: valor });
}

/** Esquece o que já foi sincronizado com esta conta: o próximo ciclo reenvia e recebe tudo. */
export async function reiniciarMarcadores(usuario: string) {
  await db.sync_estado.bulkDelete([chave('envio', usuario), chave('recebimento', usuario)]);
}

/**
 * Um ciclo completo: primeiro recebe o que mudou na nuvem (o mais novo vence, conflitos ficam
 * registrados na auditoria), depois envia o que mudou neste aparelho desde o último envio.
 */
export async function sincronizar(remoto: Remoto, usuario: string, lote = LOTE): Promise<ResultadoSync> {
  const marcaEnvio = await lerMarcador(chave('envio', usuario));
  let recebidos = 0;
  let conflitos = 0;

  // 1) Receber
  let desde = await lerMarcador(chave('recebimento', usuario));
  for (;;) {
    const linhas = await remoto.receber(desde, lote);
    if (!linhas.length) break;
    for (const l of linhas) {
      if (!(TABELAS_DADOS as readonly string[]).includes(l.tabela)) continue;
      const tabela = db.table(l.tabela as TabelaDados);
      const remotoReg = { ...desserializar(l.dados), id: l.id } as unknown as RegistroBase;
      await db.transaction('rw', [tabela, db.auditoria], async () => {
        const local = (await tabela.get(l.id)) as RegistroBase | undefined;
        if (local && !maisNovo(remotoReg, local)) return; // o daqui é igual ou mais novo
        const alteradoAqui = !!local && (!marcaEnvio || local.atualizado_em > marcaEnvio);
        if (alteradoAqui) conflitos++;
        await tabela.put(remotoReg);
        await db.auditoria.add({
          id: novoId(), tabela: l.tabela, registro_id: l.id, acao: 'sincronizar',
          antes: local ?? null, depois: remotoReg, instante: new Date().toISOString(),
        });
        recebidos++;
      });
    }
    desde = linhas[linhas.length - 1].servidor_em ?? desde;
    await gravarMarcador(chave('recebimento', usuario), desde);
    if (linhas.length < lote) break;
  }

  // 2) Enviar
  const pendentes: LinhaRemota[] = [];
  let maior = marcaEnvio;
  for (const nome of TABELAS_DADOS) {
    const todos = (await db.table(nome).toArray()) as RegistroBase[];
    for (const r of todos) {
      if (marcaEnvio && r.atualizado_em <= marcaEnvio) continue;
      pendentes.push({
        tabela: nome, id: r.id, dados: serializar(r as unknown as Record<string, unknown>),
        atualizado_em: r.atualizado_em, excluido_em: r.excluido_em, versao: r.versao, dispositivo_origem: r.dispositivo_origem,
      });
      if (!maior || r.atualizado_em > maior) maior = r.atualizado_em;
    }
  }
  for (let i = 0; i < pendentes.length; i += lote) await remoto.enviar(pendentes.slice(i, i + lote));
  if (maior !== marcaEnvio) await gravarMarcador(chave('envio', usuario), maior);
  return { enviados: pendentes.length, recebidos, conflitos };
}
