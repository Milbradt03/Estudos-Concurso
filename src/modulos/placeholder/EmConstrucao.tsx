import { useLocation } from 'react-router-dom';
import { MENU } from '../../ui/navegacao';
import { TituloPagina, Vazio } from '../../ui/componentes';

/** Abas planejadas para etapas seguintes: dizem claramente quando passam a funcionar. */
export function EmConstrucao() {
  const { pathname } = useLocation();
  const item = MENU.find((m) => m.caminho === pathname);
  return (
    <>
      <TituloPagina titulo={item?.rotulo ?? 'Página'} />
      <Vazio
        titulo={`Disponível na etapa ${item?.etapa ?? '?'}`}
        texto="Esta aba ainda não foi implementada. Ela só será liberada quando estiver conectada ao banco de dados e testada."
      />
    </>
  );
}
