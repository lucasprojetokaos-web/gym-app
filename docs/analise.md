# Gym Logbook (LOG // TREINO): análise completa do app original do Lovable

Data: 19/12/2026. Base: código do projeto Lovable (commit `0642848`) rodando localmente com Supabase local.
Fontes: leitura do código; testes no navegador ([dogfood-output/report.md](../dogfood-output/report.md)) em iPhone 14 (390×844) e PC (1440×900); revisão de código; pesquisa em [docs/pesquisa.md](pesquisa.md).

---

## 1. O que o app é e como funciona

**Proposta:** é um diário pessoal de musculação para usar *na academia, entre uma série e outra*. Ele registra cargas e repetições, mostra o que você fez da última vez e acompanha a progressão e o volume semanal por músculo.

| Tela | O que faz |
|---|---|
| **Treino** (hub) | Continua o treino de hoje, começa um "treino livre" ou inicia um plano salvo. |
| **Treino** (sessão) | Mostra cada exercício como um card com a tabela de séries (kg, reps, tipo **VÁL/AQC/PREP/PAP** e status **OK/FAIL/RIR**). Também tem: "última vez" (data, melhor série e todas as séries), botão ✓ concluir (abre a escolha do descanso), cronômetro total e por exercício, notas da sessão, do exercício e da série, notas fixadas para o próximo treino ("📌 lembrar no próximo"), ordem dos exercícios e das séries por arrastar, e um resumo de tempo ao finalizar com o campo "o que melhorar". |
| **Planos** | Planos (templates) com exercícios e séries-alvo; "iniciar" copia tudo para uma sessão nova. |
| **Histórico** | Lista dos treinos com a melhor série válida de cada exercício, busca, duração e export em JSON. |
| **Relatório** | Por exercício: carga máxima e tonelagem (kg×reps) ao longo do tempo, recorde, variação e tabela. Inclui um gráfico de duração dos treinos. |
| **Volume** | Séries válidas por grupo muscular na semana (seg–dom), com mapa do corpo colorido, 16 grupos e auxiliares fracionados (0,25, 0,5 ou 1). |
| **Exercícios** (`/exercises`, sem aba) | Classifica o grupo principal e os auxiliares de cada exercício e permite arquivar. Os nomes novos recebem um grupo sugerido automaticamente por regex. |
| **Descanso** | Timer com presets de 45 s a 3 min, ±15 s, alarme sonoro em tela cheia, Wake Lock e push com o celular bloqueado. O push dependia de um servidor do Lovable com cron. |

**Tecnologia original:** TanStack Start (React 19, SSR) + Supabase (Postgres, Auth e RLS) hospedados no Lovable Cloud, mais Tailwind 4 e dnd-kit. São 11 tabelas, e todos os dados ficam na nuvem; nada é guardado no aparelho.

**Situação atual:** o banco do Lovable Cloud está **pausado**, porque os créditos acabaram, e o app publicado não funciona além da tela de login. **Seus dados de treino continuam lá dentro** (veja a seção 6).

---

## 2. Avaliação: o app cumpre a proposta?

**Resumo:** para uso pessoal, o app é **bom e acima da média em métricas**. Ele tem RIR por série, tipos de série que nem Strong/Hevy têm (preparatória, PAP) e volume semanal fracionado por músculo, algo que só RP e Fitbod fazem. O "você da última vez" e as notas para o próximo treino também são ótimos.

Há porém **três falhas de base** que comprometem a proposta de "usar na academia":

1. **Depende 100% da internet e de um backend pago.** Sem sinal, o app falha em silêncio, e com o fim dos créditos ele simplesmente parou. Na pesquisa, perda e sincronização de dados são a reclamação nº 1 desse tipo de app.
2. **Os números podem estar errados.** As séries vindas do plano contam como feitas, e a data é gravada em UTC (treino depois das 21h cai no dia seguinte). Por isso o volume semanal e o relatório (o diferencial do app) ficam inflados ou distorcidos.
3. **Registrar exige toques demais e a interface é miúda.** O cronômetro só conta se você tocar em "iniciar treino" e em "iniciar exercício" em cada exercício; RIR leva de 3 a 4 toques; os textos têm de 9 a 10 px e os botões são pequenos.

### Comparação com os melhores apps (Strong, Hevy, Alpha Progression, RP)

