# Plano das etapas 4 e 5: Gym Logbook local no iPhone

Data: 19/12/2026. Este plano depende da sua validação antes de eu começar a produção.

---

## A. Seus dados antigos (Lovable Cloud)

**Situação:** tentei reativar o banco pela API do Lovable (`enable_database`), mas ele continua **pausado** (`503 database_paused`). Com o banco pausado, nenhuma consulta funciona. Por isso também **não consigo ler os últimos resultados** de cada exercício agora: eles estão dentro desse banco. Os dados **não foram apagados**; só estão bloqueados.

**Caminho gratuito:**
- No plano Free, o Lovable dá uma **cota mensal de Cloud** que **renova todo dia 1º do mês, às 00:00 UTC**. A próxima renovação é em **01/01/2027**.
- Depois que a cota renova, o banco **não volta sozinho**. Você precisa abrir o projeto no Lovable e clicar em **Wake up**, em **More → Cloud → Overview**. Fonte: [docs Lovable – sem créditos](https://docs.lovable.dev/introduction/out-of-credits), [pausar/remover banco](https://docs.lovable.dev/features/database-pause-remove).
- Feito isso, me avise. Em uma única rodada eu:
  1. exporto **todos** os dados (treinos, séries, planos, classificações e notas) para um arquivo JSON importável no app novo;
  2. gero a **planilha** (.xlsx) com o **último resultado de cada exercício** no último mês de treino: data, carga, reps, RIR, melhor série e e1RM;
  3. importo tudo no app novo, para você não precisar digitar nada.
- A exportação gasta muito pouco da cota. Depois dela, o Lovable pode voltar a pausar sem problema.

**Enquanto isso:** o app novo é construído e testado com dados de exemplo. A importação fica pronta e testada com o formato do banco antigo, que eu já recriei localmente.

---

## B. Os dados são apagados automaticamente no iPhone?

**Não, no uso normal com o app adicionado à Tela de Início.**
- A regra do Safari que apaga dados de sites depois de 7 dias **não vale** para apps adicionados à Tela de Início. Eles têm um contador próprio de **dias de uso**, ou seja, contam apenas os dias em que você abre o app. Por isso, **ficar semanas sem abrir (como agora, viajando) não apaga nada**.
- O app novo também pede ao iOS **armazenamento persistente** (`navigator.storage.persist()`). Esse pedido é concedido justamente para apps da Tela de Início e protege contra a limpeza automática por espaço.

**O que ainda pode apagar os dados (risco real, mas raro):**
1. Remover o ícone da Tela de Início ou usar "Limpar histórico e dados de sites".
2. iPhone **quase sem espaço**: o iOS pode liberar armazenamento e não dá garantia formal.
3. Trocar ou restaurar o iPhone: a Apple **não garante** que os dados de web apps vão junto no backup do iCloud.
4. Abrir pelo **Safari** em vez do ícone: os dois armazenamentos são separados, e os dados do Safari estão sujeitos à regra dos 7 dias.

Como não há garantia formal, seguem 3 soluções **sem banco de dados externo**:

| | **1. Backup em arquivo (iCloud Drive)** | **2. Backup automático no seu GitHub** | **3. App nativo com dados no iCloud** |
|---|---|---|---|
| Como funciona | Botão "Fazer backup" abre o menu Compartilhar do iOS → "Salvar em Arquivos" → iCloud Drive. O app lembra você (ex.: a cada 3 treinos ou 7 dias) e mostra "último backup: há X dias". Para restaurar, você escolhe o arquivo. | Ao finalizar cada treino (com internet), o app grava um arquivo JSON num **repositório privado seu no GitHub**, com histórico de versões. Para restaurar, um toque baixa a última versão. | Empacotar o app como app iOS de verdade (Capacitor), com os dados em arquivo dentro do app, que entra no backup do iCloud do iPhone |
| Custo | Grátis | Grátis | **Mac + US$ 99/ano** (ou reinstalar a cada 7 dias com Apple ID gratuito) |
| Automático? | Não: 1–2 toques, com lembrete | **Sim** | Sim |
| Configuração | Nenhuma | Uma vez: criar um token do GitHub e colar no app | Xcode, assinatura, publicação via TestFlight |
| Funciona offline | Sim (o backup sai quando você toca) | O treino sim; o backup é enviado quando houver internet | Sim |
| Risco | Esquecer de fazer o backup | Token guardado no aparelho (permissão só para 1 repositório) | Complexidade e custo |
| Veredito | **Base obrigatória**: simples e sempre disponível | **Melhor custo-benefício** como camada automática | Não compensa para uso pessoal |

**Recomendação: 1 + 2 juntas.** O arquivo manual fica sempre disponível e não depende de nada. O GitHub faz a cópia automática sem você precisar lembrar. O GitHub não é um banco de dados: é só um arquivo versionado na sua própria conta, e ela já vai hospedar o app.

---

## C. O que fica de fora (guardado para o futuro)

Estas funções dependem de servidor e não funcionam com o app só local. Ficam documentadas em `docs/futuro.md`, junto com o código original preservado no histórico do git (commit `729eb0e`):

- **Alarme do descanso com o celular bloqueado (Web Push):** exige um servidor que envie a notificação na hora certa. O aviso com som e tela cheia continua funcionando com o app aberto.
- **Login e contas (Supabase Auth):** não é necessário num app pessoal local.
- **Sincronização entre aparelhos em tempo real** (iPhone ↔ PC). O PC pode abrir o app e importar um backup, mas não sincroniza sozinho.
- O roadmap de personal/aluno, convites e papéis.

---

## D. Arquitetura do app novo

| Parte | Escolha | Por quê |
|---|---|---|
| Base | Vite + React 19 + TypeScript (app estático, sem servidor) | Remove o SSR, o nitro e o Cloudflare do Lovable |
| Rotas | TanStack Router com rotas por hash (`#/treino`) | Funciona no GitHub Pages e na Tela de Início sem configuração extra |
| Dados | **IndexedDB via Dexie** + `useLiveQuery` | Local, rápido e offline; substitui o Supabase e o React Query |
| Offline/instalação | Service worker (vite-plugin-pwa), manifest `standalone` | Abre sem internet; atualiza sozinho quando houver internet |
| Visual | Tailwind 4, mantendo a identidade "terminal" (grafite + verde-limão + mono) | Pedido de manter a cara; foco em legibilidade |
| Bibliotecas | dnd-kit (ordenar), recharts (gráficos), sonner (avisos) | Só o que é usado; sai o resto (~30 pacotes e 48 componentes) |
| Hospedagem | **GitHub Pages** com deploy automático (GitHub Actions) | Grátis; cada push publica |

**Modelo de dados local** (simplificado a partir das 11 tabelas):
- `sessions` (data local, notas, início/fim, "o que melhorar")
- `exercises` e `sets`. Uma série tem: kg, reps, tipo (válida/aquecimento/preparatória/PAP), **RIR único** (falha = 0, vazio = não informado), nota, **concluída em** e descanso.
- `catalog`: nome do exercício, grupo principal, auxiliares com fração e arquivado.
- `templates` com exercícios e séries-alvo, `pinnedNotes` e `settings` (descanso padrão, último backup, GitHub).
- Saem `push_subscriptions`, `rest_alarms` e as colunas legadas.

---

## E. Correções (os 6 achados da revisão + testes)

| # | Problema | Correção |
|---|---|---|
| 1 | Data em UTC | Data **local** do aparelho em todo o app |
| 2 | Séries do plano contadas como feitas | Só contam séries **concluídas** (✓) em volume, histórico, relatório e PRs. As séries do plano aparecem como "alvo" |
| 3 | Exercício renomeado fica sem classificação | O catálogo é atualizado em toda criação e renomeação, com sugestão automática de grupo muscular |
| 4 | Iniciar plano lento e sem tratar erros | Operação única (transação local): instantânea, e tudo ou nada |
| 5 | Gravações perdidas offline | Tudo é local, então não há o que perder. Erro raro de armazenamento → aviso visível |
| 6 | Export não é backup | Backup completo + **importação** (solução B) + importação do formato antigo do Lovable |
| – | Cronômetros manuais | Tempo de treino e de exercício **calculado automaticamente** pelos horários das séries concluídas; sem botões "iniciar" |
| – | 20+ séries em vermelho | 20–30 em âmbar ("alto"); alerta só acima de 30 |
| – | Erro de React no gráfico | Corrigido |

## F. Melhorias de funcionalidade (com base na pesquisa)

1. **Valores anteriores na linha da série**: a coluna "anterior" mostra a carga e as reps da mesma série no último treino, e um toque copia os valores.
2. **✓ concluir → timer de descanso automático** com o último tempo usado naquele exercício. Os presets passam a ir de 45 s a **5 min**, com ±15 s. O timer guarda o horário de término, então continua certo se o app for para segundo plano. Wake Lock mantém a tela acesa e o fim é avisado com som e tela cheia.
3. **e1RM (Epley)** da melhor série válida com até 12 reps, como métrica principal do relatório. A tonelagem vira "volume de trabalho".
4. **Recordes (PR)**: um selo 🏆 na série que bater o recorde de e1RM ou de carga×reps do exercício, e um resumo de recordes ao finalizar o treino.
5. **Sugestão de progressão (dupla progressão)**: quando todas as séries válidas atingem o topo da faixa de reps do plano, o app sugere +2,5 kg (ou +1 kg em exercícios isolados).
6. **RIR em 1 toque**: botões 0 (falha), 1, 2, 3 e 4+.
7. **Desfazer** em vez de `confirm()` ao apagar série ou exercício. Para apagar treino ou plano, um diálogo próprio.
8. O resto do que já existe é mantido: notas fixadas, mapa corporal, ordenação por arrastar, tipos de série, auxiliares fracionados, histórico com busca, classificação de exercícios.

## G. Design

- **Celular:** campos com 16 px ou mais (sem zoom automático do iPhone), alvos de toque de pelo menos 44 px, rótulos de 12 px ou mais, e kg/reps em 18 px ou mais. O ✓ concluir é o maior botão da linha. O cabeçalho do card de exercício fica em 1 linha, com o restante num menu "⋯". O zoom de acessibilidade volta a funcionar.
- **PC:** barra lateral no lugar das abas inferiores. Histórico, relatório e volume em 2 colunas, e o treino em uma coluna central confortável.
- **Abas:** Treino · Planos · Histórico · Progresso (relatório + volume) · Ajustes (exercícios, backup, preferências).

---

## H. Como vou executar e testar (etapas 4 e 5)

1. **Base:** novo projeto estático, camada de dados Dexie com **testes unitários** (data local, volume, e1RM, PRs, progressão, backup e importação, incluindo o formato antigo).
2. **Telas:** reescrever uma a uma, reaproveitando a lógica boa do original.
3. **Verificação contínua:** `/run` para abrir o app e conferir cada tela, depois `/code-review` e `/simplify` em cada bloco grande, corrigindo o que aparecer.
4. **Testes no navegador (Playwright)**, em tela de iPhone e de PC:
   - fluxo completo de treino: plano → treino → séries → descanso → finalizar → histórico/progresso;
   - **modo avião** (offline) e recarregar a página sem internet;
   - backup e restauração;
   - fuso horário noturno;
   - tamanhos de fonte e de toque.
5. **GitHub:** você cria o repositório `gym-logbook` pelo formulário que eu envio (privado por padrão). Eu faço o push e configuro o **GitHub Pages** com deploy automático. Observação: no plano gratuito do GitHub, o Pages exige repositório **público**, mas os dados ficam só no seu iPhone, nunca no repositório. A alternativa é usar Cloudflare Pages com repositório privado.
6. **Entrega:** link do app, passo a passo para instalar no iPhone (Safari → Compartilhar → Adicionar à Tela de Início), configuração opcional do backup no GitHub, e a análise final da revisão com o que foi corrigido.
7. **Em 01/01/2027:** você clica em "Wake up" no Lovable, eu exporto os dados, gero a planilha e importo no app novo.
