import {
  BarChart3, BookOpenCheck, CalendarCheck, ClipboardList, Clock, FileText, Gauge, LayoutDashboard,
  NotebookPen, NotebookText, Repeat, RefreshCcw, Settings, Target, Timer, type LucideIcon,
} from 'lucide-react';

export interface ItemMenu {
  caminho: string;
  rotulo: string;
  icone: LucideIcon;
}

export const MENU: ItemMenu[] = [
  { caminho: '/', rotulo: 'Painel', icone: LayoutDashboard },
  { caminho: '/concursos', rotulo: 'Meus concursos', icone: BookOpenCheck },
  { caminho: '/edital', rotulo: 'Edital verticalizado', icone: FileText },
  { caminho: '/ciclo', rotulo: 'Ciclo de estudos', icone: RefreshCcw },
  { caminho: '/cronometro', rotulo: 'Cronômetro', icone: Timer },
  { caminho: '/horas', rotulo: 'Horas estudadas', icone: Clock },
  { caminho: '/questoes', rotulo: 'Questões', icone: ClipboardList },
  { caminho: '/erros', rotulo: 'Caderno de erros', icone: NotebookText },
  { caminho: '/revisoes', rotulo: 'Revisões', icone: Repeat },
  { caminho: '/simulados', rotulo: 'Simulados', icone: CalendarCheck },
  { caminho: '/desempenho', rotulo: 'Desempenho', icone: Gauge },
  { caminho: '/metas', rotulo: 'Metas e planejamento', icone: Target },
  { caminho: '/diario', rotulo: 'Diário de estudos', icone: NotebookPen },
  { caminho: '/configuracoes', rotulo: 'Configurações', icone: Settings },
];

export const ICONE_APP = BarChart3;