| Recurso | Esse app | Padrão do mercado | Importância para você |
|---|---|---|---|
| Registro rápido + "última vez" | ✅ (chips "últ.") | ✅ coluna "anterior" na linha da série | Mostrar o valor anterior **na própria linha** |
| ✓ concluir → timer automático | ⚠️ abre seletor | ✅ inicia com o último tempo usado | Alta |
| Detecção de recorde (PR) | ❌ | ✅ todos | **Alta** (barata de fazer) |
| 1RM estimado (e1RM) | ❌ (só carga máx/tonelagem) | ✅ todos | **Alta** |
| Sugestão de carga (dupla progressão) | ❌ | Alpha, Liftosaur, Boostcamp | Média/alta |
| Funciona offline | ❌ | Hevy/Strong ~sim | **Crítica** |
| Backup/restauração | ⚠️ JSON incompleto, sem importar | CSV/JSON | **Crítica** |
| Supersets, calculadora de anilhas, peso corporal | ❌ | ✅ | Baixa/média |
| Social, vídeos, IA, gamificação | ❌ | alguns | **Descartável** para uso pessoal |

### O que a ciência diz sobre as métricas do app

| Regra do app | Veredito | Ajuste recomendado |
|---|---|---|
| Volume só com séries válidas (sem aquecimento, preparatória e PAP) | ✅ correto | Contar **só as séries concluídas** |
| Auxiliar conta 0,5 série | ✅ melhor respaldo atual (Pelland et al., *Sports Med* 2026) | Manter 0,5 como padrão; 0,25 e 1 como ajuste manual |
| Faixa 10–19 = "alvo" | ✅ defensável | – |
| **20+ em vermelho = "excesso"** | ❌ **contradiz a evidência**: os ganhos continuam, com retorno decrescente, até cerca de 30 séries/semana | Mostrar 20+ em âmbar como "alto" e só alertar acima de ~30 |
| Status OK / FAIL / RIR | ⚠️ "OK" não informa nada | Um campo único de **RIR** (falha = 0), com 1 toque |
| Progresso por carga máxima e tonelagem | ⚠️ fraco: a carga máxima ignora as reps e a tonelagem sobe só por fazer mais séries | Métrica principal: **e1RM (Epley)** da melhor série válida com ≤ 12 reps; a tonelagem vira "volume de trabalho" |
| Descanso de 45 s a 3 min | ✅ adequado (Singer 2024) | Incluir 4–5 min para compostos pesados |

---

## 3. Testes (dogfood): 10 problemas encontrados

Detalhes e prints estão em [dogfood-output/report.md](../dogfood-output/report.md).

- **Alto:** as séries do plano contam como feitas no volume, histórico e relatório. A data UTC faz o treino da noite cair no dia errado. Sem internet nada é salvo, e não há nenhum aviso.
- **Médio:** os cronômetros dependem de toques manuais (o resumo sai com 00:00 por exercício e "100% em descanso"). Há campos com fonte menor que 16 px, o que faz o iPhone dar zoom, e o zoom de acessibilidade está bloqueado. 41 de 65 alvos de toque têm menos de 32 px, e 54 textos têm menos de 11 px.
- **Baixo:** o ciclo OK→FAIL→RIR exige vários toques. No PC, a interface é a versão de celular esticada. Há um erro de React no console do gráfico. O total de "séries válidas" soma as frações dos auxiliares.

## 4. Revisão de código

| # | Problema | Onde |
|---|---|---|
| 1 | Data do treino gravada em UTC | `src/lib/db.ts:96`, `:109`, `workout.tsx:92` |
| 2 | Séries planejadas contadas como feitas | `src/lib/db.ts:156` + volume/histórico/relatório |
| 3 | Exercício renomeado não entra na lista de nomes e fica "não classificado" | `workout.tsx:398` |
| 4 | Iniciar pelo plano não é uma operação única e ignora erros (~1,6 s, com 2 idas ao servidor por exercício) | `src/lib/db.ts:186` |
| 5 | As gravações ignoram erros e se perdem offline | `workout.tsx:440` e similares |
| 6 | O export JSON não é um backup: faltam os planos e as classificações, e não há importação | `history.tsx:90` |

## 5. Design (celular e PC)

**O que funciona:** a identidade "terminal" (grafite + verde-limão + fonte mono) é marcante e combina com o tema. A hierarquia por cor (verde = válida, âmbar = RIR, vermelho = falha) é clara. O mapa corporal é um ótimo diferencial.

