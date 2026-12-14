import { useLiveQuery } from 'dexie-react-hooks';
import { Cloud, CloudAlert, CloudOff, Menu, Moon, RefreshCw, Sun, Timer } from 'lucide-react';
import { iniciarNuvem } from '../core/sync/nuvem';
import { useNuvem } from './useNuvem';
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { db } from '../core/dados/db';
import { selecionarConcurso } from '../core/dados/concursos';
import { ativos } from '../core/dados/repositorio';
import { aplicarTema, temaAtual, type Tema } from './tema';
import { Botao, cx, Selecao } from './componentes';
import { ICONE_APP, MENU } from './navegacao';
import { useConcursoAtivo } from './useConcursoAtivo';
import { useSessaoAberta } from '../modulos/cronometro/useSessaoAberta';
import { useAgora } from './useAgora';
import { avisarRevisoes } from './notificacoes';
import { useResumoRevisoes } from './useResumoRevisoes';
import { CelebracaoConquista } from './CelebracaoConquista';
import { duracaoEfetiva, formatarRelogio } from '../core/calculos/cronometro';

/** Ícone da nuvem no topo: mostra se está sincronizado e leva às configurações. */
function IndicadorNuvem() {
  const n = useNuvem();
  const navegar = useNavigate();
  useEffect(() => { iniciarNuvem(); }, []);
  const [Icone, cor, texto] = !n.sessao ? [CloudOff, 'text-suave', 'Só neste aparelho (sem login)']
    : n.situacao === 'sincronizando' ? [RefreshCw, 'text-info animate-spin', 'Sincronizando…']
    : n.situacao === 'erro' ? [CloudAlert, 'text-negativo', `Erro na sincronização: ${n.erro ?? ''}`]
    : n.contaNova ? [CloudAlert, 'text-alerta', 'Confirme a conta em Configurações']
    : [Cloud, 'text-positivo', n.ultimo ? `Sincronizado às ${new Date(n.ultimo.quando).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : 'Conectado'];
  return (
    <Botao variante="fantasma" className="px-2" aria-label={texto} title={texto} onClick={() => navegar('/configuracoes#nuvem')}>
      <Icone size={18} className={cor} />
    </Botao>
  );
}

/** Indicador do cronômetro no topo, visível em qualquer aba. */
function IndicadorCronometro() {
  const aberta = useSessaoAberta();
  const rodando = aberta?.sessao.estado === 'em_andamento';
  const agora = useAgora(!!rodando);
  if (!aberta) return null;
  return (
    <NavLink to="/cronometro" className={cx('flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium tabular-nums', rodando ? 'bg-info/15 text-info' : 'bg-alerta/15 text-alerta')} title={rodando ? 'Sessão em andamento' : 'Sessão pausada'}>
      <Timer size={15} /> {formatarRelogio(duracaoEfetiva(aberta.eventos, agora))}
    </NavLink>
  );
}

export function Layout() {
  const [menuAberto, setMenuAberto] = useState(false);
  const [tema, setTema] = useState<Tema>(temaAtual());
  const ativo = useConcursoAtivo();
  const navegar = useNavigate();
  const revisoes = useResumoRevisoes(ativo?.id);
  const pendentesRevisao = (revisoes?.atrasadas ?? 0) + (revisoes?.hoje ?? 0);
  useEffect(() => { if (revisoes) avisarRevisoes(revisoes.atrasadas, revisoes.hoje); }, [revisoes?.atrasadas, revisoes?.hoje]);
  const concursos = useLiveQuery(async () => ativos(await db.concursos.toArray()).filter((c) => c.status === 'ativo'), []);

  const alternarTema = () => {
    const novo: Tema = tema === 'escuro' ? 'claro' : 'escuro';
    aplicarTema(novo);
    setTema(novo);
  };

  return (
    <div className="flex h-full">
      {menuAberto && <div className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={() => setMenuAberto(false)} />}
      <aside
        className={cx(
          'fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-borda bg-superficie transition-transform lg:static lg:translate-x-0',
          menuAberto ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex items-center gap-2 px-5 py-5">
          <ICONE_APP className="text-info" size={22} />
          <span className="font-semibold">Estudos Concurso</span>
        </div>
        <nav aria-label="Menu principal" className="flex-1 overflow-y-auto px-3 pb-4">
          {MENU.map(({ caminho, rotulo, icone: Icone }, i) => (
            <NavLink
              key={caminho}
              to={caminho}
              end={caminho === '/'}
              onClick={() => setMenuAberto(false)}
              className={({ isActive }) =>
                cx(
                  'mb-0.5 flex items-center gap-3 rounded-lg px-3 py-2 text-sm',
                  isActive ? 'bg-info/15 font-medium text-info' : 'text-suave hover:bg-borda/40 hover:text-texto',
                )
              }
            >
              <Icone size={18} />
              <span className="flex-1">
                {i + 1}. {rotulo}
              </span>
              {caminho === '/revisoes' && pendentesRevisao > 0 && (
                <span
                  className={cx('rounded-full px-1.5 text-xs font-semibold', revisoes?.atrasadas ? 'bg-negativo/20 text-negativo' : 'bg-alerta/20 text-alerta')}
                  title={`${revisoes?.atrasadas ?? 0} atrasadas, ${revisoes?.hoje ?? 0} para hoje`}
                  aria-label={`${pendentesRevisao} revisões pendentes`}
                >
                  {pendentesRevisao}
                </span>
              )}
              {caminho === '/erros' && (revisoes?.erros ?? 0) > 0 && (
                <span className="rounded-full bg-alerta/20 px-1.5 text-xs font-semibold text-alerta" title={`${revisoes?.erros} ${revisoes?.erros === 1 ? 'regra' : 'regras'} do caderno de erros para reler hoje`}
                  aria-label={`${revisoes?.erros} ${revisoes?.erros === 1 ? 'regra' : 'regras'} para reler`}>
                  {revisoes?.erros}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-borda bg-superficie px-4 py-3">
          <Botao variante="fantasma" className="px-2 lg:hidden" aria-label="Abrir menu" onClick={() => setMenuAberto(true)}>
            <Menu size={20} />
          </Botao>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="hidden text-sm text-suave sm:inline">Concurso:</span>
            {concursos && concursos.length > 0 ? (
              <Selecao
                aria-label="Concurso selecionado"
                className="max-w-xs"
                value={ativo?.id ?? ''}
                onChange={(e) => selecionarConcurso(e.target.value)}
              >
                {!ativo && <option value="">Selecione…</option>}
                {concursos.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                    {c.cargo ? ` – ${c.cargo}` : ''}
                  </option>
                ))}
              </Selecao>
            ) : (
              <Botao variante="primario" onClick={() => navegar('/concursos')}>
                Cadastrar concurso
              </Botao>
            )}
          </div>
          <IndicadorCronometro />
          <IndicadorNuvem />
          <Botao
            variante="fantasma"
            className="px-2"
            aria-label={tema === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro'}
            title={tema === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro'}
            onClick={alternarTema}
          >
            {tema === 'escuro' ? <Sun size={18} /> : <Moon size={18} />}
          </Botao>
        </header>
        <CelebracaoConquista concursoId={ativo?.id ?? undefined} />
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-6xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
