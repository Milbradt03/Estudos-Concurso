import {
  BarChart3, BookOpenCheck, CalendarCheck, ClipboardList, Clock, FileText, Gauge, LayoutDashboard,
  NotebookPen, Repeat, RefreshCcw, Settings, Target, Timer, type LucideIcon,
} from 'lucide-react';

export interface ItemMenu {
  caminho: string;
  rotulo: string;
  icone: LucideIcon;
  /** Etapa do plano em que a aba passa a funcionar. */
  etapa: number;
}

export const MENU: ItemMenu[] = [
  { caminho: '/', rotulo: 'Painel', icone: LayoutDashboard, etapa: 1 },
  { caminho: '/concursos', rotulo: 'Meus concursos', icone: BookOpenCheck, etapa: 1 },
  { caminho: '/edital', rotulo: 'Edital verticalizado', icone: FileText, etapa: 2 },
  { caminho: '/ciclo', rotulo: 'Ciclo de estudos', icone: RefreshCcw, etapa: 3 },
  { caminho: '/cronometro', rotulo: 'Cronômetro', icone: Timer, etapa: 3 },
  { caminho: '/horas', rotulo: 'Horas estudadas', icone: Clock, etapa: 3 },
  { caminho: '/questoes', rotulo: 'Questões', icone: ClipboardList, etapa: 4 },
  { caminho: '/revisoes', rotulo: 'Revisões', icone: Repeat, etapa: 4 },
  { caminho: '/simulados', rotulo: 'Simulados', icone: CalendarCheck, etapa: 5 },
  { caminho: '/desempenho', rotulo: 'Desempenho', icone: Gauge, etapa: 6 },
  { caminho: '/metas', rotulo: 'Metas e planejamento', icone: Target, etapa: 5 },
  { caminho: '/diario', rotulo: 'Diário de estudos', icone: NotebookPen, etapa: 5 },
  { caminho: '/configuracoes', rotulo: 'Configurações', icone: Settings, etapa: 1 },
];

export const ICONE_APP = BarChart3;
