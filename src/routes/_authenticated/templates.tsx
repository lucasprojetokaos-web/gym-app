import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  SET_KINDS,
  SET_KIND_LABEL,
  type SetKind,
  type TemplateExercise,
  type TemplateSet,
  type WorkoutTemplate,
  getUserId,
  startSessionFromTemplate,
} from "@/lib/db";
import { toast } from "sonner";
import { Play, Plus, Trash2, X, ChevronDown, ChevronRight } from "lucide-react";
import { SortableList, SortableRow, DragHandle, useOptimisticReorder } from "@/components/SortableList";
import { selectAllOnFocus } from "@/components/RirField";

export const Route = createFileRoute("/_authenticated/templates")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Treinos planejados — LOG // TREINO" },
      { name: "description", content: "Monte treinos pré-planejados com exercícios e séries alvo e inicie a sessão com um toque." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Treinos planejados — LOG // TREINO" },
      { property: "og:description", content: "Modelos de treino com exercícios e séries alvo." },
    ],
  }),
  component: TemplatesPage,
});

function TemplatesPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [openId, setOpenId] = useState<string | null>(null);
  const [newName, setNewName] = useState("");

  const { data: templates = [], isLoading } = useQuery({
    queryKey: ["templates"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("workout_templates")
        .select("*")
        .order("position", { ascending: true })
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data as WorkoutTemplate[];
    },
  });

  async function createTemplate() {
    const name = newName.trim();
    if (!name) return;
    const userId = await getUserId();
    const { data, error } = await supabase
      .from("workout_templates")
      .insert({ user_id: userId, name, position: templates.length })
      .select()
      .single();
    if (error) return toast.error(error.message);
    setNewName("");
    setOpenId((data as WorkoutTemplate).id);
    qc.invalidateQueries({ queryKey: ["templates"] });
  }

  async function removeTemplate(id: string, name: string) {
    if (!confirm(`Excluir o treino "${name}"?`)) return;
    const { error } = await supabase.from("workout_templates").delete().eq("id", id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["templates"] });
  }

  async function start(id: string) {
    try {
      const session = await startSessionFromTemplate(id);
      qc.invalidateQueries();
      navigate({ to: "/workout", search: { sid: session.id } });
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-4 pt-4">
      <header className="mb-3">
        <h1 className="mono text-sm font-bold uppercase tracking-widest">
          <span className="text-primary">//</span> treinos
        </h1>
      </header>

      <div className="flex gap-2 mb-3">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") createTemplate(); }}
          placeholder="nome do treino (ex: push a)"
          className="cell-input border border-input flex-1"
        />
        <button
          onClick={createTemplate}
          className="bg-primary text-primary-foreground mono text-[11px] uppercase tracking-widest font-bold px-3 rounded flex items-center gap-1"
        >
          <Plus size={13} /> criar
        </button>
      </div>

      {isLoading && <p className="mono text-xs text-muted-foreground">loading…</p>}
      {!isLoading && templates.length === 0 && (
        <p className="mono text-xs text-muted-foreground uppercase tracking-widest text-center py-10">
          nenhum treino planejado
        </p>
      )}

      <div className="space-y-2">
        {templates.map((t) => (
          <section key={t.id} className="bg-panel border border-border rounded-md">
            <header className="flex items-center gap-2 px-2 py-2">
              <button
                onClick={() => setOpenId(openId === t.id ? null : t.id)}
                className="flex items-center gap-1 mono text-sm font-semibold uppercase tracking-wide flex-1 text-left"
              >
                {openId === t.id ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                {t.name}
              </button>
              <button
                onClick={() => start(t.id)}
                className="mono text-[10px] uppercase tracking-widest px-2 py-1.5 rounded bg-primary text-primary-foreground font-bold flex items-center gap-1"
              >
                <Play size={11} /> iniciar
              </button>
              <button
                onClick={() => removeTemplate(t.id, t.name)}
                className="p-1.5 text-muted-foreground hover:text-failure"
                aria-label="excluir treino"
              >
                <Trash2 size={14} />
              </button>
            </header>
            {openId === t.id && <TemplateEditor templateId={t.id} />}
          </section>
        ))}
      </div>
      <div className="h-4" />
    </div>
  );
}

function TemplateEditor({ templateId }: { templateId: string }) {
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState("");
  const reorderExercises = useOptimisticReorder<TemplateExercise>(["template-exercises", templateId], "template_exercises");

  const { data: exercises = [] } = useQuery({
    queryKey: ["template-exercises", templateId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("template_exercises")
        .select("*")
        .eq("template_id", templateId)
        .order("position", { ascending: true });
      if (error) throw error;
      return data as TemplateExercise[];
    },
  });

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
    return q ? names.filter((n) => n.toLowerCase().includes(q)) : names;
  }, [names, query]);

  async function addExercise(name: string) {
    const userId = await getUserId();
    const { error } = await supabase.from("template_exercises").insert({
      template_id: templateId,
      user_id: userId,
      name,
      position: exercises.length,
    });
    if (error) return toast.error(error.message);
    setQuery("");
    setAdding(false);
    qc.invalidateQueries({ queryKey: ["template-exercises", templateId] });
  }

  async function removeExercise(id: string) {
    await supabase.from("template_exercises").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["template-exercises", templateId] });
  }

  const showCreate = query.trim() && !names.some((n) => n.toLowerCase() === query.trim().toLowerCase());

  return (
    <div className="border-t border-border p-2 space-y-2">
      {exercises.length === 0 && (
        <p className="mono text-[10px] uppercase tracking-widest text-muted-foreground px-1">
          sem exercícios
        </p>
      )}
      <SortableList items={exercises} onReorder={reorderExercises} className="space-y-2">
        {exercises.map((ex) => (
          <TemplateExerciseBlock key={ex.id} exercise={ex} onRemove={() => removeExercise(ex.id)} />
        ))}
      </SortableList>

      {adding ? (
        <div className="bg-background border border-border rounded p-2">
          <div className="flex gap-2 mb-2">
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && query.trim()) addExercise(query.trim()); }}
              placeholder="buscar ou criar…"
              className="cell-input border border-input flex-1"
            />
            <button onClick={() => { setAdding(false); setQuery(""); }} className="p-2 text-muted-foreground">
              <X size={14} />
            </button>
          </div>
          <div className="max-h-56 overflow-y-auto">
            {showCreate && (
              <button
                onClick={() => addExercise(query.trim())}
                className="w-full text-left px-3 py-2 mono text-sm text-primary border-b border-border"
              >
                + criar "{query.trim()}"
              </button>
            )}
            {filtered.map((n) => (
              <button
                key={n}
                onClick={() => addExercise(n)}
                className="w-full text-left px-3 py-2 mono text-sm border-b border-border hover:bg-panel-2"
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <button
          onClick={() => setAdding(true)}
          className="w-full mono text-[11px] uppercase tracking-widest text-primary py-2 border border-dashed border-border rounded"
        >
          + exercício
        </button>
      )}
    </div>
  );
}

