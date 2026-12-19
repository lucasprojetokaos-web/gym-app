import { supabase } from "@/integrations/supabase/client";

export type SetStatus = "normal" | "failure" | "rir";
export type SetKind = "warmup" | "prep" | "pap" | "valid";

export const SET_KINDS: SetKind[] = ["valid", "warmup", "prep", "pap"];
export const SET_KIND_LABEL: Record<SetKind, string> = {
  valid: "VÁL",
  warmup: "AQC",
  prep: "PREP",
  pap: "PAP",
};
export const SET_KIND_FULL: Record<SetKind, string> = {
  valid: "válida",
  warmup: "aquecimento",
  prep: "preparatória",
  pap: "potenciação pós-ativação",
};

export interface WorkoutSession {
  id: string;
  user_id: string;
  date: string;
  note: string | null;
  created_at: string;
  started_at: string | null;
  ended_at: string | null;
  improvement_note: string | null;
  template_id: string | null;
}

export interface Exercise {
  id: string;
  session_id: string;
  user_id: string;
  name: string;
  note: string | null;
  position: number;
  created_at: string;
  started_at: string | null;
  ended_at: string | null;
}

export interface ExerciseSet {
  id: string;
  exercise_id: string;
  user_id: string;
  position: number;
  weight: number;
  reps: number;
  status: SetStatus;
  set_kind: SetKind;
  rir: number | null;
  note: string | null;
  created_at: string;
  completed_at: string | null;
  rest_seconds: number | null;
}

export interface WorkoutTemplate {
  id: string;
  user_id: string;
  name: string;
  position: number;
  created_at: string;
}

export interface TemplateExercise {
  id: string;
  template_id: string;
  user_id: string;
  name: string;
  note: string | null;
  position: number;
}

export interface TemplateSet {
  id: string;
  template_exercise_id: string;
  user_id: string;
  position: number;
  weight: number;
  reps: number;
  set_kind: SetKind;
}

export async function getUserId(): Promise<string> {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error("not authenticated");
  return data.user.id;
}

export async function getOrCreateTodaySession(): Promise<WorkoutSession> {
  const userId = await getUserId();
  const today = new Date().toISOString().slice(0, 10);
  const { data: existing } = await supabase
    .from("workout_sessions")
    .select("*")
    .eq("user_id", userId)
    .eq("date", today)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (existing) return existing as WorkoutSession;
  const { data, error } = await supabase
    .from("workout_sessions")
    .insert({ user_id: userId, date: today })
    .select()
    .single();
  if (error) throw error;
  return data as WorkoutSession;
}

export async function createBlankSession(): Promise<WorkoutSession> {
  const userId = await getUserId();
  const today = new Date().toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from("workout_sessions")
    .insert({ user_id: userId, date: today })
    .select()
    .single();
  if (error) throw error;
  return data as WorkoutSession;
}

/** Copia os exercícios e séries alvo de um template para uma sessão. */
export async function applyTemplateToSession(templateId: string, sessionId: string, startPosition = 0) {
  const userId = await getUserId();
  const { data: tmplExercises, error } = await supabase
    .from("template_exercises")
    .select("id, name, note, position, template_sets(position, weight, reps, set_kind)")
    .eq("template_id", templateId)
    .order("position", { ascending: true });
  if (error) throw error;

  const list = (tmplExercises ?? []) as any[];
  for (let i = 0; i < list.length; i++) {
    const te = list[i];
    const { data: created, error: exErr } = await supabase
      .from("exercises")
      .insert({
        session_id: sessionId,
        user_id: userId,
        name: te.name,
        note: te.note ?? null,
        position: startPosition + i,
      })
      .select()
      .single();
    if (exErr) throw exErr;
    const sets = ((te.template_sets ?? []) as any[]).sort((a, b) => a.position - b.position);
    if (sets.length > 0) {
      const { error: setErr } = await supabase.from("exercise_sets").insert(
        sets.map((s, idx) => ({
          exercise_id: (created as any).id,
          user_id: userId,
          position: idx,
          weight: s.weight,
          reps: s.reps,
          set_kind: s.set_kind,
          status: "normal",
        })),
      );
      if (setErr) throw setErr;
    }
  }
}

export type OrderableTable = "exercises" | "exercise_sets" | "template_exercises" | "template_sets";

/** Regrava as posições (0..n-1) na ordem informada. */
export async function persistOrder(table: OrderableTable, ids: string[]): Promise<void> {
  const results = await Promise.all(
    ids.map((id, i) => supabase.from(table).update({ position: i }).eq("id", id)),
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) throw failed.error;
}

/** Move um item da lista para cima/baixo e regrava as posições (0..n-1). */
export async function moveItem(
  table: OrderableTable,
  items: { id: string }[],
  index: number,
  dir: -1 | 1,
): Promise<void> {
  const target = index + dir;
  if (index < 0 || target < 0 || target >= items.length) return;
  const next = items.slice();
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved);
  await persistOrder(table, next.map((i) => i.id));
}

export async function startSessionFromTemplate(templateId: string): Promise<WorkoutSession> {
  const session = await createBlankSession();
  await supabase.from("workout_sessions").update({ template_id: templateId }).eq("id", session.id);
  await applyTemplateToSession(templateId, session.id);
  return { ...session, template_id: templateId };
}
