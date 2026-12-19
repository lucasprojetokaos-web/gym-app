# Dogfood Report: Gym Logbook (LOG // TREINO) — versão original do Lovable

| Field | Value |
|-------|-------|
| **Date** | 2026-12-19 |
| **App URL** | http://localhost:5173 (código original, Supabase local) |
| **Session** | gym |
| **Scope** | App completo — iPhone 390×844 e desktop 1440×900 |

## Summary

| Severity | Count |
|----------|-------|
| Critical | 0 |
| High | 3 |
| Medium | 3 |
| Low | 4 |
| **Total** | **10** |

## Issues

### ISSUE-001: Séries planejadas (do plano) contam como feitas no volume, histórico e relatório

| Field | Value |
|-------|-------|
| **Severity** | high |
| **Category** | functional |
| **URL** | /volume, /history, /report |
| **Repro Video** | N/A (reproduzido por script Playwright, prints a cada passo) |

**Description**

Ao iniciar um treino a partir de um plano, as séries-alvo são criadas como séries reais (status OK, sem `concluída`). Se você não as fizer (ou deixar 0 kg × 0), elas entram no volume semanal, no histórico ("0kg × 0") e no relatório ("recorde 0kg", sessão contada). O volume semanal fica inflado e a progressão distorcida.

**Repro Steps**

1. Criar plano 'Push A' com Supino (2 séries), Desenvolvimento e Elevação lateral (1 série cada, 0×0) — ![](screenshots/mobile-01-plano.png)
2. Iniciar o treino pelo plano e concluir só 1 série do supino — ![](screenshots/mobile-02-sessao.png)
3. Abrir Volume: 5,5 séries válidas, peito 2, delt. lateral 1 etc. mesmo sem ter feito essas séries — ![](screenshots/mobile-07-volume.png)
4. Histórico mostra 'DESENVOLVIMENTO MILITAR 0kg × 0' e o relatório 'recorde 0kg / 1 sessão' — ![](screenshots/mobile-07-history.png) ![](screenshots/mobile-07-report.png)

---

### ISSUE-002: Data do treino gravada em UTC — à noite o treino cai no dia errado

| Field | Value |
|-------|-------|
| **Severity** | high |
| **Category** | functional |
| **URL** | /workout |
| **Repro Video** | N/A (reproduzido por script Playwright, prints a cada passo) |

**Description**

A data da sessão usa `new Date().toISOString()` (UTC). No Brasil (UTC−3), qualquer treino iniciado depois das 21h é gravado no dia seguinte; o card 'continuar treino de hoje' e a semana do volume também usam essa data. Reproduzido emulando um fuso adiantado: aparelho em 20/12/2026, sessão gravada como 2026-12-19.

**Repro Steps**

1. Com o aparelho num fuso diferente de UTC, tocar em 'treino livre'
2. **Observe:** campo data mostra o dia UTC, não o dia local — ![](screenshots/issue-tz.png)

---

### ISSUE-003: Sem internet o app não registra nada (falha silenciosa)

| Field | Value |
|-------|-------|
| **Severity** | high |
| **Category** | functional |
| **URL** | /workout |
| **Repro Video** | N/A (reproduzido por script Playwright, prints a cada passo) |

**Description**

Toda ação faz requisição ao Supabase. Offline, tocar '+ série' não cria a linha e nenhum erro aparece; recarregar a página dá erro de conexão (não há service worker de cache). Academias costumam ter sinal ruim — e é exatamente o cenário de uso principal.

**Repro Steps**

1. Abrir um treino, adicionar 'Agachamento'
2. Ficar offline e tocar '+ série' — nada acontece, sem aviso — ![](screenshots/issue-offline.png)
3. Recarregar: página de erro do navegador — ![](screenshots/issue-offline-reload.png)

---

### ISSUE-004: Cronômetros dependem de toques manuais e o resumo fica sem sentido

| Field | Value |
|-------|-------|
| **Severity** | medium |
| **Category** | ux |
| **URL** | /workout |
| **Repro Video** | N/A (reproduzido por script Playwright, prints a cada passo) |

**Description**

Concluir uma série inicia o descanso, mas não inicia o treino: o topo continua 'TOTAL 00:00 · INICIAR TREINO'. O tempo por exercício só conta se você tocar 'iniciar exercício' em cada um. Resultado típico do resumo: todos os exercícios 00:00, 'tempo parado' como pior item, e no relatório '0 min de média · 100% em descanso'.