function TemplateExerciseBlock({
  exercise,
  onRemove,
}: {
  exercise: TemplateExercise;
  onRemove: () => void;
}) {
  const qc = useQueryClient();
  const key = ["template-sets", exercise.id];
  const reorderSets = useOptimisticReorder<TemplateSet>(key, "template_sets");

  const { data: sets = [] } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("template_sets")
        .select("*")
        .eq("template_exercise_id", exercise.id)
        .order("position", { ascending: true });
      if (error) throw error;
      return data as TemplateSet[];
    },
  });

  async function addSet() {
    const userId = await getUserId();
    const last = sets[sets.length - 1];
    const { error } = await supabase.from("template_sets").insert({
      template_exercise_id: exercise.id,
      user_id: userId,
      position: sets.length,
      weight: last?.weight ?? 0,
      reps: last?.reps ?? 0,
      set_kind: last?.set_kind ?? "valid",
    });
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: key });
  }

  async function patch(id: string, p: Partial<TemplateSet>) {
    await supabase.from("template_sets").update(p).eq("id", id);
    qc.invalidateQueries({ queryKey: key });
  }

  async function remove(id: string) {
    await supabase.from("template_sets").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: key });
  }

  return (
    <SortableRow id={exercise.id} className="bg-background border border-border rounded">
      <header className="flex items-center gap-1 pl-0.5 pr-2 py-1 border-b border-border">
        <DragHandle label={`arrastar exercício ${exercise.name}`} />
        <span className="mono text-xs font-semibold uppercase tracking-wide flex-1 min-w-0 truncate">{exercise.name}</span>
        <button onClick={onRemove} className="p-1 text-muted-foreground hover:text-failure" aria-label="remover exercício">
          <Trash2 size={13} />
        </button>
      </header>
      <div className="px-2 pt-1">
        <SortableList items={sets} onReorder={reorderSets}>
          {sets.map((s, i) => (
            <SortableRow key={s.id} id={s.id}>
              <div className="log-row !bg-background" data-kind={s.set_kind}>
                <DragHandle label={`arrastar série ${i + 1}`}>
                  <span className="mono text-xs">{i + 1}</span>
                </DragHandle>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.5"
                  defaultValue={s.weight}
                  onFocus={selectAllOnFocus}
                  onBlur={(e) => patch(s.id, { weight: Number(e.target.value) || 0 })}
                  className="cell-input"
                />
                <input
                  type="number"
                  inputMode="numeric"
                  defaultValue={s.reps}
                  onFocus={selectAllOnFocus}
                  onBlur={(e) => patch(s.id, { reps: Number(e.target.value) || 0 })}
                  className="cell-input"
                />
                <button
                  className="kind-pill"
                  data-kind={s.set_kind}
                  onClick={() => patch(s.id, { set_kind: nextKind(s.set_kind) })}
                >
                  {SET_KIND_LABEL[s.set_kind]}
                </button>
                <span className="mono text-[9px] uppercase tracking-widest text-muted-foreground text-center">alvo</span>
                <button onClick={() => remove(s.id)} className="del-btn" aria-label="remover série">
                  <X size={13} />
                </button>
              </div>
            </SortableRow>
          ))}
        </SortableList>
      </div>
      <button
        onClick={addSet}
        className="w-full mono text-[10px] uppercase tracking-widest text-primary py-2 border-t border-border"
      >
        + série alvo
      </button>
    </SortableRow>
  );
}

function nextKind(k: SetKind): SetKind {
  return SET_KINDS[(SET_KINDS.indexOf(k) + 1) % SET_KINDS.length];
}
