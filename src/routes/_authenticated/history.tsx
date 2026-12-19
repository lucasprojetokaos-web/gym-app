import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Trash2, Pencil, Download } from "lucide-react";
import { toast } from "sonner";
import { fmtDuration } from "@/lib/timing";

export const Route = createFileRoute("/_authenticated/history")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Histórico de treinos — LOG // TREINO" },
      { name: "description", content: "Todos os treinos registrados, com a melhor série válida de cada exercício e exportação em JSON." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Histórico de treinos — LOG // TREINO" },
      { property: "og:description", content: "Treinos registrados com a melhor série de cada exercício." },
    ],
  }),
  component: HistoryPage,
});

interface HistoryRow {
  id: string;
  date: string;
  note: string | null;
  duration: number | null;
  exercises: {
    id: string;
    name: string;
    bestSet: { weight: number; reps: number } | null;
    prepCount: number;
  }[];
}

function HistoryPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["history"],
    queryFn: async () => {
      const { data: sessions, error } = await supabase
        .from("workout_sessions")
        .select("id, date, note, started_at, ended_at, exercises(id, name, exercise_sets(weight, reps, set_kind))")
        .order("date", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (sessions ?? []).map((s: any): HistoryRow => ({
        id: s.id,
        date: s.date,
        note: s.note,
        duration: s.started_at && s.ended_at ? Math.round((new Date(s.ended_at).getTime() - new Date(s.started_at).getTime()) / 1000) : null,
        exercises: (s.exercises ?? []).map((ex: any) => {
          const allSets = (ex.exercise_sets ?? []) as { weight: number; reps: number; set_kind: string }[];
          const sets = allSets.filter((s) => s.set_kind === "valid");
          const prepCount = allSets.length - sets.length;
          const best = sets.reduce<{ weight: number; reps: number } | null>((acc, x) => {
            if (!acc || x.weight > acc.weight || (x.weight === acc.weight && x.reps > acc.reps)) return x;
            return acc;
          }, null);
          return { id: ex.id, name: ex.name, bestSet: best, prepCount };
        }),
      }));
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.date.includes(q) ||
        r.exercises.some((e) => e.name.toLowerCase().includes(q)) ||
        (r.note ?? "").toLowerCase().includes(q),
    );
  }, [rows, search]);

  async function deleteSession(id: string) {
    if (!confirm("Excluir este treino?")) return;
    const { error } = await supabase.from("workout_sessions").delete().eq("id", id);
    if (error) toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["history"] });
  }

  async function exportJson() {
    const { data: full } = await supabase
      .from("workout_sessions")
      .select("*, exercises(*, exercise_sets(*))")
      .order("date", { ascending: false });
    const blob = new Blob([JSON.stringify(full, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `log-treino-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="max-w-2xl mx-auto px-4 pt-4">
      <header className="flex items-center justify-between mb-3">
        <h1 className="mono text-sm font-bold uppercase tracking-widest">
          <span className="text-primary">//</span> histórico
        </h1>
        <button onClick={exportJson} className="mono text-[10px] uppercase tracking-widest px-2 py-1.5 border border-border rounded text-muted-foreground hover:text-foreground flex items-center gap-1">
          <Download size={12} /> json
        </button>
      </header>

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="buscar exercício ou data…"
        className="w-full bg-panel border border-input rounded px-3 py-2 mono text-sm mb-3 focus:border-primary outline-none"
      />

      {isLoading && <p className="mono text-xs text-muted-foreground">loading…</p>}
      {!isLoading && filtered.length === 0 && (
        <p className="mono text-xs text-muted-foreground uppercase tracking-widest text-center py-10">
          sem registros
        </p>
      )}

      <div className="space-y-2">
        {filtered.map((row) => (
          <article key={row.id} className="bg-panel border border-border rounded-md p-3">
            <header className="flex items-center justify-between mb-2">
              <button
                onClick={() => navigate({ to: "/workout", search: { sid: row.id } })}
                className="mono text-sm font-bold text-primary"
              >
                {formatDate(row.date)}
              </button>
              <div className="flex items-center gap-1">
                {row.duration != null && (
                  <span className="mono text-[11px] text-muted-foreground mr-1">⏱ {fmtDuration(row.duration)}</span>
                )}
                <button onClick={() => deleteSession(row.id)} className="p-1 text-muted-foreground hover:text-failure">
                  <Trash2 size={14} />
                </button>
              </div>
            </header>
            {row.note && <p className="mono text-xs text-muted-foreground italic mb-2">// {row.note}</p>}
            {row.exercises.length === 0 ? (
              <p className="mono text-[10px] uppercase tracking-widest text-muted-foreground">vazio</p>
            ) : (
              <ul className="space-y-0.5">
                {row.exercises.map((ex) => (
                  <li key={ex.id} className="flex justify-between mono text-xs">
                    <span className="uppercase">{ex.name}</span>
                    <span className="text-muted-foreground">
                      {ex.prepCount > 0 && (
                        <span className="mr-2 text-[10px] uppercase tracking-widest opacity-70">
                          +{ex.prepCount} aqc/prep
                        </span>
                      )}
                      {ex.bestSet ? `${ex.bestSet.weight}kg × ${ex.bestSet.reps}` : "—"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </article>
        ))}
      </div>
      <div className="h-4" />
    </div>
  );
}

function formatDate(d: string) {
  const [y, m, day] = d.split("-");
  return `${day}/${m}/${y}`;
}