**Repro Steps**

1. Concluir a 1ª série sem tocar 'iniciar treino' — topo continua em 00:00 — ![](screenshots/mobile-04-timer.png)
2. Finalizar: resumo com exercícios em 00:00 — ![](screenshots/mobile-06-finalizado.png)
3. Relatório → duração: 'média 0min · em descanso 100%' — ![](screenshots/mobile-07-report.png)

---

### ISSUE-005: Campos com fonte < 16px (zoom automático no iPhone) e zoom bloqueado

| Field | Value |
|-------|-------|
| **Severity** | medium |
| **Category** | accessibility |
| **URL** | todas |
| **Repro Video** | N/A (reproduzido por script Playwright, prints a cada passo) |

**Description**

11 campos na tela de treino têm fonte menor que 16px (ex.: 'observação', seletores, 'buscar ou criar'); no Safari iOS isso faz a página dar zoom ao tocar no campo. Além disso o viewport usa `user-scalable=no`, que impede ampliar o texto (problema de acessibilidade).

**Repro Steps**

1. Abrir um treino no iPhone 14 e medir os campos — ![](screenshots/mobile-02-sessao.png)

---

### ISSUE-006: Alvos de toque e textos muito pequenos para uso na academia

| Field | Value |
|-------|-------|
| **Severity** | medium |
| **Category** | accessibility |
| **URL** | /workout |
| **Repro Video** | N/A (reproduzido por script Playwright, prints a cada passo) |

**Description**

Na tela de treino, 41 de 65 controles têm menos de 32px (Apple recomenda 44pt) e 54 textos têm menos de 11px (rótulos de 9–10px, como '+ OBS', 'TIPO', 'STATUS'). Difícil de acertar com a mão suada entre séries.

**Repro Steps**

1. Tela de treino em 390×844 — ![](screenshots/mobile-02-sessao.png)

---

### ISSUE-007: Ciclo de status OK → FAIL → RIR exige vários toques e esconde o RIR

| Field | Value |
|-------|-------|
| **Severity** | low |
| **Category** | ux |
| **URL** | /workout |
| **Repro Video** | N/A (reproduzido por script Playwright, prints a cada passo) |

**Description**

Para registrar RIR 2 são necessários 3–4 toques (OK→FAIL→RIR, abrir o seletor, escolher 2). 'OK' não diz nada sobre a proximidade da falha.

**Repro Steps**

1. Tocar duas vezes em 'OK' para chegar em 'RIR 1' — ![](screenshots/mobile-05-rir.png)

---

### ISSUE-008: No PC o layout é a versão de celular esticada

| Field | Value |
|-------|-------|
| **Severity** | low |
| **Category** | visual |
| **URL** | todas (1440×900) |
| **Repro Video** | N/A (reproduzido por script Playwright, prints a cada passo) |

**Description**

Coluna de 672px no meio da tela e a barra de abas de celular esticada nos 1440px de largura, com as abas muito separadas. Relatório e histórico não aproveitam a tela.

**Repro Steps**

1. Abrir qualquer tela em 1440×900 — ![](screenshots/desktop-02-sessao.png) ![](screenshots/desktop-07-volume.png)

---

### ISSUE-009: Erro de React no console no gráfico do relatório

| Field | Value |
|-------|-------|
| **Severity** | low |
| **Category** | console |
| **URL** | /report |
| **Repro Video** | N/A (reproduzido por script Playwright, prints a cada passo) |

**Description**

`Each child in a list should have a unique "key" prop … passed a child from Line` — o `dot` customizado do gráfico retorna `<circle>` sem key.

**Repro Steps**

1. Abrir Relatório e escolher um exercício; ver o console

---

### ISSUE-010: Total de 'séries válidas' soma frações de músculos auxiliares

| Field | Value |
|-------|-------|
| **Severity** | low |
| **Category** | content |
| **URL** | /volume |
| **Repro Video** | N/A (reproduzido por script Playwright, prints a cada passo) |

**Description**

O cabeçalho mostra '5.5 séries válidas' quando só 4 séries foram registradas: ele soma as frações (0,5 de tríceps etc.). Também usa ponto decimal ('5.5') enquanto a lista usa vírgula ('1,5').

**Repro Steps**

1. Abrir Volume após o treino — ![](screenshots/mobile-07-volume.png)

---

