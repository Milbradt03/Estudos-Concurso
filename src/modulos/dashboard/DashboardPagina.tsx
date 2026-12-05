import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { db } from '../../core/dados/db';
import { ativos } from '../../core/dados/repositorio';
import { diasAte, formatarData } from '../../core/calculos/datas';
import { Botao, Card, TituloPagina, Vazio } from '../../ui/componentes';
import { useConcursoAtivo } from '../../ui/useConcursoAtivo';

const INDICADORES_FUTUROS: [string, number][] = [
  ['Conclusão do edital', 2],
  ['Horas estudadas', 3],
  ['Horas na semana', 3],
  ['Questões resolvidas', 4],
  ['Acertos', 4],
  ['Revisões pendentes', 4],
  ['Próximo simulado', 5],
  ['Metas semanais', 5],
  ['Índice de preparação', 6],
];

export function DashboardPagina() {
  const ativo = useConcursoAtivo();
  const detalhes = useLiveQuery(async () => {
    if (!ativo) return null;
    const banca = await db.bancas.get(ativo.banca_id);
    const provas = ativos(await db.provas_config.where('concurso_id').equals(ativo.id).toArray()).sort((a, b) => a.ordem - b.ordem);
    const regra = await db.concurso_regras.where('concurso_id').equals(ativo.id).first();
    return { banca, provas, regra };
  }, [ativo?.id, ativo?.versao]);

  if (ativo === undefined) return null;
  if (ativo === null) {
    return (
      <>
        <TituloPagina titulo="Dashboard" />
        <Vazio
          titulo="Cadastre seu primeiro concurso"
          texto="O painel mostra os indicadores do concurso selecionado. Comece pelo INSS."
          acao={<Link to="/concursos"><Botao variante="primario">Ir para Meus concursos</Botao></Link>}
        />
      </>
    );
  }

  const dias = ativo.data_prova ? diasAte(ativo.data_prova) : null;
  const totalItens = detalhes?.provas.reduce((a, p) => a + p.num_itens, 0) ?? 0;

  return (
    <>
      <TituloPagina titulo="Dashboard" descricao={[ativo.nome, ativo.cargo].filter(Boolean).join(' – ')} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <p className="text-sm text-suave">Prova</p>
          <p className="mt-1 text-2xl font-semibold">{dias === null ? '—' : dias >= 0 ? `${dias} dias` : 'Realizada'}</p>
          <p className="mt-1 text-xs text-suave">{ativo.data_prova ? formatarData(ativo.data_prova) : 'Data ainda não divulgada'}</p>
        </Card>
        <Card>
          <p className="text-sm text-suave">Banca</p>
          <p className="mt-1 text-2xl font-semibold">{detalhes?.banca?.nome ?? '—'}</p>
          {detalhes?.banca && (
            <p className="mt-1 text-xs text-suave">
              {detalhes.banca.regra_pontuacao.erro < 0 ? 'Um erro anula um acerto' : 'Erro não desconta'}
            </p>
          )}
        </Card>
        <Card>
          <p className="text-sm text-suave">Itens na prova</p>
          <p className="mt-1 text-2xl font-semibold">{totalItens}</p>
          <p className="mt-1 text-xs text-suave">{detalhes?.provas.map((p) => `${p.nome.split(' ')[0]}: ${p.num_itens}`).join(' · ')}</p>
        </Card>
        <Card>
          <p className="text-sm text-suave">Mínimos para aprovação</p>
          <p className="mt-1 text-2xl font-semibold">{detalhes?.regra?.nota_minima_total ?? '—'} <span className="text-sm font-normal text-suave">pts no total</span></p>
          <p className="mt-1 text-xs text-suave">
            {detalhes?.provas.filter((p) => p.nota_minima !== null).map((p) => `${p.nome.split(' ')[0]} ≥ ${p.nota_minima}`).join(' · ') || 'Sem mínimo por prova'}
          </p>
        </Card>
      </div>

      <h2 className="mb-3 mt-8 text-sm font-medium uppercase tracking-wide text-suave">Indicadores das próximas etapas</h2>
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {INDICADORES_FUTUROS.map(([nome, etapa]) => (
          <div key={nome} className="rounded-lg border border-dashed border-borda p-3">
            <p className="text-sm">{nome}</p>
            <p className="mt-1 text-xs text-suave">Etapa {etapa}</p>
          </div>
        ))}
      </div>
    </>
  );
}