**O que melhorar:**
- **Legibilidade na academia:** os rótulos de 9–10 px em MAIÚSCULAS com espaçamento largo são difíceis de ler de relance. Rótulos devem ter no mínimo 11–12 px, e os números (kg e reps) devem ser grandes (≥ 18 px).
- **Alvos de toque:** botões ✓, tipo, status e excluir com pelo menos 44 px de altura. O ✓ concluir deve ser o maior botão da linha.
- **Campos com 16 px ou mais**, para o iPhone não dar zoom, e remover `user-scalable=no`.
- **Densidade do card de exercício:** cada card empilha 6 faixas antes das séries (título, cronômetro, "lembrar no próximo", "última vez", "+ observação", cabeçalho). O ideal é juntar tudo numa linha de cabeçalho e num menu "⋯".
- **Uma linha por série:** `# | anterior | kg | reps | RIR | ✓`, com o tipo da série (AQC/PREP/PAP) indicado pelo número da série (toque para trocar), como no Strong e no Hevy.
- **Confirmações:** trocar o `confirm()` do navegador por "desfazer" ao apagar séries, e deixar diálogo próprio só para excluir treino ou plano.
- **PC:** usar uma barra lateral no lugar das abas inferiores e mostrar histórico, relatório e volume em 2 colunas.
- **Gráfico 20+ em vermelho:** trocar por âmbar ("alto"), de acordo com a pesquisa.

## 6. O que é descartável

| Item | Por quê |
|---|---|
| ~48 componentes shadcn/ui e ~30 dependências (radix, cmdk, vaul, embla, react-hook-form, zod, date-fns…) | Nenhum é usado; só o `sonner` aparece |
| TanStack Start com SSR, nitro e o servidor Cloudflare do Lovable | O app inteiro já roda no cliente (`ssr: false` em todas as rotas). Um app estático é mais simples e pode ser hospedado de graça |
| Broker de sessão do editor Lovable, reporter de erros, `AGENTS.md`, `.lovable/`, `drizzle/` + `supabase/migrations` duplicados | São infraestrutura do Lovable |
| Colunas legadas `secondary_group` e `secondary_factor` | Foram substituídas por `secondaries` (jsonb) |
| `getOrCreateTodaySession`, `moveItem`, `suggestMuscleGroup` e `suggestSecondaryGroup` no cliente | Código morto ou duplicado do SQL |
| Metas de SEO, OG image e canonical em cada rota | O app é pessoal e tem `noindex` |
| `roadmap.md` (personal/aluno, convites, papéis) | Fora da proposta de uso pessoal |
| Push com o celular bloqueado via servidor + cron a cada minuto | Exige um backend sempre ligado. Opcional; veja a pergunta 1 |
| Cronômetro por exercício com iniciar/finalizar manual | Pode ser derivado automaticamente do horário em que cada série foi concluída |

---

## 7. Perguntas

### 1) Preciso de banco de dados para usar no iPhone? Existe opção gratuita?

**Não precisa.** O app pode guardar tudo **no próprio iPhone** (IndexedDB) e funcionar como um app instalado pela opção "Adicionar à Tela de Início" do Safari. Isso funciona sem internet, sem conta e sem custo:
- Apps adicionados à Tela de Início ficam **fora da regra do Safari que apaga dados de sites após 7 dias sem uso**, e o iOS 17+ dá a cada app web até cerca de 60% do disco.
- Mesmo assim, a Apple não garante que os dados nunca serão apagados. Por isso o app novo teria **backup/restauração em arquivo** (um toque, salvo no app Arquivos ou no iCloud Drive) e um lembrete de backup.
- **Hospedagem gratuita:** GitHub Pages. O site só serve para instalar e atualizar o app; depois disso ele abre offline.

**Se quiser nuvem/sincronização (opcional), todas estas opções têm plano gratuito:**

| Opção | Plano grátis | Ponto de atenção |
|---|---|---|
| **Supabase Free** (o mesmo tipo de banco do Lovable) | 500 MB, 2 projetos | **Pausa após 7 dias sem uso** (reativa com 1 clique); dá para evitar com um "ping" automático |
| Firebase Spark (Firestore) | 1 GB, 50 mil leituras/dia | Exigiria reescrever as consultas |
| Cloudflare D1 / Turso / Neon | 5 GB / 5 GB / 0,5–1 GB | Precisam de uma API própria |

Recomendação: **local-first** (dados no iPhone + backup em arquivo) agora, com a opção de ligar um backup no Supabase gratuito depois.

### 2) Dá para rodar localmente no iPhone?

**Sim, como app web instalado (PWA).** Depois de abrir uma vez com internet e adicionar à Tela de Início, ele roda **inteiro no iPhone, offline**, com ícone e tela cheia como um app nativo.

Um app **nativo de verdade** (Xcode/Capacitor) exige um Mac. Com Apple ID gratuito, ele expira a cada 7 dias; para não expirar, a conta de desenvolvedor custa US$ 99/ano. Não vale a pena para esse caso.

**Limitação no iPhone sem servidor:** não existe notificação agendada local para web apps. Ou seja, o alarme do descanso com o **celular bloqueado** só funciona com um servidor de push. Com o app aberto (tela mantida acesa durante o descanso), o alarme visual e sonoro funciona normalmente.
