import { ExternalLink, Flame } from 'lucide-react';
import { cx } from '../../ui/componentes';
import {
  formatarPct, ROTULO_FAIXA_INCIDENCIA, type FaixaIncidencia, type IncidenciaDisciplina, type IncidenciaTopico,
} from '../../core/calculos/incidenciaReferencia';
import { FONTES } from '../../core/referencias/incidenciaCebraspe';

const COR: Record<FaixaIncidencia, string> = {
  alta: 'bg-alerta/15 text-alerta',
  media: 'bg-info/15 text-info',
  baixa: 'bg-borda text-texto',
  sem_dado: 'text-suave',
};

const CURTO: Record<FaixaIncidencia, string> = { alta: 'Muito cobrado', media: 'Médio', baixa: 'Pouco cobrado', sem_dado: 'Sem dado' };

function dica(inc: IncidenciaTopico): string {
  if (!inc.partes.length) return inc.pct > 0 ? 'Soma dos subtópicos.' : 'A fonte não traz um percentual para este assunto.';
  const linhas = inc.partes.map((p) => `${p.assunto.nome}: ${formatarPct(p.assunto.pct, 2)}${p.divididoEm > 1 ? ` (dividido entre ${p.divididoEm} tópicos)` : ''}`);
  return `Assuntos da fonte neste tópico:\n${linhas.join('\n')}`;
}

/** Etiqueta de incidência do tópico: % das questões da disciplina, com cor pela faixa. */
export function PilulaIncidencia({ incidencia }: { incidencia: IncidenciaTopico | null }) {
  if (incidencia?.contadoEm) return <span title="Os assuntos deste subtópico já entram no percentual do tópico acima.">Incidência: contada em {incidencia.contadoEm}</span>;
  if (!incidencia || incidencia.faixa === 'sem_dado') {
    return <span title={incidencia ? dica(incidencia) : undefined}>Incidência: sem dado na fonte</span>;
  }
  return (
    <span title={dica(incidencia)} className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium tabular-nums', COR[incidencia.faixa])}>
      {incidencia.faixa === 'alta' && <Flame size={12} aria-hidden />}
      {CURTO[incidencia.faixa]} · {formatarPct(incidencia.pct)}
      <span className="sr-only"> das questões da disciplina</span>
    </span>
  );
}

export function ExplicacaoIncidencia() {
  return (
    <div className="mb-4 rounded-lg border border-borda bg-superficie px-4 py-3 text-xs text-suave">
      <p>
        <strong className="text-texto">Incidência na Cebraspe:</strong> cada tópico mostra quanto das questões da disciplina costuma cair nele, segundo levantamentos de provas anteriores da banca.{' '}
        <span className={cx('rounded-full px-1.5 py-0.5 font-medium', COR.alta)}>Muito cobrado</span> 10% ou mais ·{' '}
        <span className={cx('rounded-full px-1.5 py-0.5 font-medium', COR.media)}>Médio</span> de 4% a 10% ·{' '}
        <span className={cx('rounded-full px-1.5 py-0.5 font-medium', COR.baixa)}>Pouco cobrado</span> abaixo de 4%.
      </p>
      <p className="mt-1">São estimativas de terceiros, não uma previsão da sua prova. Clique no ícone de gráfico ao lado de cada disciplina para ver a fonte e a tabela completa.</p>
    </div>
  );
}

/** Tabela da fonte para uma disciplina, com os tópicos do edital ligados a cada assunto. */
export function IncidenciaDaDisciplina({ info }: { info: IncidenciaDisciplina }) {
  const fonte = FONTES.find((f) => f.id === info.referencia.fonte)!;
  const max = Math.max(...info.ligacoes.map((l) => l.assunto.pct));
  return (
    <div className="space-y-4 text-sm">
      <p className="text-suave">
        Percentual de questões de <strong className="text-texto">{info.referencia.nome}</strong> por assunto, segundo{' '}
        <a className="inline-flex items-center gap-1 text-info underline" href={fonte.url} target="_blank" rel="noreferrer">{fonte.titulo}<ExternalLink size={12} /></a>.
        {' '}Amostra: {info.referencia.amostra}.
      </p>
      <table className="w-full">
        <thead className="text-xs text-suave">
          <tr className="border-b border-borda">
            <th className="py-1 text-left font-normal">Assunto na fonte</th>
            <th className="w-40 text-left font-normal">% das questões</th>
            <th className="text-left font-normal">Tópicos do edital</th>
          </tr>
        </thead>
        <tbody>
          {[...info.ligacoes].sort((a, b) => b.assunto.pct - a.assunto.pct).map((l) => (
            <tr key={l.assunto.nome} className="border-b border-borda/50 align-top">
              <td className="py-1.5 pr-2">{l.assunto.nome}</td>
              <td className="py-1.5 pr-2">
                <div className="flex items-center gap-2">
                  <div className="h-2 flex-1 rounded-r bg-borda/40"><div className="h-full rounded-r-[4px] bg-info" style={{ width: max ? `${(l.assunto.pct / max) * 100}%` : 0 }} /></div>
                  <span className="w-12 text-right tabular-nums">{formatarPct(l.assunto.pct, 2)}</span>
                </div>
              </td>
              <td className="py-1.5 text-xs text-suave">{l.topicos.length ? l.topicos.map((t) => t.codigo).join(', ') : 'sem tópico próprio'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs text-suave">
        {formatarPct(info.cobertura)} das questões caem em assuntos com tópico no edital.
        {info.semTopico.length > 0 && <> Os demais ({info.semTopico.map((a) => a.nome).join('; ')}) são cobrados de forma transversal ou não têm tópico próprio.</>}
        {' '}Quando um assunto aparece em mais de um tópico, o percentual é dividido igualmente entre eles. {ROTULO_FAIXA_INCIDENCIA.sem_dado} significa que a fonte não traz percentual para o tópico, não que ele nunca cai.
      </p>
    </div>
  );
}
