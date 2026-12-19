import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Archive, ArchiveRestore } from "lucide-react";
import { toast } from "sonner";
import { MUSCLE_GROUPS, MUSCLE_LABEL, asMuscleGroup, asSecondaryGroup, fmtSets, parseSecondaries, type MuscleGroup, type Secondary } from "@/lib/muscles";

export const Route = createFileRoute("/_authenticated/exercises")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Lista de exercícios — LOG // TREINO" },
      { name: "description", content: "Gerencie, classifique por grupo muscular e arquive os nomes de exercícios usados no registro de treino." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Lista de exercícios — LOG // TREINO" },
      { property: "og:description", content: "Gerencie e classifique nomes de exercícios." },
    ],
  }),
  component: ExercisesPage,
});

interface NameRow {
  name: string;
  archived: boolean;
  muscle_group: string;
  secondary_group: string | null;
  secondary_factor: number;
  secondaries: unknown;
}

const FACTORS = [0.25, 0.5, 1] as const;

function ExercisesPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState<string | null>(null);
  const { data: names = [] } = useQuery({
    queryKey: ["all-names"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exercise_names")
        .select("name, archived, muscle_group, secondary_group, secondary_factor, secondaries")
        .order("name");
      if (error) throw error;
      return data as NameRow[];
    },
  });

  function invalidate() {
    qc.invalidateQueries({ queryKey: ["all-names"] });
    qc.invalidateQueries({ queryKey: ["exercise-names"] });
    qc.invalidateQueries({ queryKey: ["weekly-volume"] });
  }

  async function toggle(name: string, archived: boolean) {
    await supabase.from("exercise_names").update({ archived: !archived }).eq("name", name);
    invalidate();
  }

  async function patch(
    name: string,
    values: Partial<Pick<NameRow, "muscle_group" | "secondary_group" | "secondary_factor">> & { secondaries?: Secondary[] },
  ) {
    qc.setQueryData<NameRow[]>(["all-names"], (old) => old?.map((n) => (n.name === name ? { ...n, ...values } : n)));
    const { error } = await supabase.from("exercise_names").update(values).eq("name", name);
    if (error) toast.error(error.message);
    invalidate();
  }

  const active = names.filter((n) => !n.archived);
  const archived = names.filter((n) => n.archived);
  const unclassified = active.filter((n) => asMuscleGroup(n.muscle_group) === "other").length;

  function saveSecondaries(row: NameRow, list: Secondary[]) {
    const first = list[0];
    patch(row.name, {
      secondaries: list,
      secondary_group: first ? first.group : null,
      secondary_factor: first ? first.factor : 0.5,
    });
  }

  function Summary({ row }: { row: NameRow }) {
    const g = asMuscleGroup(row.muscle_group);
    const secs = parseSecondaries(row.secondaries, row.secondary_group, row.secondary_factor).filter((s) => s.group !== g);
    return (
      <span className={`mono text-[10px] uppercase tracking-wider ${g === "other" ? "text-rir" : "text-muted-foreground"}`}>
        {MUSCLE_LABEL[g]}
        {secs.map((s) => (
          <span key={s.group} className="text-muted-foreground/70"> +{fmtSets(s.factor)} {MUSCLE_LABEL[s.group]}</span>
        ))}
      </span>
    );
  }

  function Panel({ row }: { row: NameRow }) {
    const g = asMuscleGroup(row.muscle_group);
    const secs = parseSecondaries(row.secondaries, row.secondary_group, row.secondary_factor).filter((s) => s.group !== g);
    const used = new Set<MuscleGroup>([g, ...secs.map((s) => s.group)]);
    const available = MUSCLE_GROUPS.filter((mg) => mg !== "other" && !used.has(mg));
    const selCls = "bg-transparent border border-border rounded px-1.5 py-1 mono text-[11px] uppercase text-foreground outline-none focus:border-primary";
    return (
      <div className="px-3 pb-3 pt-1 grid gap-2 bg-panel-2/40 border-b border-border">
        <label className="flex items-center justify-between gap-2">
          <span className="mono text-[10px] uppercase tracking-widest text-muted-foreground">principal · 1 série</span>
          <select value={g} onChange={(e) => patch(row.name, { muscle_group: e.target.value })} className={selCls} aria-label={`grupo principal de ${row.name}`}>
            {MUSCLE_GROUPS.map((mg) => (
              <option key={mg} value={mg}>{mg === "other" ? "— grupo —" : MUSCLE_LABEL[mg]}</option>
            ))}
          </select>
        </label>

        <span className="mono text-[10px] uppercase tracking-widest text-muted-foreground">auxiliares</span>
        {secs.length === 0 && <span className="mono text-[10px] text-muted-foreground/60">— nenhum —</span>}
        {secs.map((s, i) => (
          <div key={s.group} className="flex items-center justify-between gap-2">
            <select
              value={s.group}
              onChange={(e) => {
                const ng = asSecondaryGroup(e.target.value);
                if (!ng) return;
                saveSecondaries(row, secs.map((x, j) => (j === i ? { ...x, group: ng } : x)));
              }}
              className={selCls}
              aria-label={`grupo auxiliar ${i + 1} de ${row.name}`}
            >
              {MUSCLE_GROUPS.filter((mg) => mg !== "other" && (mg === s.group || !used.has(mg))).map((mg) => (
                <option key={mg} value={mg}>{MUSCLE_LABEL[mg]}</option>
              ))}
            </select>
            <div className="flex items-center gap-1">
              {FACTORS.map((f) => (
                <button
                  key={f}
                  onClick={() => saveSecondaries(row, secs.map((x, j) => (j === i ? { ...x, factor: f } : x)))}
                  className={`mono text-[11px] px-2 py-1 border rounded ${s.factor === f ? "border-primary text-primary" : "border-border text-muted-foreground"}`}
                >
                  {fmtSets(f)}
                </button>
              ))}
              <button
                onClick={() => saveSecondaries(row, secs.filter((_, j) => j !== i))}
                className="mono text-[11px] px-2 py-1 border border-border rounded text-muted-foreground hover:text-failure"
                aria-label={`remover auxiliar ${MUSCLE_LABEL[s.group]} de ${row.name}`}
              >
                ×
              </button>
            </div>
          </div>
        ))}
        {available.length > 0 && (
          <select
            value=""
            onChange={(e) => {
              const ng = asSecondaryGroup(e.target.value);
              if (!ng) return;
              saveSecondaries(row, [...secs, { group: ng, factor: 0.5 }]);
            }}
            className={selCls}
            aria-label={`adicionar grupo auxiliar em ${row.name}`}
          >
            <option value="">+ adicionar auxiliar</option>
            {available.map((mg) => (
              <option key={mg} value={mg}>{MUSCLE_LABEL[mg]}</option>
            ))}
          </select>
        )}
      </div>
    );
  }


  return (
    <div className="max-w-2xl mx-auto px-4 pt-4">
      <header className="flex items-center justify-between mb-3">
        <h1 className="mono text-sm font-bold uppercase tracking-widest">
          <span className="text-primary">//</span> exercícios
        </h1>
        <div className="flex gap-3">
          <Link to="/volume" className="mono text-[10px] uppercase tracking-widest text-muted-foreground">volume</Link>
          <Link to="/workout" className="mono text-[10px] uppercase tracking-widest text-muted-foreground">← treino</Link>
        </div>
      </header>

      <p className="mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
        ativos · {active.length}
        {unclassified > 0 && <span className="text-rir"> · {unclassified} sem grupo</span>}
      </p>
      <div className="bg-panel border border-border rounded-md mb-4">
        {active.length === 0 && <p className="mono text-xs text-muted-foreground p-3">vazio</p>}
        {active.map((n) => {
          const isOpen = open === n.name;
          return (
            <div key={n.name} className="border-b border-border last:border-0">
              <div className="flex items-center gap-2 px-3 py-2">
                <div className="flex-1 min-w-0">
                  <div className="mono text-sm uppercase truncate">{n.name}</div>
                  <Summary row={n} />
                </div>
                <button
                  onClick={() => setOpen(isOpen ? null : n.name)}
                  className={`mono text-[10px] uppercase tracking-widest px-2 py-1 border rounded ${isOpen ? "border-primary text-primary" : "border-border text-muted-foreground"}`}
                  aria-expanded={isOpen}
                  aria-label={`classificar ${n.name}`}
                >
                  {isOpen ? "fechar" : "classificar"}
                </button>
                <button onClick={() => toggle(n.name, n.archived)} className="p-1 text-muted-foreground hover:text-failure" title="arquivar" aria-label={`arquivar ${n.name}`}>
                  <Archive size={14} />
                </button>
              </div>
              {isOpen && <Panel row={n} />}
            </div>
          );
        })}
      </div>

      <p className="mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
        arquivados · {archived.length}
      </p>
      <div className="bg-panel border border-border rounded-md">
        {archived.length === 0 && <p className="mono text-xs text-muted-foreground p-3">—</p>}
        {archived.map((n) => (
          <div key={n.name} className="flex items-center justify-between px-3 py-2 border-b border-border last:border-0">
            <span className="mono text-sm uppercase text-muted-foreground line-through">{n.name}</span>
            <button onClick={() => toggle(n.name, n.archived)} className="p-1 text-muted-foreground hover:text-primary" title="restaurar" aria-label={`restaurar ${n.name}`}>
              <ArchiveRestore size={14} />
            </button>
          </div>
        ))}
      </div>
      <div className="h-4" />
    </div>
  );
}
