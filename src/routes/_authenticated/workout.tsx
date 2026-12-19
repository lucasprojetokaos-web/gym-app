import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  SET_KINDS,
  SET_KIND_FULL,
  SET_KIND_LABEL,
  type Exercise,
  type ExerciseSet,
  type SetKind,
  type SetStatus,
  type WorkoutSession,
  type WorkoutTemplate,
  applyTemplateToSession,
  createBlankSession,
  startSessionFromTemplate,
  getUserId,
} from "@/lib/db";
import { toast } from "sonner";
import { Plus, Trash2, X, LogOut } from "lucide-react";
import { SortableList, SortableRow, DragHandle, useOptimisticReorder } from "@/components/SortableList";
import { RirField, selectAllOnFocus } from "@/components/RirField";
import { TimerBar, RestOverlays } from "@/components/WorkoutTimers";
import { PinnedNotes } from "@/components/PinnedNotes";
import { openRestPicker, useNow } from "@/lib/rest-timer";
import { computeTiming, fmtDuration, intervalSecs } from "@/lib/timing";

export const Route = createFileRoute("/_authenticated/workout")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Treino de hoje — LOG // TREINO" },
      { name: "description", content: "Registro rápido de séries, cargas e repetições direto da academia." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Treino de hoje — LOG // TREINO" },
      { property: "og:description", content: "Registro rápido de séries, cargas e repetições." },
    ],
  }),
  validateSearch: (s: Record<string, unknown>): { sid?: string } =>
    typeof s.sid === "string" ? { sid: s.sid } : {},
  component: WorkoutPage,
});

const STATUS_ORDER: SetStatus[] = ["normal", "failure", "rir"];
const STATUS_LABEL: Record<SetStatus, string> = { normal: "OK", failure: "FAIL", rir: "RIR" };

function WorkoutPage() {
  const navigate = useNavigate();
  const { sid } = Route.useSearch();

  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="max-w-2xl mx-auto px-4 pt-4">
      <header className="flex items-center justify-between mb-4">
        <h1 className="mono text-sm font-bold">
          <span className="text-primary">LOG</span>
          <span className="text-muted-foreground"> // </span>
          <span>TREINO</span>
        </h1>
        <div className="flex gap-1">
          {sid && (
            <button
              onClick={() => navigate({ to: "/workout", search: {} })}
              className="mono text-[10px] uppercase tracking-widest px-2 py-1.5 border border-border rounded text-muted-foreground hover:text-foreground"
            >
              ← início
            </button>
          )}
          <button onClick={signOut} className="p-1.5 border border-border rounded text-muted-foreground hover:text-foreground" aria-label="sair">
            <LogOut size={14} />
          </button>
        </div>
      </header>
      {sid ? <SessionEditor sessionId={sid} key={sid} /> : <WorkoutHub />}
    </div>
  );
}

