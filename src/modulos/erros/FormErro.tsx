import { useState, type FormEvent } from 'react';
import { hojeIso } from '../../core/calculos/datas';
import { anotarErro, MOTIVOS_ERRO, type EntradaErro } from '../../core/dados/erros';
import type { MotivoErro } from '../../core/dados/tipos';
import { AreaTexto, Aviso, Botao, Campo, cx, Entrada, Modal } from '../../ui/componentes';
import { SeletorAssunto, type Assunto } from '../../ui/SeletorAssunto';

export const erroVazio = (concursoId: string, assunto?: Partial<Assunto>): EntradaErro => ({
  concurso_id: concursoId, disciplina_id: assunto?.disciplina_id ?? '', topico_id: assunto?.topico_id ?? null,
  data: hojeIso(), afirmacao: '', gabarito: 'errado', motivo: 'nao_sabia', regra: '',
});

/** Formulário do caderno de erros. Com `aoSalvarOutro`, mostra "Salvar e anotar outro", que mantém a matéria e o tópico. */
export function FormErro({ inicial, aoSalvar, aoCancelar, aoSalvarOutro }: {
  inicial: EntradaErro; aoSalvar: (e: EntradaErro) => Promise<void>; aoCancelar: () => void; aoSalvarOutro?: (e: EntradaErro) => Promise<void>;
}) {
  const [e, setE] = useState(inicial);
  const [erro, setErro] = useState<string | null>(null);
  const [salvos, setSalvos] = useState(0);
  const tentar = async (f: () => Promise<void>) => {
    setErro(null);
    try { await f(); } catch (x) { setErro(x instanceof Error ? x.message : 'Não foi possível salvar.'); }
  };
  const enviar = (ev: FormEvent) => { ev.preventDefault(); void tentar(() => aoSalvar(e)); };
  const outro = () => tentar(async () => {
    await aoSalvarOutro!(e);
    setSalvos((n) => n + 1);
    setE({ ...erroVazio(e.concurso_id, e), data: e.data });
  });
  return (
    <form onSubmit={enviar} className="space-y-4">
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {salvos > 0 && <Aviso tipo="sucesso">{salvos === 1 ? '1 erro anotado.' : `${salvos} erros anotados.`} Pode anotar o próximo.</Aviso>}
      <SeletorAssunto concursoId={e.concurso_id} topicoOpcional valor={{ disciplina_id: e.disciplina_id, topico_id: e.topico_id }}
        aoMudar={(a) => setE({ ...e, ...a })} />
      <Campo rotulo="Afirmação (o item da questão)">
        <AreaTexto rows={6} className="min-h-36 max-h-[50vh] field-sizing-content" value={e.afirmacao} placeholder="Ex.: Pensão por morte exige 12 contribuições" onChange={(x) => setE({ ...e, afirmacao: x.target.value })} />
      </Campo>
      <div className="grid gap-3 sm:grid-cols-[auto_1fr]">
        <fieldset>
          <legend className="mb-1 text-sm font-medium">Gabarito</legend>
          <div className="flex gap-1" role="group" aria-label="Gabarito">
            {(['certo', 'errado'] as const).map((g) => (
              <Botao key={g} type="button" aria-pressed={e.gabarito === g} onClick={() => setE({ ...e, gabarito: g })}
                className={cx(e.gabarito === g && (g === 'certo' ? 'border-positivo bg-positivo/15 text-positivo' : 'border-negativo bg-negativo/15 text-negativo'))}>
                {g === 'certo' ? 'CERTO' : 'ERRADO'}
              </Botao>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1 text-sm font-medium">Por que errou</legend>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Por que errou">
            {(Object.entries(MOTIVOS_ERRO) as [MotivoErro, string][]).map(([k, v]) => (
              <Botao key={k} type="button" aria-pressed={e.motivo === k} onClick={() => setE({ ...e, motivo: k })}
                className={cx('px-2.5 py-1 text-xs', e.motivo === k && 'border-info bg-info/15 text-info')}>{v}</Botao>
            ))}
          </div>
        </fieldset>
      </div>
      <Campo rotulo="Regra certa, curta e com suas palavras">
        <AreaTexto rows={5} className="min-h-32 max-h-[50vh] field-sizing-content" value={e.regra} placeholder="Ex.: Pensão por morte NÃO tem carência" onChange={(x) => setE({ ...e, regra: x.target.value })} />
      </Campo>
      <div className="w-44"><Campo rotulo="Data"><Entrada type="date" max={hojeIso()} value={e.data} onChange={(x) => setE({ ...e, data: x.target.value })} /></Campo></div>
      <div className="flex flex-wrap justify-end gap-2">
        <Botao onClick={aoCancelar}>{salvos ? 'Fechar' : 'Cancelar'}</Botao>
        {aoSalvarOutro && <Botao onClick={outro}>Salvar e anotar outro</Botao>}
        <Botao type="submit" variante="primario">Salvar</Botao>
      </div>
    </form>
  );
}

/** Atalho para anotar erros logo depois das questões ou do cronômetro, já com a matéria e o tópico. */
export function ModalAnotarErro({ concursoId, assunto, aberto, aoFechar }: {
  concursoId: string; assunto?: Partial<Assunto>; aberto: boolean; aoFechar: () => void;
}) {
  return (
    <Modal aberto={aberto} titulo="Anotar no caderno de erros" aoFechar={aoFechar}>
      {aberto && <FormErro inicial={erroVazio(concursoId, assunto)} aoCancelar={aoFechar}
        aoSalvar={async (e) => { await anotarErro(e); aoFechar(); }} aoSalvarOutro={async (e) => { await anotarErro(e); }} />}
    </Modal>
  );
}
