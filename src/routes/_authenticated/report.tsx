import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Scatter,
  ComposedChart,
} from "recharts";

export const Route = createFileRoute("/_authenticated/report")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Relatório de progressão — LOG // TREINO" },
      { name: "description", content: "Evolução de carga máxima e volume por exercício, contando apenas séries válidas." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Relatório de progressão — LOG // TREINO" },
      { property: "og:description", content: "Carga máxima e volume por exercício ao longo do tempo." },
    ],
  }),
  component: ReportPage,
});

type Metric = "max" | "volume";

interface Point {
  date: string;
  max: number;
  volume: number;
  bestReps: number;
  hasFailure: boolean;
  hasRir: boolean;
}

function ReportPage() {
  const [metric, setMetric] = useState<Metric>("max");
  const [exercise, setExercise] = useState<string>("");

  const { data: names = [] } = useQuery({
    queryKey: ["report-names"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exercises")
        .select("name, exercise_sets(id)")
        .order("name");
      if (error) throw error;
      const used = new Set<string>();
      (data ?? []).forEach((e: any) => {
        if ((e.exercise_sets ?? []).length > 0) used.add(e.name);
      });
      return Array.from(used).sort();
    },
  });

  const { data: points = [] } = useQuery({
    queryKey: ["report-data", exercise],
    enabled: !!exercise,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exercises")
        .select("id, name, workout_sessions!inner(date), exercise_sets(weight, reps, status, set_kind)")
        .eq("name", exercise);
      if (error) throw error;
      const byDate = new Map<string, Point>();
      (data ?? []).forEach((row: any) => {
        const date = row.workout_sessions.date as string;
        const allSets = (row.exercise_sets ?? []) as { weight: number; reps: number; status: string; set_kind: string }[];
        const sets = allSets.filter((s) => s.set_kind === "valid");
        if (sets.length === 0) return;
        let max = 0;
        let bestReps = 0;
        let volume = 0;
        let hasFailure = false;
        let hasRir = false;
        sets.forEach((s) => {
          if (s.weight > max || (s.weight === max && s.reps > bestReps)) {
            max = s.weight;
            bestReps = s.reps;
          }
          volume += s.weight * s.reps;
          if (s.status === "failure") hasFailure = true;
          if (s.status === "rir") hasRir = true;
        });
        const prev = byDate.get(date);
        if (prev) {
          prev.volume += volume;
          if (max > prev.max) { prev.max = max; prev.bestReps = bestReps; }
          prev.hasFailure = prev.hasFailure || hasFailure;
          prev.hasRir = prev.hasRir || hasRir;
        } else {
          byDate.set(date, { date, max, volume, bestReps, hasFailure, hasRir });
        }
      });
      return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
    },
  });

  const stats = useMemo(() => {
    if (points.length === 0) return null;
    const values = points.map((p) => (metric === "max" ? p.max : p.volume));
    const record = Math.max(...values);
    const first = values[0];
    const last = values[values.length - 1];
    const delta = last - first;
    const pct = first ? (delta / first) * 100 : 0;
    return { record, count: points.length, delta, pct };
  }, [points, metric]);

  return (
    <div className="max-w-2xl mx-auto px-4 pt-4">
      <header className="mb-3">
        <h1 className="mono text-sm font-bold uppercase tracking-widest">
          <span className="text-primary">//</span> relatório
        </h1>
        <p className="mono text-[10px] uppercase tracking-widest text-muted-foreground mt-1">
          apenas séries válidas · aqc/prep/pap ignoradas
        </p>
      </header>

      <div className="bg-panel border border-border rounded-md p-3 mb-3 space-y-3">
        <div>
          <label className="mono text-[10px] uppercase tracking-widest text-muted-foreground block mb-1">exercício</label>
          <select
            value={exercise}
            onChange={(e) => setExercise(e.target.value)}
            className="w-full bg-background border border-input rounded px-2 py-2 mono text-sm focus:border-primary outline-none"
          >
            <option value="">— selecione —</option>
            {names.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </div>
        <div className="flex border border-border rounded overflow-hidden">
          <button
            onClick={() => setMetric("max")}
            className="flex-1 mono text-[11px] uppercase tracking-widest py-2"
            style={{
              background: metric === "max" ? "var(--color-primary)" : "transparent",
              color: metric === "max" ? "var(--color-primary-foreground)" : "var(--color-muted-foreground)",
            }}
          >
            carga máx
          </button>
          <button
            onClick={() => setMetric("volume")}
            className="flex-1 mono text-[11px] uppercase tracking-widest py-2"
            style={{
              background: metric === "volume" ? "var(--color-primary)" : "transparent",
              color: metric === "volume" ? "var(--color-primary-foreground)" : "var(--color-muted-foreground)",
            }}
          >
            volume
          </button>
        </div>
      </div>

      {!exercise && (
        <p className="mono text-xs text-muted-foreground uppercase tracking-widest text-center py-10">
          selecione um exercício
        </p>
      )}

      {exercise && points.length === 0 && (
        <p className="mono text-xs text-muted-foreground uppercase tracking-widest text-center py-10">sem dados</p>
      )}

      {exercise && stats && (
        <>
          <div className="grid grid-cols-3 gap-2 mb-3">
            <StatBox label="recorde" value={metric === "max" ? `${stats.record}kg` : `${stats.record.toFixed(0)}`} />
            <StatBox label="sessões" value={String(stats.count)} />
            <StatBox
              label="δ total"
              value={`${stats.delta >= 0 ? "+" : ""}${stats.delta.toFixed(1)}${metric === "max" ? "kg" : ""}`}
              sub={`${stats.pct >= 0 ? "+" : ""}${stats.pct.toFixed(0)}%`}
              positive={stats.delta >= 0}
            />
          </div>

          <div className="bg-panel border border-border rounded-md p-2 mb-3 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={points} margin={{ top: 12, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#2a2d34" strokeDasharray="2 4" />
                <XAxis
                  dataKey="date"
                  tick={{ fill: "#888", fontSize: 10, fontFamily: "JetBrains Mono" }}
                  tickFormatter={(d) => d.slice(5)}
                />
                <YAxis tick={{ fill: "#888", fontSize: 10, fontFamily: "JetBrains Mono" }} width={40} />
                <Tooltip
                  contentStyle={{ background: "#1E2127", border: "1px solid #2a2d34", fontFamily: "JetBrains Mono", fontSize: 12 }}
                  labelStyle={{ color: "#C8FF4D" }}
                />
                <Line
                  type="monotone"
                  dataKey={metric}
                  stroke="#C8FF4D"
                  strokeWidth={2}
                  dot={(props: any) => {
                    const p = props.payload as Point;
                    const color = p.hasFailure ? "#E5533D" : p.hasRir ? "#E8A33D" : "#C8FF4D";
                    return <circle cx={props.cx} cy={props.cy} r={4} fill={color} stroke="#16181C" strokeWidth={1.5} />;
                  }}
                  activeDot={{ r: 6 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="bg-panel border border-border rounded-md overflow-hidden">
            <div className="grid grid-cols-[1fr_1fr_1fr_60px] mono text-[10px] uppercase tracking-widest text-muted-foreground border-b border-border px-3 py-2">
              <span>data</span>
              <span>melhor</span>
              <span>vol</span>
              <span className="text-right">stat</span>
            </div>
            {[...points].reverse().map((p) => (
              <div key={p.date} className="grid grid-cols-[1fr_1fr_1fr_60px] mono text-xs px-3 py-1.5 border-b border-border last:border-0">
                <span>{p.date.slice(5)}</span>
                <span>{p.max}×{p.bestReps}</span>
                <span>{p.volume.toFixed(0)}</span>
                <span className="text-right" style={{ color: p.hasFailure ? "var(--color-failure)" : p.hasRir ? "var(--color-rir)" : "var(--color-muted-foreground)" }}>
                  {p.hasFailure ? "FAIL" : p.hasRir ? "RIR" : "OK"}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
      <DurationSection />
      <div className="h-4" />
    </div>
  );
}

function DurationSection() {
  const { data = [] } = useQuery({
    queryKey: ["report-durations"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("workout_sessions")
        .select("id, date, started_at, ended_at, exercises(exercise_sets(rest_seconds))")
        .not("started_at", "is", null)
        .not("ended_at", "is", null)
        .order("date");
      if (error) throw error;
      return (data ?? []).map((s: any) => {
        const min = Math.round((new Date(s.ended_at).getTime() - new Date(s.started_at).getTime()) / 60000);
        const rest = Math.round(
          (s.exercises ?? []).flatMap((e: any) => e.exercise_sets ?? []).reduce((a: number, x: any) => a + (x.rest_seconds ?? 0), 0) / 60,
        );
        return { date: s.date as string, min, rest };
      });
    },
  });
  if (data.length === 0) return null;
  const avg = Math.round(data.reduce((a, d) => a + d.min, 0) / data.length);
  const longest = Math.max(...data.map((d) => d.min));
  const restPct = Math.round((data.reduce((a, d) => a + d.rest, 0) / Math.max(1, data.reduce((a, d) => a + d.min, 0))) * 100);
  return (
    <section className="mt-6">
      <h2 className="mono text-sm font-bold uppercase tracking-widest mb-2">
        <span className="text-primary">//</span> duração dos treinos
      </h2>
      <div className="grid grid-cols-3 gap-2 mb-3">
        <StatBox label="média" value={`${avg}min`} />
        <StatBox label="mais longo" value={`${longest}min`} />
        <StatBox label="em descanso" value={`${restPct}%`} />
      </div>
      <div className="bg-panel border border-border rounded-md p-2 h-60">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 12, right: 10, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="#2a2d34" strokeDasharray="2 4" />
            <XAxis dataKey="date" tick={{ fill: "#888", fontSize: 10, fontFamily: "JetBrains Mono" }} tickFormatter={(d) => d.slice(5)} />
            <YAxis tick={{ fill: "#888", fontSize: 10, fontFamily: "JetBrains Mono" }} width={40} unit="m" />
            <Tooltip contentStyle={{ background: "#1E2127", border: "1px solid #2a2d34", fontFamily: "JetBrains Mono", fontSize: 12 }} labelStyle={{ color: "#C8FF4D" }} />
            <Line type="monotone" dataKey="min" name="total (min)" stroke="#C8FF4D" strokeWidth={2} />
            <Line type="monotone" dataKey="rest" name="descanso (min)" stroke="#E8A33D" strokeWidth={2} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

function StatBox({ label, value, sub, positive }: { label: string; value: string; sub?: string; positive?: boolean }) {
  return (
    <div className="bg-panel border border-border rounded-md p-3">
      <div className="mono text-[9px] uppercase tracking-widest text-muted-foreground">{label}</div>
      <div className="mono text-lg font-bold text-primary mt-1">{value}</div>
      {sub && (
        <div className="mono text-[10px]" style={{ color: positive ? "var(--color-primary)" : "var(--color-failure)" }}>
          {sub}
        </div>
      )}
    </div>
  );
}
