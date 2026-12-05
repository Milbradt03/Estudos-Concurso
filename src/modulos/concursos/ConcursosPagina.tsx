import { useLiveQuery } from 'dexie-react-hooks';
import { Archive, ArchiveRestore, CheckCircle2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { db } from '../../core/dados/db';
import {
  atualizarConcurso, carregarEntrada, criarConcurso, definirStatus, excluirConcurso, selecionarConcurso,
  type ConcursoEntrada,
} from '../../core/dados/concursos';
import { ativos } from '../../core/dados/repositorio';
import type { Concurso } from '../../core/dados/tipos';
import { Botao, Card, Etiqueta, Modal, TituloPagina, Vazio } from '../../ui/componentes';
import { useConcursoAtivo } from '../../ui/useConcursoAtivo';
import { diasAte, formatarData } from '../../core/calculos/datas';
import { entradaVazia, FormConcurso } from './FormConcurso';

type Edicao = { novo: true; entrada: ConcursoEntrada } | { novo: false; id: string; entrada: ConcursoEntrada };

export function ConcursosPagina() {
  const ativo = useConcursoAtivo();
  const [edicao, setEdicao] = useState<Edicao | null>(null);
  const [excluindo, setExcluindo] = useState<Concurso | null>(null);
  const [mostrarArquivados, setMostrarArquivados] = useState(false);

  const dados = useLiveQuery(async () => {
    const concursos = ativos(await db.concursos.toArray()).sort((a, b) => a.criado_em.localeCompare(b.criado_em));
    const bancas = new Map((await db.bancas.toArray()).map((b) => [b.id, b.nome]));
    const provas = ativos(await db.provas_config.toArray());
    return { concursos, bancas, provas };
  }, []);

  if (!dados) return null;
  const lista = dados.concursos.filter((c) => (mostrarArquivados ? true : c.status === 'ativo'));
  const arquivados = dados.concursos.filter((c) => c.status === 'arquivado').length;

  const salvar = async (e: ConcursoEntrada) => {
    if (!edicao) return;
    if (edicao.novo) await criarConcurso(e);
    else await atualizarConcurso(edicao.id, e);
    setEdicao(null);
  };

  return (
    <>
      <TituloPagina
        titulo="Meus concursos"
        descricao="Cada concurso tem edital, horas, questões, revisões e estatísticas próprios. Nada é somado entre concursos."
        acoes={
          <Botao variante="primario" onClick={() => setEdicao({ novo: true, entrada: entradaVazia() })}>
            <Plus size={16} /> Novo concurso
          </Botao>
        }
      />

      {dados.concursos.length === 0 ? (
        <Vazio
          titulo="Nenhum concurso cadastrado"
          texto="Comece cadastrando o INSS. Você pode preencher automaticamente com as regras do edital de 2022."
          acao={<Botao variante="primario" onClick={() => setEdicao({ novo: true, entrada: entradaVazia() })}>Cadastrar concurso</Botao>}
        />
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            {lista.map((c) => {
              const provas = dados.provas.filter((p) => p.concurso_id === c.id).sort((a, b) => a.ordem - b.ordem);
              const dias = c.data_prova ? diasAte(c.data_prova) : null;
              const eAtivo = ativo?.id === c.id;
              return (
                <Card key={c.id} className={eAtivo ? 'ring-2 ring-info/50' : ''}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="mt-1.5 h-3 w-3 shrink-0 rounded-full" style={{ background: c.cor }} />
                      <div className="min-w-0">
                        <h2 className="truncate text-lg font-semibold">{c.nome}</h2>
                        <p className="text-sm text-suave">{[c.cargo, c.instituicao].filter(Boolean).join(' · ') || 'Sem cargo informado'}</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      {eAtivo && <Etiqueta cor="info">Selecionado</Etiqueta>}
                      {c.status === 'arquivado' && <Etiqueta cor="neutro">Arquivado</Etiqueta>}
                    </div>
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <dt className="text-suave">Banca</dt>
                      <dd>{dados.bancas.get(c.banca_id) ?? '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-suave">Data da prova</dt>
                      <dd>
                        {c.data_prova ? formatarData(c.data_prova) : 'Não divulgada'}
                        {dias !== null && dias >= 0 && <span className="ml-1 text-alerta">({dias} dias)</span>}
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-suave">Provas</dt>
                      <dd>{provas.map((p) => `${p.nome} (${p.num_itens} itens${p.nota_minima !== null ? `, mín. ${p.nota_minima}` : ''})`).join('; ')}</dd>
                    </div>
                  </dl>
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-borda pt-4">
                    {!eAtivo && c.status === 'ativo' && (
                      <Botao onClick={() => selecionarConcurso(c.id)}><CheckCircle2 size={16} /> Selecionar</Botao>
                    )}
                    <Botao onClick={async () => setEdicao({ novo: false, id: c.id, entrada: await carregarEntrada(c.id) })}>
                      <Pencil size={16} /> Editar
                    </Botao>
                    {c.status === 'ativo' ? (
                      <Botao onClick={() => definirStatus(c.id, 'arquivado')}><Archive size={16} /> Arquivar</Botao>
                    ) : (
                      <Botao onClick={() => definirStatus(c.id, 'ativo')}><ArchiveRestore size={16} /> Reativar</Botao>
                    )}
                    <Botao variante="fantasma" className="text-negativo" onClick={() => setExcluindo(c)}>
                      <Trash2 size={16} /> Excluir
                    </Botao>
                  </div>
                </Card>
              );
            })}
          </div>
          {arquivados > 0 && (
            <button className="mt-4 text-sm text-info underline" onClick={() => setMostrarArquivados((v) => !v)}>
              {mostrarArquivados ? 'Ocultar arquivados' : `Mostrar arquivados (${arquivados})`}
            </button>
          )}
        </>
      )}

      <Modal aberto={!!edicao} titulo={edicao?.novo ? 'Novo concurso' : 'Editar concurso'} aoFechar={() => setEdicao(null)}>
        {edicao && (
          <FormConcurso
            key={edicao.novo ? 'novo' : edicao.id}
            inicial={edicao.entrada}
            novo={edicao.novo}
            aoSalvar={salvar}
            aoCancelar={() => setEdicao(null)}
          />
        )}
      </Modal>

      <Modal aberto={!!excluindo} titulo="Excluir concurso" aoFechar={() => setExcluindo(null)} largura="max-w-md">
        <p className="text-sm">
          Excluir <strong>{excluindo?.nome}</strong>? O concurso some das telas, mas os registros continuam guardados no
          banco e nos backups. Se quiser apenas tirá-lo da lista, prefira <em>Arquivar</em>.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Botao onClick={() => setExcluindo(null)}>Cancelar</Botao>
          <Botao
            variante="perigo"
            onClick={async () => {
              if (excluindo) await excluirConcurso(excluindo.id);
              setExcluindo(null);
            }}
          >
            Excluir
          </Botao>
        </div>
      </Modal>
    </>
  );
}
