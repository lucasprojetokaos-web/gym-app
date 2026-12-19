# Funcionalidades guardadas para o futuro

Estas funcionalidades existiam no app original do Lovable (ou estavam no roadmap) e dependem de um servidor. Por isso ficam fora da versão local. O código original está preservado no commit `729eb0e` (veja `src/lib/push.ts`, `src/lib/rest-timer.ts`, `public/push-sw.js` e `supabase/migrations/`).

## Alarme do descanso com o celular bloqueado (Web Push)
- **Original:** ao iniciar o descanso, o app gravava um `rest_alarm` no banco. Um `pg_cron` chamava `/api/public/rest-alarm` a cada minuto, e o servidor enviava o push com VAPID (`@pushforge/builder`).
- **Por que ficou fora:** o iOS não permite que web apps agendem notificações locais. Só um servidor consegue avisar com a tela bloqueada.
- **Como voltar no futuro (grátis):** criar um Cloudflare Worker com Cron Trigger (ou Supabase Edge Function + pg_cron) que guarda a inscrição de push e o horário de término, e envia o push com VAPID. O app local só faz um `POST` ao iniciar o descanso.

## Login e contas
- **Original:** Supabase Auth (e-mail e senha), com RLS por `user_id`.
- **Volta junto com** um backend de sincronização, se um dia houver mais de um usuário.

## Sincronização automática entre aparelhos (iPhone ↔ PC)
- **Hoje:** é feita por backup e importação (arquivo ou GitHub).
- **Futuro:** Supabase Free (500 MB, com um "ping" para não pausar), Turso ou Firestore, sincronizando a base local (Dexie) com a nuvem.

## Roadmap original (fora do escopo de uso pessoal)
- Modo personal/aluno, convites, papéis e compartilhamento de planos.
