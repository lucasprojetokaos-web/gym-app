-- drizzle/0001 e drizzle/0002 do projeto Lovable
ALTER TABLE public.workout_sessions
  ADD COLUMN started_at timestamptz,
  ADD COLUMN ended_at timestamptz,
  ADD COLUMN improvement_note text,
  ADD COLUMN template_id uuid;
ALTER TABLE public.exercises
  ADD COLUMN started_at timestamptz,
  ADD COLUMN ended_at timestamptz;
ALTER TABLE public.exercise_sets
  ADD COLUMN completed_at timestamptz,
  ADD COLUMN rest_seconds integer;

CREATE TABLE public.pinned_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  scope text NOT NULL CHECK (scope IN ('exercise','template')),
  target text NOT NULL,
  text text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  source_session_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pinned_notes TO authenticated;
GRANT ALL ON public.pinned_notes TO service_role;
ALTER TABLE public.pinned_notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own pinned notes" ON public.pinned_notes FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE INDEX pinned_notes_user_target ON public.pinned_notes(user_id, scope, target) WHERE active;

CREATE TABLE public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.push_subscriptions TO authenticated;
GRANT ALL ON public.push_subscriptions TO service_role;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own subs" ON public.push_subscriptions FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE TABLE public.rest_alarms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  fire_at timestamptz NOT NULL,
  label text NOT NULL DEFAULT '',
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX rest_alarms_due ON public.rest_alarms (fire_at) WHERE sent_at IS NULL;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.rest_alarms TO authenticated;
GRANT ALL ON public.rest_alarms TO service_role;
ALTER TABLE public.rest_alarms ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own alarms" ON public.rest_alarms FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
