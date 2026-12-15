# Estudos Concurso

Plataforma pessoal de gestão e acompanhamento de estudos para concursos públicos:
edital verticalizado, cronômetro, horas, questões, revisões espaçadas, simulados,
metas, diário, diagnóstico de desempenho e Índice de Preparação.

Funciona offline (os dados ficam no aparelho) e sincroniza pela nuvem
entre navegador, celular e desktop.

## Situação atual: etapa 7 de 7 (todas as etapas entregues)

| Etapa | Conteúdo | Situação |
| --- | --- | --- |
| 1 | Fundação: tema escuro/claro, menu, banco local, concursos e bancas, backup | Concluída |
| 2 | Importação do edital em PDF e edital verticalizado | Concluída |
| 3 | Cronômetro e horas estudadas | Concluída |
| 4 | Questões e revisões espaçadas | Concluída |
| 5 | Simulados, metas e diário | Concluída |
| 6 | Incidência da banca, diagnóstico, Índice de Preparação, dashboard completo | Concluída |
| 7 | Login, sincronização na nuvem, PWA, instalador desktop, exportação PDF/Excel | Concluída |

## Como rodar

Requisitos: [Node.js](https://nodejs.org) 22 ou superior.

```bash
npm install
npm run dev        # abre em http://localhost:5173
```

Outros comandos:

```bash
npm test           # testes automatizados
npm run typecheck  # verificação de tipos
npm run build      # versão de produção em dist/
npm run preview    # serve a versão de produção
npm run desktop:dev    # app de computador em modo de desenvolvimento (precisa de Rust)
npm run desktop:build  # gera o instalador do sistema atual
```

## Instalar

### Celular e computador (app instalável / PWA)

O sistema é um PWA: depois de publicado num endereço `https`, pode ser instalado e funciona
sem internet (o service worker guarda o app; os dados já ficam no aparelho).

- **Android (Chrome):** abra o endereço → menu ⋮ → *Instalar app* (ou *Adicionar à tela inicial*).
- **iPhone/iPad (Safari):** abra o endereço → Compartilhar → *Adicionar à Tela de Início*.
- **Computador (Chrome/Edge):** ícone de instalar na barra de endereço.

Para publicar: `npm run build` gera a pasta `dist/`, que pode ser servida por qualquer
hospedagem estática com https (Netlify, Vercel ou Cloudflare Pages conectados a este
repositório, por exemplo). Cada aparelho tem o próprio banco local; para ter os mesmos dados
em todos, use backup/restauração (ou a sincronização na nuvem, quando ativada).

### App de computador (Windows, macOS, Linux)

Feito com [Tauri](https://tauri.app) (pasta `src-tauri/`). Para gerar os instaladores sem instalar
nada: no GitHub, abra **Actions → Instaladores desktop → Run workflow**. Ao terminar, os arquivos
ficam num rascunho em **Releases**: `.msi`/`-setup.exe` (Windows), `.dmg` (macOS), `.AppImage`/`.deb`
(Linux). Os instaladores não são assinados digitalmente: o Windows pode mostrar o aviso do
SmartScreen (*Mais informações → Executar assim mesmo*) e o macOS pede para abrir pelo clique
direito → *Abrir* na primeira vez. No app de computador, backups e relatórios são salvos na pasta
Downloads.

## Exportar relatórios

Em Configurações → *Exportar relatórios*: planilha Excel (uma aba por relatório) ou PDF com
resumo e Índice de Preparação, edital verticalizado, "o que estudar agora", horas, questões,
revisões, simulados e diário do concurso selecionado. Os números são os mesmos das telas.

## Importar o edital

Em **Edital verticalizado → Importar edital (PDF)**, escolha o PDF. O arquivo é lido no próprio
aparelho: o sistema localiza o conteúdo programático (blocos "CONHECIMENTOS ..."), separa as
disciplinas (nomes em maiúsculas seguidos de dois-pontos) e os tópicos numerados (1, 1.1, 1.1.1),
ignorando números de leis e anos. Tudo aparece numa tela de conferência, ao lado do texto
original, para corrigir antes de salvar. Avisos indicam o que precisa de atenção (por exemplo,
a numeração 15.4 repetida no edital do INSS 2022). Para PDFs digitalizados, cole o texto.

No edital do INSS 2022 o importador encontra 7 disciplinas e 101 tópicos e subtópicos
(teste automatizado em `src/core/edital/parser.test.ts`).

## Cronômetro e horas

- O cronômetro exige disciplina e tópico do edital do concurso selecionado. Cada ação
  (iniciar, pausar, continuar, finalizar, descartar) é gravada na hora no banco local, então
  a sessão sobrevive a fechar o navegador, recarregar a página ou ficar sem internet.
- A duração efetiva soma só os trechos em andamento: o tempo pausado nunca conta.
- Só uma sessão pode ficar aberta por vez; o relógio aparece no topo de todas as abas.
- Sessões podem ser lançadas e corrigidas manualmente (com tempo efetivo para descontar pausas);
  toda correção fica registrada na auditoria.
- Na aba Horas: hoje, semana (segunda a domingo), mês, total, por concurso, por disciplina e
  tópico, distribuição diária, por dia da semana, evolução mensal, comparação de períodos e a
  proporção de horas de cada disciplina frente ao tamanho dela no edital.
- Sessões que passam da meia-noite contam no dia em que começaram.

## Questões

- Cada lançamento informa disciplina (tópico opcional), banca, origem, data, acertos, erros e
  em branco; o total é a soma, então nunca fica inconsistente.
- O aproveitamento líquido segue a regra da banca do concurso. No CEBRASPE um erro anula um
  acerto: 6 certas, 3 erradas e 1 em branco dão (6 − 3) ÷ 10 = 30%.
- Por disciplina e por tópico, resultados com menos de 10 questões aparecem marcados como
  "poucos dados" e não recebem cor de avaliação.

## Animação de conquista

Quando uma conquista do painel é obtida (por exemplo, ao finalizar a primeira sessão ou completar 3 dias seguidos),
aparece na hora uma animação com a medalha e confete, em qualquer aba. Várias de uma vez aparecem em sequência.
As conquistas que já existiam quando o app é aberto pela primeira vez num aparelho não são comemoradas de novo.
Quem pede menos movimento no sistema vê o aviso sem a animação.

## Caderno de erros

Menu **Caderno de erros**: cada questão errada (ou acertada no chute) vira uma anotação com matéria e tópico do
edital, a afirmação resumida, o gabarito (certo/errado), o motivo do erro (não sabia, confundiu, leu rápido,
pegadinha, chute) e a regra certa com as suas palavras.

- A regra é relida 1, 7 e 30 dias depois do erro ("Lembrei" avança; "Errei de novo" soma um erro e recomeça).
- A regra errada 3 vezes ou mais vira **prioridade de teoria**. O caderno também mostra os tópicos com mais erros.
- Depois de lançar questões com erro, ou de finalizar uma sessão no cronômetro, o app oferece anotar na hora, já com a
  matéria e o tópico. "Salvar e anotar outro" mantém a matéria para anotar vários seguidos.
- O menu e a aba Revisões avisam quantas regras há para reler. A tabela `erros` (esquema versão 3) sincroniza com a nuvem.

## Revisões espaçadas

- O primeiro estudo de um tópico (sessão no cronômetro, lançamento manual ou marcar como
  Estudado no edital) cria as revisões. Padrão: 7, 14, 24, 34, 44 e 54 dias, todos contados a
  partir do primeiro estudo; uma revisão feita com atraso não empurra as seguintes.
- Se você lançar depois uma sessão com data anterior, as revisões ainda não feitas são
  reagendadas a partir dela.
- Os intervalos são editáveis por concurso em Configurações → Revisões espaçadas, com opção de
  reagendar as pendentes.
- Ao concluir uma revisão você pode informar questões resolvidas: elas viram um lançamento na
  aba Questões (origem "Revisão N") e o percentual fica no histórico da revisão.
- Revisão vencida muda o tópico para "Revisão pendente"; concluída, para "Revisado".
- Avisos: contador no menu, cartão no painel e, se ativado em Configurações, uma notificação do
  navegador por dia.

## Simulados

- Agende um simulado ou uma série semanal (ex.: 8 sábados seguidos). Simulados podem ser
  adiados, editados ou cancelados; os atrasados continuam na lista até você registrar ou cancelar.
- O resultado é informado por disciplina (certos, errados, em branco). A nota líquida é
  calculada pela regra da banca para cada disciplina, para cada prova (P1, P2) e no total.
- Os mínimos do edital (INSS 2022: P1 ≥ 10, P2 ≥ 21, total ≥ 36) só são conferidos quando o
  simulado tem exatamente o número de itens de cada prova; em simulados menores aparece
  "não se aplica", para não comparar notas de tamanhos diferentes.

## Metas, planejamento e diário

- Metas semanais (segunda a domingo) de horas, questões, revisões e simulados, gerais ou por
  disciplina, com o progresso calculado dos registros reais. Dá para ver semanas anteriores.
- Horas planejadas por dia da semana, comparadas com as horas estudadas em cada dia.
- Diário: anotações por data e tipo (aprendi, difícil, dúvida, reforçar…), ligadas opcionalmente
  a disciplina e tópico, com busca que ignora acentos e filtros por tipo e disciplina.

## Desempenho, incidência e Índice de Preparação

- **Incidência da banca:** vem só de provas anteriores que você cadastra (banca, órgão, ano,
  total de itens e link da fonte) e classifica por tópico do edital. Nada é estimado nem
  importado de sites de questões. Abaixo de 30 itens classificados aparecem só as contagens,
  marcadas como "dados insuficientes"; todo percentual vem acompanhado da amostra
  ("12 de 240 itens em 2 provas").
- **O que preciso estudar agora?** Ordem: revisões vencidas, pontos fracos (10+ questões e
  menos de 60% de acertos), tópicos começados, tópicos estudados com menos de 10 questões e,
  por fim, não iniciados na ordem do edital. A incidência só desempata quando há amostra.
- **Índice de Preparação (0–100):** média ponderada de cobertura do edital (30), desempenho
  líquido em questões (30, só com 30+ questões), revisões em dia (15), últimos 3 simulados (15)
  e constância nos últimos 14 dias (10). Componentes sem dados ficam fora e os pesos são
  reescalados; com menos de 2 componentes aparece "dados insuficientes". Os pesos são editáveis.
  É um indicador interno, não uma previsão de aprovação.

## Incidência de referência da Cebraspe no edital

Para concursos da Cebraspe (Cespe), cada tópico do edital verticalizado mostra quanto das questões da disciplina costuma cair nele: **Muito cobrado** (10% ou mais), **Médio** (4% a 10%) ou **Pouco cobrado** (abaixo de 4%). A ordenação "Mais cobrados na banca" coloca os tópicos de maior incidência primeiro.

- Os percentuais estão em `src/core/referencias/incidenciaCebraspe.ts`, copiados sem ajustes do [e-book Técnico do Seguro Social (INSS) da Estratégia Concursos, 2025](https://mkt.estrategia.com/concursos/wp-content/uploads/sites/2/2025/02/E-book-Tecnico-do-Seguro-Social-INSS.pdf). Raciocínio Lógico usa o artigo [INSS: análise estatística](https://www.estrategiaconcursos.com.br/blog/inss-analise-estatistica/), cujos assuntos seguem o edital. Cada disciplina guarda a amostra informada pela fonte.
- Os assuntos são ligados aos tópicos pelo texto. Um assunto encontrado num tópico e nos subtópicos dele conta só no tópico mais alto; encontrado em vários tópicos independentes, o percentual é dividido igualmente.
- O botão de gráfico ao lado de cada disciplina mostra a tabela da fonte, os tópicos ligados e os assuntos sem tópico próprio (como "Reescrita de frases").
- São estimativas de terceiros, não previsão da prova. A contagem feita por você na aba Desempenho → Incidência continua separada.

## Ciclo de estudos

Para quem estuda por ciclo em vez de cronograma (menu **Ciclo de estudos**):

- O ciclo é uma sequência de blocos (disciplina, minutos e observação). Ao terminar o último bloco, recomeça do primeiro e conta uma volta.
- O botão "Usar o ciclo sugerido" monta o ciclo de 20 h para o INSS (15 blocos) com as disciplinas do edital. O tempo de cada matéria é proporcional ao número de itens dela na prova de Técnico do Seguro Social de 2022 (Cebraspe, 120 itens: Específicos 70, Português 14, Constitucional 10, Administrativo 10, Ética 6, Informática 5, Raciocínio lógico 5), com pelo menos 1 h por matéria. Quem já tem um ciclo vê essa tabela no Resumo e pode trocar pelo botão "Aplicar nova distribuição" (pede confirmação e recomeça do bloco 1). Depois dá para editar, reordenar, incluir e remover blocos.
- O tempo do bloco atual vem das sessões do cronômetro (ou lançadas à mão) da disciplina do bloco, desde que o bloco começou, incluindo a sessão em andamento. Se o cronômetro já estava rodando quando o bloco começou, conta a parte depois do início do bloco. "Iniciar cronômetro" no ciclo pergunta antes a disciplina (já vem a do bloco), o tópico e a observação. Na tela Cronômetro, a disciplina do bloco atual já vem escolhida e há um aviso quando a disciplina escolhida não conta no ciclo. Também dá para lançar tempo só no ciclo, sem entrar nas horas, em horas e minutos (ex.: 01:24).
- Quando o bloco é cumprido, o app avisa e oferece "Concluir e ir para o próximo". Dá para pular, voltar um bloco, ir direto a qualquer bloco ou recomeçar.
- O painel mostra o bloco atual, quanto falta e o próximo. O ciclo fica na tabela `ciclos` (esquema versão 2 do IndexedDB) e sincroniza com a nuvem como os demais registros.

## Login e sincronização na nuvem (Supabase)

- Uso sem login continua funcionando 100% no aparelho. Com login (Configurações → *Conta e
  sincronização na nuvem*), os dados vão para o projeto Supabase e chegam aos outros aparelhos.
- Preparação do banco (uma vez): no Supabase, *SQL Editor → New query*, cole
  `supabase/schema.sql` e clique em *Run*. O script cria a tabela `registros`, as regras de
  segurança (cada conta só lê e grava os próprios registros) e o gatilho de conflitos.
- Funcionamento: ao entrar, a cada 2 minutos, quando a internet volta e ao fechar o app, o
  aparelho primeiro recebe o que mudou na nuvem e depois envia o que mudou nele. Exclusões são
  lógicas e também sincronizam.
- Conflitos: se dois aparelhos alterarem o mesmo registro, vale a alteração mais recente
  (data/hora da alteração; empate → maior versão). A versão descartada fica no histórico de
  auditoria do aparelho. A regra é aplicada no próprio banco, então vale mesmo com aparelhos
  sincronizando ao mesmo tempo. Depende do relógio dos aparelhos estar certo.
- Conta trocada no mesmo aparelho: o app pede confirmação antes de juntar os dados.
- Configuração: URL e chave pública do projeto ficam em `src/core/sync/nuvem.ts` e podem ser
  trocadas pelas variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_KEY`. A chave *publishable*
  é pública; nunca coloque a chave *secret/service_role* no app.
- Ao publicar o app num endereço próprio, cadastre esse endereço em Supabase → *Authentication →
  URL Configuration* (*Site URL* e *Redirect URLs*) para o link de confirmação de e-mail voltar ao app.
- Os pesos personalizados do Índice e o tema ficam por aparelho.

### Projeto pausado

O plano gratuito do Supabase pausa o projeto depois de 7 dias sem uso, e o app passa a mostrar
"Sem conexão com a nuvem". Para voltar: entre em supabase.com/dashboard, abra o projeto e clique em
**Restore project** (leva alguns minutos). O agendamento `.github/workflows/manter-nuvem-ativa.yml`
faz uma consulta a cada 3 dias para evitar a pausa.

## Onde ficam os dados

Os dados são gravados no banco do navegador (IndexedDB) do aparelho em que o sistema
foi aberto. Só vão para a internet se você entrar na sua conta (sincronização).

- **Backup:** Configurações → *Fazer backup agora* gera um arquivo `.json` com todos os
  dados (inclusive o PDF do edital e o histórico de alterações). Guarde-o fora do computador.
- **Restaurar:** Configurações → *Restaurar backup…*. O modo *Mesclar* mantém os dados atuais
  e acrescenta os do backup sem duplicar; *Substituir tudo* deixa exatamente como no arquivo.
  Antes de restaurar, o sistema baixa automaticamente uma cópia do estado atual.
- **Proteção:** em Configurações, use *Proteger armazenamento* para pedir ao navegador que
  nunca apague os dados para liberar espaço.

## Organização do código

```
src/
  core/
    dados/      tipos das tabelas, banco Dexie, repositório com auditoria, regras de concursos
    calculos/   funções puras e testadas (pontuação líquida, mínimos, datas)
    backup/     geração, validação e restauração de backup
  modulos/      uma pasta por aba do menu
  ui/           layout, menu lateral, tema e componentes visuais
```

Todo registro tem `id` (UUID gerado no aparelho), `criado_em`, `atualizado_em`,
`excluido_em` (exclusão lógica), `versao` e `dispositivo_origem`, usados na
sincronização sem duplicatas. Toda alteração é registrada na tabela `auditoria`.

A proposta de arquitetura completa está no documento compartilhado do projeto.
