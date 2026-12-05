import { useState, type FormEvent } from 'react';
import { hojeIso } from '../../core/calculos/datas';
import type { SessaoManual } from '../../core/dados/sessoes';
import { AreaTexto, Aviso, Botao, Campo, Entrada } from '../../ui/componentes';
import { SeletorAssunto, validarAssunto } from '../../ui/SeletorAssunto';

export function sessaoManualVazia(concursoId: string): SessaoManual {
  const agora = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  const antes = new Date(agora.getTime() - 3600_000);
  return {
    concurso_id: concursoId, disciplina_id: '', topico_id: null, data: hojeIso(antes),
    hora_inicio: `${p(antes.getHours())}:${p(antes.getMinutes())}`, hora_fim: `${p(agora.getHours())}:${p(agora.getMinutes())}`,
    minutos_efetivos: null, observacao: '',
  };
}

export function FormSessao({ inicial, rotulo, aoSalvar, aoCancelar }: {
  inicial: SessaoManual; rotulo: string; aoSalvar: (m: SessaoManual) => Promise<void>; aoCancelar: () => void;
}) {
  const [m, setM] = useState(inicial);
  const [erro, setErro] = useState<string | null>(null);
  const muda = <K extends keyof SessaoManual>(k: K, v: SessaoManual[K]) => setM((x) => ({ ...x, [k]: v }));

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    const problema = await validarAssunto(m.concurso_id, m);
    if (problema) return setErro(problema);
    try {
      await aoSalvar(m);
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível salvar.');
    }
  };

  return (
    <form onSubmit={enviar} className="space-y-4">
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <SeletorAssunto concursoId={m.concurso_id} valor={m} aoMudar={(a) => setM((x) => ({ ...x, ...a }))} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Campo rotulo="Data"><Entrada type="date" value={m.data} max={hojeIso()} onChange={(e) => muda('data', e.target.value)} /></Campo>
        <Campo rotulo="Início"><Entrada type="time" value={m.hora_inicio} onChange={(e) => muda('hora_inicio', e.target.value)} /></Campo>
        <Campo rotulo="Término"><Entrada type="time" value={m.hora_fim} onChange={(e) => muda('hora_fim', e.target.value)} /></Campo>
        <Campo rotulo="Tempo efetivo (min)" dica="Vazio = intervalo inteiro">
          <Entrada type="number" min={1} value={m.minutos_efetivos ?? ''} onChange={(e) => muda('minutos_efetivos', e.target.value === '' ? null : Number(e.target.value))} />
        </Campo>
      </div>
      <Campo rotulo="Observações"><AreaTexto rows={2} value={m.observacao} onChange={(e) => muda('observacao', e.target.value)} /></Campo>
      <div className="flex justify-end gap-2">
        <Botao onClick={aoCancelar}>Cancelar</Botao>
        <Botao type="submit" variante="primario">{rotulo}</Botao>
      </div>
    </form>
  );
}
