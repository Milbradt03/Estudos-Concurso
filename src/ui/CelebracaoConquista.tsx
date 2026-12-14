import { useLiveQuery } from 'dexie-react-hooks';
import { Award } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { conquistasDosRegistros, novasConquistas, type Conquista } from '../core/calculos/painel';
import { db } from '../core/dados/db';
import { carregarDiagnostico } from '../core/dados/diagnostico';
import { ativos } from '../core/dados/repositorio';
import { simuladosDoConcurso } from '../core/dados/simulados';
import { ICONE_GRUPO } from '../modulos/dashboard/PartesPainel';
import { Botao } from './componentes';

const chaveVistas = (concursoId: string) => `conquistas_vistas:${concursoId}`;
const DURACAO_MS = 7000;
const CORES = ['#60a5fa', '#4ade80', '#fbbf24', '#f87171', '#c084fc', '#f472b6'];

function lerVistas(concursoId: string): string[] | null {
  try {
    const v = JSON.parse(localStorage.getItem(chaveVistas(concursoId)) ?? 'null');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : null;
  } catch {
    return null;
  }
}

/** Conquistas do concurso, recalculadas sempre que um registro muda (sessão, questões, revisão, simulado, edital). */
function useConquistas(concursoId: string | undefined): Conquista[] | undefined {
  const r = useLiveQuery(async () => {
    if (!concursoId) return { concursoId, conquistas: [] };
    const [dg, revisoes, simulados] = await Promise.all([
      carregarDiagnostico(concursoId),
      db.revisoes.where('concurso_id').equals(concursoId).toArray().then(ativos),
      simuladosDoConcurso(concursoId),
    ]);
    const { conquistas } = conquistasDosRegistros({
      sessoes: dg.sessoes, questoes: dg.questoes, topicos: dg.topicos, revisoes, simulados, conclusaoEdital: dg.edital?.conclusao ?? null,
    });
    return { concursoId, conquistas };
  }, [concursoId]);
  // Ao trocar de concurso, o resultado anterior ainda pode chegar por um instante: só vale o do concurso atual.
  return r && r.concursoId === concursoId ? r.conquistas : undefined;
}

/**
 * Mostra uma animação na tela no momento em que uma conquista nova é obtida, uma de cada vez.
 * Não puxa o foco, para não interromper quem está digitando; fecha com clique, Esc ou sozinha.
 */
export function CelebracaoConquista({ concursoId }: { concursoId: string | undefined }) {
  const conquistas = useConquistas(concursoId);
  const [fila, setFila] = useState<Conquista[]>([]);

  useEffect(() => {
    if (!concursoId || !conquistas) return;
    const { novas, vistas } = novasConquistas(conquistas.filter((c) => c.obtida).map((c) => c.id), lerVistas(concursoId));
    try { localStorage.setItem(chaveVistas(concursoId), JSON.stringify(vistas)); } catch { /* sem armazenamento: só não lembra */ }
    if (novas.length) setFila((f) => [...f, ...conquistas.filter((c) => novas.includes(c.id))]);
  }, [concursoId, conquistas]);

  const atual = fila[0];
  const fechar = () => setFila((f) => f.slice(1));
  useEffect(() => {
    if (!atual) return;
    const t = setTimeout(fechar, DURACAO_MS);
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar(); };
    window.addEventListener('keydown', tecla);
    return () => { clearTimeout(t); window.removeEventListener('keydown', tecla); };
  }, [atual?.id]);

  const confete = useMemo(() => Array.from({ length: 48 }, (_, i) => ({
    left: `${(i * 37) % 100}%`,
    cor: CORES[i % CORES.length],
    atraso: `${(i % 12) * 0.12}s`,
    duracao: `${2.4 + (i % 5) * 0.35}s`,
    giro: `${(i % 2 ? 1 : -1) * (360 + (i % 7) * 90)}deg`,
    largura: 6 + (i % 3) * 3,
  })), [atual?.id]);

  if (!atual) return null;
  const Icone = ICONE_GRUPO[atual.grupo] ?? Award;
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center overflow-hidden bg-black/55 p-4 backdrop-blur-[2px] conquista-fundo" onClick={fechar}>
      <div aria-hidden className="pointer-events-none absolute inset-0">
        {confete.map((c, i) => (
          <span key={i} className="conquista-confete absolute top-0 block rounded-sm"
            style={{ left: c.left, width: c.largura, height: c.largura * 1.6, background: c.cor, animationDelay: c.atraso, animationDuration: c.duracao, ['--giro' as string]: c.giro }} />
        ))}
      </div>
      <div role="alertdialog" aria-modal="true" aria-labelledby="conquista-titulo" aria-describedby="conquista-descricao"
        className="conquista-cartao relative w-full max-w-sm rounded-2xl border border-alerta/50 bg-superficie p-6 text-center shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="relative mx-auto mb-4 grid size-24 place-items-center">
          <span aria-hidden className="conquista-brilho absolute inset-0 rounded-full bg-alerta/40" />
          <span className="conquista-medalha relative grid size-24 place-items-center rounded-full bg-gradient-to-br from-amber-300 to-amber-500 text-amber-950 shadow-lg ring-4 ring-alerta/40">
            <Icone size={44} aria-hidden />
          </span>
        </div>
        <p className="text-xs font-semibold tracking-widest text-alerta uppercase">Conquista desbloqueada!</p>
        <h2 id="conquista-titulo" className="mt-1 text-2xl font-bold">{atual.nome}</h2>
        <p id="conquista-descricao" className="mt-1 text-sm text-suave">{atual.descricao}</p>
        {fila.length > 1 && <p className="mt-2 text-xs text-suave">+{fila.length - 1} {fila.length === 2 ? 'conquista nova' : 'conquistas novas'}</p>}
        <Botao variante="primario" className="mt-5 w-full" onClick={fechar}>{fila.length > 1 ? 'Próxima' : 'Continuar'}</Botao>
        <span aria-hidden className="conquista-tempo absolute bottom-0 left-0 h-1 rounded-b-2xl bg-alerta" style={{ animationDuration: `${DURACAO_MS}ms` }} />
      </div>
    </div>
  );
}
