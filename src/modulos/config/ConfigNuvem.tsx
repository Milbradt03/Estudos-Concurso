import { Cloud, LogOut, RefreshCw } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useLocation } from 'react-router-dom';
import { confirmarContaNova, criarConta, entrar, sair, sincronizarAgora } from '../../core/sync/nuvem';
import { Aviso, Botao, Campo, Card, Entrada } from '../../ui/componentes';
import { useNuvem } from '../../ui/useNuvem';

const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

export function ConfigNuvem() {
  const n = useNuvem();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [msg, setMsg] = useState<{ tipo: 'sucesso' | 'erro' | 'info'; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const { hash } = useLocation();
  useEffect(() => { if (hash === '#nuvem') document.getElementById('nuvem')?.scrollIntoView({ block: 'start' }); }, [hash]);

  const agir = async (f: () => Promise<void>) => {
    setMsg(null);
    setOcupado(true);
    try { await f(); } catch (e) { setMsg({ tipo: 'erro', texto: e instanceof Error ? e.message : String(e) }); } finally { setOcupado(false); }
  };

  const enviar = (e: FormEvent) => { e.preventDefault(); void agir(() => entrar(email, senha)); };

  return (
    <Card>
      <h2 id="nuvem" className="flex items-center gap-2 font-semibold"><Cloud size={18} /> Conta e sincronização na nuvem</h2>
      {!n.sessao ? (
        <form onSubmit={enviar} className="mt-3 max-w-md space-y-3">
          <p className="text-sm text-suave">Entre para manter os mesmos dados no celular, no computador e no navegador. Sem login, tudo continua funcionando só neste aparelho.</p>
          {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
          <Campo rotulo="E-mail"><Entrada type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Campo>
          <Campo rotulo="Senha" dica="Pelo menos 6 caracteres."><Entrada type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} /></Campo>
          <div className="flex flex-wrap gap-2">
            <Botao type="submit" variante="primario" disabled={ocupado || !email || !senha}>Entrar</Botao>
            <Botao disabled={ocupado || !email || senha.length < 6} onClick={() => agir(async () => {
              const ja = await criarConta(email, senha);
              setMsg(ja ? { tipo: 'sucesso', texto: 'Conta criada.' } : { tipo: 'info', texto: 'Conta criada. Abra o e-mail de confirmação que o Supabase enviou, clique no link e depois use "Entrar" aqui.' });
            })}>Criar conta</Botao>
          </div>
        </form>
      ) : (
        <div className="mt-3 space-y-3 text-sm">
          <p>Conectado como <strong>{n.sessao.user.email}</strong>.</p>
          {n.contaNova && (
            <Aviso tipo="alerta">
              <p>Este aparelho já foi sincronizado com outra conta. Ao continuar, os dados daqui serão juntados aos desta conta.</p>
              <div className="mt-2 flex gap-2"><Botao variante="primario" onClick={() => agir(confirmarContaNova)}>Juntar e sincronizar</Botao><Botao onClick={() => agir(sair)}>Sair</Botao></div>
            </Aviso>
          )}
          {n.situacao === 'erro' && n.erro && <Aviso tipo="erro">{n.erro}</Aviso>}
          {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
          <p className="text-suave">
            {n.situacao === 'sincronizando' ? 'Sincronizando…' : n.ultimo
              ? `Última sincronização: ${quando(n.ultimo.quando)} · ${n.ultimo.resultado.enviados} enviados, ${n.ultimo.resultado.recebidos} recebidos${n.ultimo.resultado.conflitos ? `, ${n.ultimo.resultado.conflitos} conflitos resolvidos (vale a alteração mais recente; a outra fica no histórico)` : ''}.`
              : 'Ainda não sincronizado nesta sessão.'}
          </p>
          <p className="text-xs text-suave">Sincroniza ao entrar, a cada 2 minutos, quando a internet volta e ao fechar o app. Se dois aparelhos alterarem o mesmo registro, vale a alteração mais recente.</p>
          <div className="flex flex-wrap gap-2">
            <Botao variante="primario" disabled={n.situacao === 'sincronizando' || n.contaNova} onClick={() => agir(sincronizarAgora)}><RefreshCw size={16} /> Sincronizar agora</Botao>
            <Botao disabled={ocupado} onClick={() => agir(sair)}><LogOut size={16} /> Sair</Botao>
          </div>
        </div>
      )}
    </Card>
  );
}
