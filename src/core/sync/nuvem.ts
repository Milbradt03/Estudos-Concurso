import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { reiniciarMarcadores, sincronizar, type LinhaRemota, type Remoto, type ResultadoSync } from './motor';

/** Projeto Supabase deste app. A chave "publishable" é pública por definição: a segurança fica nas regras (RLS) do banco. */
const PADRAO = {
  url: (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? 'https://snxlrktamkqkckgpsoyy.supabase.co',
  chave: (import.meta.env.VITE_SUPABASE_KEY as string | undefined) ?? 'sb_publishable_EBPv7EhPDb2wlXHkIcSlKQ_Usxr40Db',
};

let cliente: SupabaseClient | null = null;

export function nuvem(): SupabaseClient {
  cliente ??= createClient(PADRAO.url, PADRAO.chave, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'estudos-concurso-auth' },
  });
  return cliente;
}

export class RemotoSupabase implements Remoto {
  constructor(private c: SupabaseClient, private userId: string) {}

  async enviar(linhas: LinhaRemota[]) {
    const { error } = await this.c.from('registros').upsert(
      linhas.map((l) => ({ ...l, user_id: this.userId })),
      { onConflict: 'user_id,tabela,id' },
    );
    if (error) throw new Error(traduzir(error.message));
  }

  async receber(desde: string | null, limite: number) {
    let q = this.c.from('registros').select('tabela,id,dados,atualizado_em,excluido_em,versao,dispositivo_origem,servidor_em')
      .order('servidor_em', { ascending: true }).limit(limite);
    if (desde) q = q.gt('servidor_em', desde);
    const { data, error } = await q;
    if (error) throw new Error(traduzir(error.message));
    return (data ?? []) as LinhaRemota[];
  }
}

function traduzir(msg: string): string {
  if (/relation .*registros.* does not exist|Could not find the table/i.test(msg)) return 'A tabela "registros" não existe no Supabase. Rode o script supabase/schema.sql no SQL Editor.';
  if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) return 'Sem conexão com a nuvem. Confira a internet; se ela estiver funcionando, o servidor pode estar pausado. Os dados continuam salvos neste aparelho.';
  if (/row-level security/i.test(msg)) return 'A nuvem recusou a gravação (regras de segurança). Entre novamente.';
  return msg;
}

export function traduzirErroLogin(msg: string): string {
  if (/Invalid login credentials/i.test(msg)) return 'E-mail ou senha incorretos.';
  if (/Email not confirmed/i.test(msg)) return 'Confirme o e-mail pelo link que o Supabase enviou e tente entrar de novo.';
  if (/User already registered/i.test(msg)) return 'Já existe uma conta com este e-mail. Use "Entrar".';
  if (/Password should be at least/i.test(msg)) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (/rate limit/i.test(msg)) return 'Muitas tentativas seguidas. Aguarde alguns minutos.';
  return traduzir(msg);
}

// ---------------- Estado observável da sincronização ----------------

export interface EstadoNuvem {
  sessao: Session | null;
  situacao: 'desconectado' | 'aguardando_confirmacao' | 'sincronizando' | 'ok' | 'erro';
  ultimo: { quando: string; resultado: ResultadoSync } | null;
  erro: string | null;
  /** Conta diferente da última usada neste aparelho: só sincroniza depois que a pessoa confirmar. */
  contaNova: boolean;
}

const CHAVE_ULTIMA_CONTA = 'nuvem_ultima_conta';
let estado: EstadoNuvem = { sessao: null, situacao: 'desconectado', ultimo: null, erro: null, contaNova: false };
const ouvintes = new Set<() => void>();

function mudar(p: Partial<EstadoNuvem>) {
  estado = { ...estado, ...p };
  ouvintes.forEach((f) => f());
}

export const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };
export const lerEstado = () => estado;

let rodando: Promise<void> | null = null;

export function sincronizarAgora(): Promise<void> {
  const s = estado.sessao;
  if (!s || estado.contaNova) return Promise.resolve();
  if (rodando) return rodando;
  mudar({ situacao: 'sincronizando', erro: null });
  rodando = sincronizar(new RemotoSupabase(nuvem(), s.user.id), s.user.id)
    .then((resultado) => {
      localStorage.setItem(CHAVE_ULTIMA_CONTA, s.user.id);
      mudar({ situacao: 'ok', ultimo: { quando: new Date().toISOString(), resultado } });
    })
    .catch((e) => mudar({ situacao: 'erro', erro: e instanceof Error ? e.message : String(e) }))
    .finally(() => { rodando = null; });
  return rodando;
}

function aplicarSessao(sessao: Session | null) {
  if (!sessao) return mudar({ sessao: null, situacao: 'desconectado', contaNova: false });
  const ultima = localStorage.getItem(CHAVE_ULTIMA_CONTA);
  const contaNova = !!ultima && ultima !== sessao.user.id;
  mudar({ sessao, contaNova, situacao: contaNova ? 'aguardando_confirmacao' : estado.situacao === 'desconectado' ? 'ok' : estado.situacao });
  if (!contaNova) void sincronizarAgora();
}

/** A pessoa confirmou juntar os dados deste aparelho com a conta que acabou de entrar. */
export async function confirmarContaNova() {
  const s = estado.sessao;
  if (!s) return;
  await reiniciarMarcadores(s.user.id);
  localStorage.setItem(CHAVE_ULTIMA_CONTA, s.user.id);
  mudar({ contaNova: false });
  await sincronizarAgora();
}

let iniciado = false;
/** Liga a sessão salva, a sincronização periódica (a cada 2 min), ao voltar a internet e ao sair do app. */
export function iniciarNuvem() {
  if (iniciado || typeof window === 'undefined') return;
  iniciado = true;
  const c = nuvem();
  void c.auth.getSession().then(({ data }) => aplicarSessao(data.session));
  c.auth.onAuthStateChange((evento, sessao) => {
    if (evento === 'SIGNED_IN' || evento === 'SIGNED_OUT' || evento === 'USER_UPDATED') aplicarSessao(sessao);
    else if (sessao) mudar({ sessao });
  });
  window.setInterval(() => { if (navigator.onLine) void sincronizarAgora(); }, 2 * 60_000);
  window.addEventListener('online', () => void sincronizarAgora());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void sincronizarAgora(); });
}

export async function entrar(email: string, senha: string) {
  const { error } = await nuvem().auth.signInWithPassword({ email: email.trim(), password: senha });
  if (error) throw new Error(traduzirErroLogin(error.message));
}

/** Cria a conta. Devolve true se já entrou; false se o Supabase pediu confirmação por e-mail. */
export async function criarConta(email: string, senha: string): Promise<boolean> {
  const { data, error } = await nuvem().auth.signUp({ email: email.trim(), password: senha, options: { emailRedirectTo: window.location.origin + window.location.pathname } });
  if (error) throw new Error(traduzirErroLogin(error.message));
  return !!data.session;
}

export async function sair() {
  await sincronizarAgora();
  await nuvem().auth.signOut();
}