function WorkoutHub() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const today = new Date().toISOString().slice(0, 10);

  const { data: todaySessions = [] } = useQuery({
    queryKey: ["today-sessions", today],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("workout_sessions")
        .select("id, date, created_at, exercises(id, name)")
        .eq("date", today)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as { id: string; created_at: string; exercises: { id: string; name: string }[] }[];
    },
  });

  const { data: templates = [], isLoading } = useQuery({
    queryKey: ["templates-hub"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("workout_templates")
        .select("id, name, position, template_exercises(name)")
        .order("position", { ascending: true })
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as { id: string; name: string; template_exercises: { name: string }[] }[];
    },
  });

  async function run(fn: () => Promise<{ id: string }>) {
    if (busy) return;
    setBusy(true);
    try {
      const s = await fn();
      qc.invalidateQueries();
      navigate({ to: "/workout", search: { sid: s.id } });
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }

  const ongoing = todaySessions.filter((s) => s.exercises.length > 0);

  return (
    <div className="space-y-4 pb-6">
      {ongoing.map((s) => (
        <button
          key={s.id}
          onClick={() => navigate({ to: "/workout", search: { sid: s.id } })}
          className="w-full text-left bg-panel border border-primary rounded-md p-3 hover:bg-panel-2"
        >
          <div className="mono text-[10px] uppercase tracking-widest text-primary">▶ continuar treino de hoje</div>
          <div className="mono text-xs text-muted-foreground mt-1 truncate">
            {s.exercises.length} exercício(s) · {s.exercises.map((e) => e.name).join(" · ")}
          </div>
        </button>
      ))}

      <div className="grid grid-cols-2 gap-2">
        <button
          disabled={busy}
          onClick={() => run(createBlankSession)}
          className="bg-panel border border-border rounded-md p-3 text-left hover:border-primary disabled:opacity-50"
        >
          <div className="mono text-xs font-bold uppercase tracking-wide">treino livre</div>
          <div className="mono text-[10px] text-muted-foreground mt-1">sessão em branco</div>
        </button>
        <button
          onClick={() => navigate({ to: "/templates" })}
          className="bg-panel border border-border rounded-md p-3 text-left hover:border-primary"
        >
          <div className="mono text-xs font-bold uppercase tracking-wide text-primary">+ novo plano</div>
          <div className="mono text-[10px] text-muted-foreground mt-1">criar e salvar</div>
        </button>
      </div>

      <section>
        <h2 className="mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">// planos</h2>
        {isLoading ? (
          <div className="mono text-xs text-muted-foreground">carregando…</div>
        ) : templates.length === 0 ? (
          <div className="mono text-xs text-muted-foreground border border-dashed border-border rounded-md p-3">
            nenhum plano salvo ainda
          </div>
        ) : (
          <div className="space-y-2">
            {templates.map((t) => (
              <div key={t.id} className="bg-panel border border-border rounded-md p-3 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <div className="mono text-sm font-semibold uppercase tracking-wide truncate">{t.name}</div>
                  <div className="mono text-[10px] text-muted-foreground truncate">
                    {t.template_exercises.length} exercício(s)
                    {t.template_exercises.length > 0 && " · " + t.template_exercises.map((e) => e.name).join(" · ")}
                  </div>
                </div>
                <button
                  disabled={busy}
                  onClick={() => run(() => startSessionFromTemplate(t.id))}
                  className="mono text-[11px] uppercase tracking-widest px-3 py-2 bg-primary text-primary-foreground rounded disabled:opacity-50"
                >
                  iniciar
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

type LastSet = { weight: number; reps: number; status: SetStatus; rir: number | null; set_kind: SetKind; position: number };

function LastPerformance({ name, exerciseId, sessionDate }: { name: string; exerciseId: string; sessionDate: string }) {
  const [open, setOpen] = useState(false);
  const { data: last, isLoading } = useQuery({
    queryKey: ["last-perf", name, exerciseId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exercises")
        .select("id, created_at, workout_sessions!inner(date, created_at), exercise_sets(weight, reps, status, rir, set_kind, position)")
        .ilike("name", name.replace(/[%_]/g, "\\$&"))
        .neq("id", exerciseId)
        .lte("workout_sessions.date", sessionDate)
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      const rows = (data ?? []).filter((r: any) => (r.exercise_sets ?? []).length > 0);
      rows.sort((a: any, b: any) =>
        b.workout_sessions.date.localeCompare(a.workout_sessions.date) || b.created_at.localeCompare(a.created_at),
      );
      const r: any = rows[0];
      if (!r) return null;
      const sets = [...(r.exercise_sets as LastSet[])].sort((a, b) => a.position - b.position);
      return { date: r.workout_sessions.date as string, sets };
    },
    staleTime: 60_000,
  });

  if (isLoading) return null;
  if (!last) {
    return <div className="mono text-[10px] uppercase tracking-widest text-muted-foreground/70 px-3 py-1 border-b border-border">primeira vez registrado</div>;
  }
  const valid = last.sets.filter((s) => s.set_kind === "valid");
  const best = valid.reduce<LastSet | null>((acc, s) => (!acc || s.weight > acc.weight || (s.weight === acc.weight && s.reps > acc.reps) ? s : acc), null);
  const [y, m, d] = last.date.split("-");
  const fmt = (s: LastSet) => `${s.weight}×${s.reps}${s.status === "failure" ? "F" : s.status === "rir" ? ` @${s.rir}` : ""}`;

  return (
    <div className="border-b border-border bg-panel-2/40">
      <button onClick={() => setOpen((o) => !o)} className="w-full text-left px-3 py-1.5 mono text-[10px] uppercase tracking-widest text-muted-foreground flex gap-2">
        <span className="text-foreground/80">últ. {d}/{m}{y !== String(new Date().getFullYear()) ? `/${y.slice(2)}` : ""}</span>
        <span className="truncate flex-1">
          {valid.length} válida(s){best && <> · melhor <span className="text-primary">{best.weight}kg × {best.reps}</span></>}
        </span>
        <span>{open ? "▴" : "▾"}</span>
      </button>
      {open && (
        <div className="px-3 pb-2 flex flex-wrap gap-1">
          {last.sets.map((s, i) => (
            <span
              key={i}
              data-status={s.status}
              className={`mono text-[11px] px-1.5 py-0.5 border rounded set-chip ${s.set_kind === "valid" ? "border-border text-foreground" : "border-border/50 text-muted-foreground"}`}
            >

              {s.set_kind !== "valid" && <span className="opacity-70">{SET_KIND_LABEL[s.set_kind]} </span>}
              {fmt(s)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function SessionEditor({ sessionId }: { sessionId: string }) {
  const qc = useQueryClient();
  const { data: session } = useQuery({
    queryKey: ["session", sessionId],
    queryFn: async () => {
      const { data, error } = await supabase.from("workout_sessions").select("*").eq("id", sessionId).single();
      if (error) throw error;
      return data as WorkoutSession;
    },
  });

  const { data: exercises = [] } = useQuery({
    queryKey: ["exercises", sessionId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exercises")
        .select("*")
        .eq("session_id", sessionId)
        .order("position", { ascending: true })
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data as Exercise[];
    },
  });

  const reorderExercises = useOptimisticReorder<Exercise>(["exercises", sessionId], "exercises");

  async function patchSession(patch: Partial<WorkoutSession>) {
    await supabase.from("workout_sessions").update(patch).eq("id", sessionId);
    qc.invalidateQueries({ queryKey: ["session", sessionId] });
  }

  async function startSession() {
    await patchSession({ started_at: new Date().toISOString(), ended_at: null });
  }
  async function finishSession() {
    if (!confirm("Finalizar o treino?")) return;
    const now = new Date().toISOString();
    await supabase.from("exercises").update({ ended_at: now }).eq("session_id", sessionId).not("started_at", "is", null).is("ended_at", null);
    qc.invalidateQueries({ queryKey: ["exercises", sessionId] });
    await patchSession({ ended_at: now });
  }

  async function addExercise(name: string) {
    const userId = await getUserId();
    const position = exercises.length;
    const { error } = await supabase.from("exercises").insert({
      session_id: sessionId,
      user_id: userId,
      name,
      position,
    });
    if (error) toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["exercises", sessionId] });
    qc.invalidateQueries({ queryKey: ["exercise-names"] });
  }

  if (!session) return null;

  return (
    <>
      <TimerBar session={session} exercises={exercises} onStart={startSession} onFinish={finishSession} />
      <RestOverlays />
      {session.ended_at && <SessionSummary session={session} exercises={exercises} onSave={patchSession} />}
      <section className="bg-panel border border-border rounded-md p-3 mb-3">
        <div className="flex items-center gap-3 mb-2">
          <label className="mono text-[10px] uppercase tracking-widest text-muted-foreground">data</label>
          <input
            type="date"
            value={session.date}
            onChange={(e) => patchSession({ date: e.target.value })}
            className="cell-input border border-input flex-1 max-w-[180px]"
          />
        </div>
        <textarea
          placeholder="// observação do treino"
          defaultValue={session.note ?? ""}
          onBlur={(e) => patchSession({ note: e.target.value || null })}
          className="w-full bg-background border border-input rounded p-2 text-sm resize-none"
          rows={2}
        />
        {session.template_id && (
          <div className="-mx-3 mt-1">
            <PinnedNotes scope="template" target={session.template_id} sessionId={sessionId} />
          </div>
        )}
      </section>

      <ApplyTemplateBar sessionId={sessionId} startPosition={exercises.length} />

      <SortableList items={exercises} onReorder={reorderExercises} className="space-y-3">
        {exercises.map((ex) => (
          <ExerciseBlock key={ex.id} exercise={ex} session={session} />
        ))}
      </SortableList>


      <AddExerciseButton onAdd={addExercise} />
      <div className="h-4" />
    </>
  );
}

function ApplyTemplateBar({ sessionId, startPosition }: { sessionId: string; startPosition: number }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);

  const { data: templates = [] } = useQuery({
    queryKey: ["templates"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("workout_templates")
        .select("*")
        .order("position", { ascending: true });
      if (error) throw error;
      return data as WorkoutTemplate[];
    },
  });

  if (templates.length === 0) return null;

  async function apply(id: string) {
    if (!id) return;
    setBusy(true);
    try {
      await applyTemplateToSession(id, sessionId, startPosition);
      qc.invalidateQueries();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-2 mb-3">
      <label className="mono text-[10px] uppercase tracking-widest text-muted-foreground">plano</label>
      <select
        value=""
        disabled={busy}
        onChange={(e) => apply(e.target.value)}
        className="flex-1 bg-panel border border-input rounded px-2 py-2 mono text-xs focus:border-primary outline-none"
      >
        <option value="">— aplicar treino planejado —</option>
        {templates.map((t) => (
          <option key={t.id} value={t.id}>{t.name}</option>
        ))}
      </select>
    </div>
  );
}

function ExerciseBlock({ exercise, session }: { exercise: Exercise; session: WorkoutSession }) {
  const sessionDate = session.date;
  const qc = useQueryClient();
  const now = useNow(1000);
  const exActive = !!exercise.started_at && !exercise.ended_at;

  async function startExercise() {
    const ts = new Date().toISOString();
    await supabase.from("exercises").update({ ended_at: ts }).eq("session_id", exercise.session_id).neq("id", exercise.id).not("started_at", "is", null).is("ended_at", null);
    await supabase.from("exercises").update({ started_at: exercise.started_at && exercise.ended_at ? exercise.started_at : ts, ended_at: null }).eq("id", exercise.id);
    if (!session.started_at) {
      await supabase.from("workout_sessions").update({ started_at: ts }).eq("id", session.id);
      qc.invalidateQueries({ queryKey: ["session", session.id] });
    }
    qc.invalidateQueries({ queryKey: ["exercises", exercise.session_id] });
  }
  async function finishExercise() {
    await supabase.from("exercises").update({ ended_at: new Date().toISOString() }).eq("id", exercise.id);
    qc.invalidateQueries({ queryKey: ["exercises", exercise.session_id] });
  }
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(exercise.name);
  const [showNote, setShowNote] = useState(!!exercise.note);
  const reorderSets = useOptimisticReorder<ExerciseSet>(["sets", exercise.id], "exercise_sets");

  const { data: sets = [] } = useQuery({
    queryKey: ["sets", exercise.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exercise_sets")
        .select("*")
        .eq("exercise_id", exercise.id)
        .order("position", { ascending: true })
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data as ExerciseSet[];
    },
  });

  async function addSet() {
    const userId = await getUserId();
    const last = sets[sets.length - 1];
    const { error } = await supabase.from("exercise_sets").insert({
      exercise_id: exercise.id,
      user_id: userId,
      position: sets.length,
      weight: last?.weight ?? 0,
      reps: last?.reps ?? 0,
      status: "normal",
      set_kind: last?.set_kind ?? "valid",
    });
    if (error) toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["sets", exercise.id] });
  }

  async function deleteExercise() {
    if (!confirm(`Remover ${exercise.name}?`)) return;
    await supabase.from("exercises").delete().eq("id", exercise.id);
    qc.invalidateQueries({ queryKey: ["exercises", exercise.session_id] });
  }

  async function saveName() {
    if (!name.trim()) return;
    await supabase.from("exercises").update({ name: name.trim() }).eq("id", exercise.id);
    setRenaming(false);
    qc.invalidateQueries({ queryKey: ["exercises", exercise.session_id] });
    qc.invalidateQueries({ queryKey: ["exercise-names"] });
  }

  async function saveNote(value: string) {
    await supabase.from("exercises").update({ note: value || null }).eq("id", exercise.id);
  }

  return (
    <SortableRow id={exercise.id} className="bg-panel border border-border rounded-md">
      <header className="flex items-center gap-1 pl-1 pr-3 py-1.5 border-b border-border">
        <DragHandle label={`arrastar exercício ${exercise.name}`} />
        {renaming ? (
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={saveName}
            onKeyDown={(e) => { if (e.key === "Enter") saveName(); }}
            className="cell-input border border-input flex-1 mono text-sm font-semibold"
          />
        ) : (
          <button
            onClick={() => setRenaming(true)}
            className="mono text-sm font-semibold uppercase tracking-wide text-left flex-1 min-w-0 truncate"
          >
            {exercise.name}
          </button>
        )}
        <button onClick={deleteExercise} className="p-1.5 text-muted-foreground hover:text-failure" aria-label="remover">
          <Trash2 size={14} />
        </button>
      </header>
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-border">
        <span className={`mono text-xs tabular-nums ${exActive ? "text-primary font-bold" : "text-muted-foreground"}`}>
          ⏱ {exercise.started_at ? fmtDuration(intervalSecs(exercise.started_at, exercise.ended_at, now)) : "--:--"}
        </span>
        <span className="flex-1" />
        {exActive ? (
          <button onClick={finishExercise} className="mono text-[10px] uppercase tracking-widest px-2 py-1 border border-border rounded">
            finalizar exercício
          </button>
        ) : (
          <button onClick={startExercise} className="mono text-[10px] font-bold uppercase tracking-widest px-2 py-1 rounded border border-primary text-primary">
            {exercise.started_at ? "retomar" : "iniciar exercício"}
          </button>
        )}
      </div>
      <PinnedNotes scope="exercise" target={exercise.name} sessionId={exercise.session_id} />

      <LastPerformance name={exercise.name} exerciseId={exercise.id} sessionDate={sessionDate} />

      {showNote ? (
        <textarea
          placeholder="// obs"
          defaultValue={exercise.note ?? ""}
          onBlur={(e) => saveNote(e.target.value)}
          className="w-full bg-background border-b border-border p-2 text-xs resize-none"
          rows={1}
        />
      ) : (
        <button
          onClick={() => setShowNote(true)}
          className="mono text-[10px] uppercase tracking-widest text-muted-foreground px-3 py-1 hover:text-foreground"
        >
          + observação
        </button>
      )}

      <div className="px-2 pt-1">
        <div className="log-head">
          <span>#</span>
          <span>kg</span>
          <span>reps</span>
          <span>tipo</span>
          <span>status</span>
          <span></span>
        </div>
        <SortableList items={sets} onReorder={reorderSets}>
          {sets.map((s, i) => (
            <SetRow key={s.id} set={s} index={i + 1} exerciseName={exercise.name} />
          ))}
        </SortableList>
      </div>

      <button
        onClick={addSet}
        className="w-full mono text-[11px] uppercase tracking-widest text-primary py-2.5 border-t border-border hover:bg-panel-2"
      >
        + série
      </button>
    </SortableRow>
  );
}

function SetRow({ set, index, exerciseName }: { set: ExerciseSet; index: number; exerciseName: string }) {
  async function complete() {
    if (set.completed_at) {
      await patch({ completed_at: null, rest_seconds: null });
      return;
    }
    await patch({ completed_at: new Date().toISOString() });
    openRestPicker({ setId: set.id, exerciseName });
  }
  const qc = useQueryClient();
  const [showNote, setShowNote] = useState(!!set.note);
  const [armed, setArmed] = useState(false);
  const armTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (armTimer.current) clearTimeout(armTimer.current); }, []);

  async function patch(p: Partial<ExerciseSet>) {
    await supabase.from("exercise_sets").update(p).eq("id", set.id);
    qc.invalidateQueries({ queryKey: ["sets", set.exercise_id] });
  }
  async function remove() {
    if (!armed) {
      setArmed(true);
      armTimer.current = setTimeout(() => setArmed(false), 2500);
      return;
    }
    if (armTimer.current) clearTimeout(armTimer.current);
    await supabase.from("exercise_sets").delete().eq("id", set.id);
    qc.invalidateQueries({ queryKey: ["sets", set.exercise_id] });
  }
  function cycleKind() {
    const next = SET_KINDS[(SET_KINDS.indexOf(set.set_kind) + 1) % SET_KINDS.length];
    patch({ set_kind: next });
  }
  function cycleStatus() {
    const idx = STATUS_ORDER.indexOf(set.status);
    const next = STATUS_ORDER[(idx + 1) % STATUS_ORDER.length];
    const update: Partial<ExerciseSet> = { status: next };
    if (next === "rir" && set.rir == null) update.rir = 1;
    if (next !== "rir") update.rir = null;
    patch(update);
  }

  return (
    <SortableRow id={set.id} className="log-row-wrap">
      <div className="log-row" data-kind={set.set_kind} data-status={set.status}>
        <DragHandle label={`arrastar série ${index}`}>
          <span className="mono text-xs">{index}</span>
        </DragHandle>
        <input
          type="number"
          inputMode="decimal"
          step="0.5"
          defaultValue={set.weight}
          onFocus={selectAllOnFocus}
          onBlur={(e) => patch({ weight: Number(e.target.value) || 0 })}
          className="cell-input"
        />
        <input
          type="number"
          inputMode="numeric"
          step="1"
          defaultValue={set.reps}
          onFocus={selectAllOnFocus}
          onBlur={(e) => patch({ reps: Number(e.target.value) || 0 })}
          className="cell-input"
        />
        <button
          className="kind-pill"
          data-kind={set.set_kind}
          onClick={cycleKind}
          title={SET_KIND_FULL[set.set_kind]}
          aria-label={`tipo da série: ${SET_KIND_FULL[set.set_kind]}`}
        >
          {SET_KIND_LABEL[set.set_kind]}
        </button>
        <div className="flex items-center gap-1">
          <button className="status-pill" data-status={set.status} onClick={cycleStatus}>
            {STATUS_LABEL[set.status]}
          </button>
          {set.status === "rir" && (
            <RirField value={set.rir ?? 1} onChange={(v) => patch({ rir: v })} />
          )}
        </div>
        <button
          onClick={remove}
          onBlur={() => setArmed(false)}
          className="del-btn"
          data-armed={armed}
          aria-label={armed ? "confirmar remoção da série" : "remover série"}
        >
          {armed ? "ok?" : <X size={14} />}
        </button>
      </div>
      <div className="flex items-center">
      {showNote ? (
        <input
          type="text"
          placeholder="// obs série"
          defaultValue={set.note ?? ""}
          onBlur={(e) => patch({ note: e.target.value || null })}
          className="cell-input border-b border-border text-xs italic"
        />
      ) : (
        <button
          onClick={() => setShowNote(true)}
          className="mono text-[9px] uppercase tracking-widest text-muted-foreground py-0.5 px-2 hover:text-foreground"
        >
          + obs
        </button>
      )}
        <span className="flex-1" />
        <button
          onClick={complete}
          className={`mono text-[10px] uppercase tracking-widest px-2 py-1 my-0.5 rounded border ${set.completed_at ? "border-primary/50 text-primary" : "border-border text-muted-foreground"}`}
        >
          {set.completed_at ? `✓ feita${set.rest_seconds ? ` · ${fmtDuration(set.rest_seconds)}` : ""}` : "✓ concluir"}
        </button>
      </div>
    </SortableRow>
  );
}

function AddExerciseButton({ onAdd }: { onAdd: (name: string) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const { data: names = [] } = useQuery({
    queryKey: ["exercise-names"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exercise_names")
        .select("name")
        .eq("archived", false)
        .order("name");
      if (error) throw error;
      return (data ?? []).map((r) => r.name as string);
    },
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return names;
    return names.filter((n) => n.toLowerCase().includes(q));
  }, [names, query]);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 50);
  }, [open]);

  async function pick(name: string) {
    await onAdd(name);
    setQuery("");
    setOpen(false);
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="w-full mt-3 bg-primary text-primary-foreground mono text-xs uppercase tracking-widest font-bold py-3 rounded flex items-center justify-center gap-1"
      >
        <Plus size={14} /> adicionar exercício
      </button>
    );
  }

  const showCreate = query.trim() && !names.some((n) => n.toLowerCase() === query.trim().toLowerCase());

  return (
    <div className="mt-3 bg-panel border border-border rounded-md p-2">
      <div className="flex items-center gap-2 mb-2">
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && query.trim()) pick(query.trim()); }}
          placeholder="buscar ou criar…"
          className="cell-input border border-input flex-1"
        />
        <button onClick={() => { setOpen(false); setQuery(""); }} className="p-2 text-muted-foreground">
          <X size={14} />
        </button>
      </div>
      <div className="max-h-72 overflow-y-auto">
        {showCreate && (
          <button
            onClick={() => pick(query.trim())}
            className="w-full text-left px-3 py-2 mono text-sm hover:bg-panel-2 border-b border-border text-primary"
          >
            + criar "{query.trim()}"
          </button>
        )}
        {filtered.map((n) => (
          <button
            key={n}
            onClick={() => pick(n)}
            className="w-full text-left px-3 py-2 mono text-sm hover:bg-panel-2 border-b border-border"
          >
            {n}
          </button>
        ))}
        {filtered.length === 0 && !showCreate && (
          <p className="mono text-[10px] uppercase tracking-widest text-muted-foreground p-3 text-center">
            sem exercícios — digite um nome novo
          </p>
        )}
      </div>
    </div>
  );
}

function SessionSummary({
  session, exercises, onSave,
}: { session: WorkoutSession; exercises: Exercise[]; onSave: (p: Partial<WorkoutSession>) => Promise<void> }) {
  const ids = exercises.map((e) => e.id);
  const { data: sets = [] } = useQuery({
    queryKey: ["summary-sets", session.id, ids.join(",")],
    queryFn: async () => {
      if (ids.length === 0) return [];
      const { data, error } = await supabase.from("exercise_sets").select("exercise_id, rest_seconds").in("exercise_id", ids);
      if (error) throw error;
      return data;
    },
  });
  const t = computeTiming(session, exercises, sets);
  const max = Math.max(1, ...t.perExercise.map((e) => e.secs), t.idle);
  const worst = [...t.perExercise.map((e) => ({ name: e.name, secs: e.secs })), { name: "tempo parado", secs: t.idle }]
    .sort((a, b) => b.secs - a.secs)[0];

  return (
    <section className="bg-panel border border-primary/40 rounded-md p-3 mb-3">
      <h2 className="mono text-[10px] uppercase tracking-widest text-primary mb-2">// resumo de tempo</h2>
      <div className="grid grid-cols-3 gap-2 mb-3">
        {[["total", t.total], ["descanso", t.rest], ["parado", t.idle]].map(([l, v]) => (
          <div key={l as string}>
            <div className="mono text-[9px] uppercase tracking-widest text-muted-foreground">{l}</div>
            <div className="mono text-base font-bold">{fmtDuration(v as number)}</div>
          </div>
        ))}
      </div>
      <ul className="space-y-1.5 mb-3">
        {[...t.perExercise, { id: "idle", name: "tempo parado", secs: t.idle, rest: 0 }].map((e) => (
          <li key={e.id}>
            <div className="flex justify-between mono text-xs">
              <span className={`uppercase truncate ${worst && worst.name === e.name && worst.secs > 0 ? "text-failure font-bold" : ""}`}>{e.name}</span>
              <span className="text-muted-foreground">{fmtDuration(e.secs)}{e.rest ? ` · desc ${fmtDuration(e.rest)}` : ""}</span>
            </div>
            <div className="vol-bar mt-0.5" data-level={worst && worst.name === e.name ? 4 : 3}>
              <i style={{ width: `${(e.secs / max) * 100}%`, background: "var(--lvl)" }} />
            </div>
          </li>
        ))}
      </ul>
      {worst && worst.secs > 0 && (
        <p className="mono text-[11px] text-muted-foreground mb-2">mais tempo em: <span className="text-failure uppercase">{worst.name}</span></p>
      )}
      <textarea
        placeholder="// o que melhorar no próximo treino"
        defaultValue={session.improvement_note ?? ""}
        onBlur={(e) => onSave({ improvement_note: e.target.value || null })}
        className="w-full bg-background border border-input rounded p-2 text-sm resize-none"
        rows={2}
      />
    </section>
  );
}
