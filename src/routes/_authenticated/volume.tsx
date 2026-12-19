import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { BodyMap } from "@/components/BodyMap";
import {
  LEVEL_LABEL,
  MUSCLE_GROUPS,
  MUSCLE_LABEL,
  asMuscleGroup,
  parseSecondaries,
  computeWeeklyVolume,
  fmtSets,
  toYmd,
  volumeLevel,
  weekRange,
  type GroupInfo,
  type MuscleGroup,
  type VolumeLevel,
} from "@/lib/muscles";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/volume")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Volume semanal — LOG // TREINO" },
      { name: "description", content: "Séries válidas por grupo muscular na semana, com mapa corporal colorido por volume." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Volume semanal — LOG // TREINO" },
      { property: "og:description", content: "Séries válidas por grupo muscular na semana." },
    ],
  }),
  component: VolumePage,
});

const VISIBLE_GROUPS = MUSCLE_GROUPS.filter((g) => g !== "other");

function VolumePage() {
  const qc = useQueryClient();
  const [offset, setOffset] = useState(0); // semanas a partir da atual
  const [selected, setSelected] = useState<MuscleGroup | null>(null);

  const week = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + offset * 7);
    return weekRange(d);
  }, [offset]);

  const { data, isLoading } = useQuery({
    queryKey: ["weekly-volume", week.start],
    queryFn: async () => {
      const { data: sessions, error: sErr } = await supabase
        .from("workout_sessions")
        .select("id")
        .gte("date", week.start)
        .lte("date", week.end);
      if (sErr) throw sErr;
      const sessionIds = (sessions ?? []).map((s) => s.id);
      if (sessionIds.length === 0) return { exercises: [], sets: [] };
      const { data: exercises, error: eErr } = await supabase
        .from("exercises")
        .select("id, name")
        .in("session_id", sessionIds);
      if (eErr) throw eErr;
      const exIds = (exercises ?? []).map((e) => e.id);
      if (exIds.length === 0) return { exercises: exercises ?? [], sets: [] };
      const { data: sets, error: stErr } = await supabase
        .from("exercise_sets")
        .select("exercise_id")
        .in("exercise_id", exIds)
        .eq("set_kind", "valid");
      if (stErr) throw stErr;
      return { exercises: exercises ?? [], sets: sets ?? [] };
    },
  });

  const { data: names = [] } = useQuery({
    queryKey: ["all-names"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exercise_names")
        .select("name, archived, muscle_group, secondary_group, secondary_factor, secondaries")
        .order("name");
      if (error) throw error;
      return data as { name: string; archived: boolean; muscle_group: string; secondary_group: string | null; secondary_factor: number; secondaries: unknown }[];
    },
  });

  const infoByName = useMemo(() => {
    const m = new Map<string, GroupInfo>();
    for (const n of names)
      m.set(n.name.toLowerCase(), {
        group: asMuscleGroup(n.muscle_group),
        secondaries: parseSecondaries(n.secondaries, n.secondary_group, n.secondary_factor),
      });
    return m;
  }, [names]);

  const { totals, unclassified } = useMemo(
    () => computeWeeklyVolume(data?.exercises ?? [], data?.sets ?? [], infoByName),
    [data, infoByName],
  );

  const totalValid = Math.round((VISIBLE_GROUPS.reduce((a, g) => a + totals[g], 0) + totals.other) * 100) / 100;
  const max = Math.max(1, ...VISIBLE_GROUPS.map((g) => totals[g]));
  const ranked = [...VISIBLE_GROUPS].sort((a, b) => totals[b] - totals[a]);

  async function classify(name: string, group: MuscleGroup) {
    const { error } = await supabase.from("exercise_names").update({ muscle_group: group }).eq("name", name);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["all-names"] });
  }

  const fmt = (d: Date) => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
  const isCurrent = offset === 0;

  return (
    <div className="max-w-2xl mx-auto px-4 pt-4">
      <header className="flex items-center justify-between mb-3">
        <h1 className="mono text-sm font-bold uppercase tracking-widest">
          <span className="text-primary">//</span> volume
        </h1>
        <Link to="/exercises" className="mono text-[10px] uppercase tracking-widest text-muted-foreground">
          classificar →
        </Link>
      </header>

      <section className="bg-panel border border-border rounded-md p-2 mb-3 flex items-center gap-2">
        <button onClick={() => setOffset((o) => o - 1)} className="p-2 text-muted-foreground hover:text-foreground" aria-label="semana anterior">
          <ChevronLeft size={16} />
        </button>
        <div className="flex-1 text-center">
          <div className="mono text-sm font-semibold">
            {fmt(week.startDate)} <span className="text-muted-foreground">–</span> {fmt(week.endDate)}
          </div>
          <div className="mono text-[10px] uppercase tracking-widest text-muted-foreground">
            {isCurrent ? "semana atual" : `${-offset} sem. atrás`} · {totalValid} séries válidas
          </div>
        </div>
        <button
          onClick={() => setOffset((o) => o + 1)}
          disabled={isCurrent}
          className="p-2 text-muted-foreground hover:text-foreground disabled:opacity-25"
          aria-label="próxima semana"
        >
          <ChevronRight size={16} />
        </button>
        {!isCurrent && (
          <button onClick={() => setOffset(0)} className="mono text-[10px] uppercase tracking-widest px-2 py-1 border border-border rounded text-primary">
            hoje
          </button>
        )}
      </section>

      <section className="bg-panel border border-border rounded-md p-3 mb-3">
        <BodyMap totals={totals} selected={selected} onSelect={setSelected} />
        <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 mt-2">
          {([0, 1, 2, 3, 4] as VolumeLevel[]).map((l) => (
            <span key={l} className="flex items-center gap-1 mono text-[9px] uppercase tracking-widest text-muted-foreground" data-level={l}>
              <i className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: "var(--lvl)" }} />
              {LEVEL_LABEL[l]}
            </span>
          ))}
        </div>
      </section>

      <section className="bg-panel border border-border rounded-md mb-3">
        {isLoading && <p className="mono text-xs text-muted-foreground p-3">loading…</p>}
        {ranked.map((g) => {
          const n = totals[g];
          const lvl = volumeLevel(n);
          const sel = selected === g;
          return (
            <button
              key={g}
              onClick={() => setSelected(sel ? null : g)}
              data-level={lvl}
              className={`w-full text-left px-3 py-2 border-b border-border last:border-0 ${sel ? "bg-panel-2" : ""} ${n === 0 ? "opacity-40" : ""}`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="mono text-xs uppercase tracking-wide">{MUSCLE_LABEL[g]}</span>
                <span className="mono text-sm font-bold" style={{ color: n > 0 ? "var(--lvl)" : undefined }}>
                  {fmtSets(n)} <span className="text-[10px] font-normal text-muted-foreground">séries</span>
                </span>
              </div>
              <div className="vol-bar mt-1">
                <i style={{ width: `${(n / max) * 100}%`, background: "var(--lvl)" }} />
              </div>
            </button>
          );
        })}
      </section>

      {unclassified.length > 0 && (
        <section className="bg-panel border border-failure/40 rounded-md mb-3">
          <p className="mono text-[10px] uppercase tracking-widest text-failure px-3 py-2 border-b border-border">
            não classificados · {fmtSets(totals.other)} séries
          </p>
          {unclassified.map((u) => (
            <div key={u.name} className="flex items-center gap-2 px-3 py-2 border-b border-border last:border-0">
              <span className="mono text-xs uppercase flex-1 min-w-0 truncate">{u.name}</span>
              <span className="mono text-[10px] text-muted-foreground">{u.sets}</span>
              <select
                defaultValue="other"
                onChange={(e) => classify(u.name, e.target.value as MuscleGroup)}
                className="bg-background border border-input rounded px-1 py-1 mono text-[11px] outline-none focus:border-primary"
                aria-label={`grupo de ${u.name}`}
              >
                {MUSCLE_GROUPS.map((g) => (
                  <option key={g} value={g}>{g === "other" ? "— grupo —" : MUSCLE_LABEL[g]}</option>
                ))}
              </select>
            </div>
          ))}
        </section>
      )}
      <p className="mono text-[9px] uppercase tracking-widest text-muted-foreground text-center mb-2">
        só séries VÁL contam · semana {toYmd(week.startDate)}
      </p>
      <div className="h-4" />
    </div>
  );
}
