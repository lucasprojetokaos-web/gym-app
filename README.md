# Academy Of Weights (AOW)

App pessoal de registro de musculação. Funciona **offline**, guarda tudo **no próprio aparelho** e não depende de servidor, conta ou banco de dados pago.

## O que faz

- Treinos a partir de planos ou livres: carga, reps, tipo de série (válida, aquecimento, preparatória, PAP), RIR e notas.
- Mostra a série anterior, sugere a carga de hoje (dupla progressão) e marca recordes (1RM estimado e maior carga).
- Timer de descanso com alarme em tela cheia; cada exercício lembra o seu tempo.
- Duração do treino e de cada exercício, calculada sozinha pelos horários das séries.
- Histórico, gráficos de progresso, volume semanal por grupo muscular (mapa do corpo) e duração dos treinos.
- Lembretes fixados para o próximo treino (por exercício ou por plano).
- Backup em arquivo (iCloud Drive) e backup automático opcional num repositório privado do GitHub.

## Instalar no iPhone

1. Abra o endereço do app no **Safari**.
2. Toque em **Compartilhar** → **Adicionar à Tela de Início**.
3. Abra sempre pelo ícone. Assim o app roda em tela cheia e offline, e o iOS **não apaga os dados**. Pelo Safari comum, o iOS pode apagá-los após 7 dias sem uso.

## Não perder os dados

Os dados ficam só neste aparelho. Use pelo menos uma destas opções:

- **Backup em arquivo**: Ajustes → *salvar backup* → *Salvar em Arquivos* → iCloud Drive. O app avisa quando o último backup estiver antigo.
- **Backup automático no GitHub** (grátis): crie um repositório **privado** (ex.: `treino-backup`) e um token em
  [github.com/settings/personal-access-tokens](https://github.com/settings/personal-access-tokens/new) com acesso só a esse repositório
  e permissão **Contents: Read and write**. Em Ajustes → *Backup automático no GitHub*, informe `dono/repositorio` e o token.
  A cada treino finalizado o backup é enviado (ou quando a internet voltar). O token fica só no aparelho.

Para trocar de celular: instale o app no novo aparelho e use *restaurar* (arquivo ou GitHub).
*Restaurar* também aceita o export do app antigo do Lovable.

## Desenvolvimento

```bash
npm install
```

```bash
npm run dev
```

```bash
npm test
```

```bash
npm run test:e2e
```

Stack: Vite, React 19, TypeScript, TanStack Router (rotas por hash), Dexie (IndexedDB), Tailwind 4, vite-plugin-pwa.
A cada push na `main`, o GitHub Actions roda os testes e publica no GitHub Pages (`.github/workflows/pages.yml`).

Documentos: [análise](docs/analise.md) · [pesquisa](docs/pesquisa.md) · [plano](docs/plano.md) · [ideias para o futuro](docs/futuro.md).
