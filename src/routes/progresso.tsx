import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChevronLeft, ChevronRight, Trophy } from "lucide-react";
import { useAllData, useCatalog } from "@/lib/hooks";
import { computeTiming, exerciseHistory, fmtKg, isWork, type HistoryPoint } from "@/lib/training";
import { LEVEL_LABEL, MUSCLE_GROUPS, MUSCLE_LABEL, computeVolume, fmtSets, volumeLevel, type MuscleGroup, type VolumeLevel } from "@/lib/muscles";
import { addDays, fmtDate, fmtMinutes, fmtShort, todayYmd, weekRange } from "@/lib/dates";
import { BodyMap } from "@/components/BodyMap";
import { Empty, PageHeader } from "@/components/ui";

type Tab = "exercicio" | "volume" | "tempo";
export const Route = createFileRoute("/progresso")({
  component: Progress,
  validateSearch: (s: Record<string, unknown>): { aba?: Tab; ex?: string } => ({
    aba: s.aba === "volume" || s.aba === "tempo" ? s.aba : undefined,
    ex: typeof s.ex === "string" ? s.ex : undefined,
  }),
});

const C = { primary: "#C8FF4D", muted: "#9AA0AA", grid: "#30343B", panel: "#1E2127" };
const tooltip = { contentStyle: { background: C.panel, border: `1px solid ${C.grid}`, borderRadius: 8, fontFamily: "JetBrains Mono", fontSize: 13 }, labelStyle: { color: C.muted } };

function Progress() {
  const { aba = "exercicio" } = Route.useSearch();
  const navigate = useNavigate({ from: "/progresso" });
  return (
    <div className="page max-w-5xl">
      <PageHeader title="progresso" />
      <div className="seg mb-4 max-w-md" role="tablist">
        {(["exercicio", "volume", "tempo"] as Tab[]).map((t) => (
          <button key={t} role="tab" aria-selected={aba === t} data-active={aba === t} onClick={() => navigate({ search: (s) => ({ ...s, aba: t === "exercicio" ? undefined : t }), replace: true })}>
            {t === "exercicio" ? "exercício" : t === "volume" ? "volume" : "duração"}
          </button>
        ))}
      </div>
      {aba === "exercicio" && <ExerciseTab />}
      {aba === "volume" && <VolumeTab />}
      {aba === "tempo" && <TimeTab />}
    </div>
  );
}

type Metric = "e1rm" | "maxWeight" | "tonnage";
const METRIC_LABEL: Record<Metric, string> = { e1rm: "1RM estimado", maxWeight: "carga máx.", tonnage: "volume (kg×reps)" };

function ExerciseTab() {
  const all = useAllData();
  const catalog = useCatalog();
  const { ex } = Route.useSearch();
  const navigate = useNavigate({ from: "/progresso" });
  const [metric, setMetric] = useState<Metric>("e1rm");

  const options = useMemo(() => {
    if (!all) return [];
    const count = new Map<string, number>();
    for (const e of all.exercises) if ((all.setsByExercise.get(e.id) ?? []).some(isWork)) count.set(e.nameKey, (count.get(e.nameKey) ?? 0) + 1);
    return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([key, n]) => ({ key, n, name: catalog.get(key)?.name ?? all.exercises.find((e) => e.nameKey === key)!.name }));
  }, [all, catalog]);

  const key = ex && options.some((o) => o.key === ex) ? ex : options[0]?.key;
  const history = useMemo(() => (all && key ? exerciseHistory(key, all.sessions, all.exercises, all.setsByExercise) : []), [all, key]);

  if (!all) return null;
  if (options.length === 0) return <Empty>Conclua algumas séries válidas para ver a evolução de cada exercício.</Empty>;

  const value = (p: HistoryPoint) => (metric === "e1rm" ? p.e1rm : metric === "maxWeight" ? p.maxWeight : p.tonnage);
  const chart = history.map((p) => ({ date: fmtShort(p.date), v: value(p) })).filter((d) => d.v != null);
  const recordE = history.reduce<HistoryPoint | null>((m, p) => (p.e1rm != null && (!m || p.e1rm > (m.e1rm ?? 0)) ? p : m), null);
  const first = history.find((p) => value(p) != null);
  const last = [...history].reverse().find((p) => value(p) != null);
  const change = first && last && first !== last ? ((value(last)! - value(first)!) / value(first)!) * 100 : null;

  return (
    <div className="grid gap-4 md:grid-cols-[1fr_340px] items-start">
      <div className="flex flex-col gap-3 min-w-0">
        <select className="field" value={key} onChange={(e) => navigate({ search: (s) => ({ ...s, ex: e.target.value }), replace: true })} aria-label="exercício">
          {options.map((o) => <option key={o.key} value={o.key}>{o.name} ({o.n})</option>)}
        </select>
        <div className="seg">
          {(Object.keys(METRIC_LABEL) as Metric[]).map((m) => (
            <button key={m} data-active={metric === m} onClick={() => setMetric(m)}>{m === "e1rm" ? "1RM est." : m === "maxWeight" ? "carga" : "volume"}</button>
          ))}
        </div>
        <div className="card p-3 pt-4">
          <div className="label mb-2 px-1">{METRIC_LABEL[metric]}</div>
          {chart.length < 2 ? (
            <p className="text-[14px] text-muted-foreground p-4 text-center">Registre mais um treino deste exercício para ver o gráfico.</p>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={chart} margin={{ top: 5, right: 8, bottom: 0, left: -12 }}>
                <CartesianGrid stroke={C.grid} vertical={false} />
                <XAxis dataKey="date" stroke={C.muted} fontSize={12} tickLine={false} minTickGap={16} />
                <YAxis stroke={C.muted} fontSize={12} tickLine={false} axisLine={false} domain={["auto", "auto"]} width={48} />
                <Tooltip {...tooltip} formatter={(v: number) => [fmtKg(Math.round(v * 10) / 10), METRIC_LABEL[metric]]} />
                <Line type="monotone" dataKey="v" stroke={C.primary} strokeWidth={2.5} dot={{ r: 3, fill: C.primary }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
        <p className="text-[13px] text-muted-foreground px-1">
          1RM estimado (Epley) usa a melhor série válida de até 12 reps: compara treinos com cargas e repetições diferentes.
        </p>
      </div>

      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-2">
          <div className="card p-3">
            <div className="label flex items-center gap-1"><Trophy size={12} className="text-rir" /> recorde 1RM</div>
            <div className="mono text-[22px] font-bold mt-1">{recordE?.e1rm != null ? fmtKg(recordE.e1rm) : "–"}</div>
            {recordE && <div className="label mt-0.5 normal-case">{fmtDate(recordE.date, false)}</div>}
          </div>
          <div className="card p-3">
            <div className="label">desde o início</div>
            <div className={`mono text-[22px] font-bold mt-1 ${change == null ? "" : change >= 0 ? "text-primary" : "text-failure"}`}>
              {change == null ? "–" : `${change >= 0 ? "+" : ""}${Math.round(change)}%`}
            </div>
            <div className="label mt-0.5 normal-case">{history.length} treinos</div>
          </div>
        </div>
        <div className="card overflow-hidden">
          <table className="w-full text-[14px]">
            <thead>
              <tr className="label text-left">
                <th className="p-2.5 font-normal">data</th>
                <th className="p-2.5 font-normal">melhor</th>
                <th className="p-2.5 font-normal text-right">1RM</th>
                <th className="p-2.5 font-normal text-right">vol.</th>
              </tr>
            </thead>
            <tbody className="mono">
              {[...history].reverse().slice(0, 30).map((p) => (
                <tr key={p.exerciseId} className="border-t">
                  <td className="p-2.5"><Link to="/treino/$id" params={{ id: p.sessionId }} className="underline decoration-border">{fmtShort(p.date)}</Link></td>
                  <td className="p-2.5">{p.best ? `${fmtKg(p.best.weight)}×${p.best.reps}` : "–"}</td>
                  <td className="p-2.5 text-right">{p.e1rm != null ? fmtKg(p.e1rm) : "–"}</td>
                  <td className="p-2.5 text-right text-muted-foreground">{fmtKg(p.tonnage)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function VolumeTab() {
  const all = useAllData();
  const catalog = useCatalog();
  const [anchor, setAnchor] = useState(todayYmd());
  const [selected, setSelected] = useState<MuscleGroup | null>(null);
  const { start, end } = weekRange(anchor);

  const vol = useMemo(() => {
    if (!all) return null;
    const inWeek = new Set(all.sessions.filter((s) => s.date >= start && s.date <= end).map((s) => s.id));
    const keys: string[] = [];
    for (const e of all.exercises) {
      if (!inWeek.has(e.sessionId)) continue;
      for (const s of all.setsByExercise.get(e.id) ?? []) if (isWork(s)) keys.push(e.nameKey);
    }
    const info = new Map([...catalog.values()].map((c) => [c.key, c]));
    for (const e of all.exercises) if (!info.has(e.nameKey)) info.set(e.nameKey, { key: e.nameKey, name: e.name, group: "other", secondaries: [], archived: false });
    return { ...computeVolume(keys, info), sets: keys.length, sessions: inWeek.size };
  }, [all, catalog, start, end]);

  if (!vol) return null;
  const groups = MUSCLE_GROUPS.filter((g) => g !== "other").sort((a, b) => vol.totals[b] - vol.totals[a]);
  const isCurrent = anchor >= weekRange(todayYmd()).start;

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,420px)_1fr] items-start">
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between card p-1">
          <button className="icon-btn" onClick={() => setAnchor(addDays(start, -7))} aria-label="semana anterior"><ChevronLeft /></button>
          <div className="text-center">
            <div className="font-semibold">{fmtDate(start, false)} – {fmtDate(end, false)}</div>
            <div className="label">{vol.sessions} treinos · {vol.sets} séries válidas</div>
          </div>
          <button className="icon-btn" onClick={() => setAnchor(addDays(start, 7))} disabled={isCurrent} aria-label="próxima semana"><ChevronRight /></button>
        </div>
        <div className="card p-4">
          <BodyMap totals={vol.totals} selected={selected} onSelect={setSelected} />
          <div className="flex flex-wrap gap-x-3 gap-y-1 mt-3 justify-center">
            {([1, 2, 3, 4, 5] as VolumeLevel[]).map((l) => (
              <span key={l} className="flex items-center gap-1.5 text-[12px] text-muted-foreground mono" data-level={l}>
                <i className="swatch" /> {LEVEL_LABEL[l]}
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <div className="card divide-y">
          {groups.map((g) => (
            <button
              key={g}
              className={`w-full text-left px-4 py-2.5 ${selected === g ? "bg-panel-2" : ""}`}
              data-level={volumeLevel(vol.totals[g])}
              onClick={() => setSelected(selected === g ? null : g)}
            >
              <div className="flex justify-between items-baseline gap-2">
                <span className="text-[15px]">{MUSCLE_LABEL[g]}</span>
                <span className="mono text-[15px]">
                  {fmtSets(vol.totals[g])}
                  {vol.totals[g] !== vol.direct[g] && <span className="text-muted-foreground text-[12px]"> ({fmtSets(vol.direct[g])} diretas)</span>}
                </span>
              </div>
              <div className="vol-bar mt-1.5"><i style={{ width: `${Math.min(100, (vol.totals[g] / 30) * 100)}%` }} /></div>
            </button>
          ))}
        </div>
        {vol.unclassified.length > 0 && (
          <Link to="/ajustes/exercicios" className="card p-3 border-rir/60 text-[14px]">
            <span className="text-rir font-semibold">Sem classificação:</span> {vol.unclassified.map((u) => `${u.name} (${u.sets})`).join(", ")} — toque para classificar.
          </Link>
        )}
        <p className="text-[13px] text-muted-foreground">
          Séries válidas concluídas por semana (seg–dom). Auxiliares contam fração (padrão 0,5). 10–19 é a faixa usual;
          20–30 ainda traz ganho, com retorno menor; acima de 30, atenção à recuperação.
        </p>
      </div>
    </div>
  );
}

function TimeTab() {
  const all = useAllData();
  const data = useMemo(() => {
    if (!all) return [];
    const setsBySession = new Map<string, import("@/lib/types").WorkSet[]>();
    for (const s of all.sets) setsBySession.set(s.sessionId, [...(setsBySession.get(s.sessionId) ?? []), s]);
    return all.sessions
      .map((s) => ({ date: fmtShort(s.date), min: Math.round(computeTiming(s, setsBySession.get(s.id) ?? []).total / 60), ended: s.endedAt != null }))
      .filter((d) => d.min > 0 && d.ended)
      .slice(-30);
  }, [all]);
  if (!all) return null;
  if (data.length === 0) return <Empty>Finalize treinos para ver a duração.</Empty>;
  const avg = data.reduce((a, d) => a + d.min, 0) / data.length;
  return (
    <div className="max-w-3xl flex flex-col gap-3">
      <div className="card p-3">
        <div className="label">média dos últimos {data.length} treinos</div>
        <div className="mono text-[22px] font-bold">{fmtMinutes(avg * 60)}</div>
      </div>
      <div className="card p-3 pt-4">
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={data} margin={{ top: 5, right: 8, bottom: 0, left: -16 }}>
            <CartesianGrid stroke={C.grid} vertical={false} />
            <XAxis dataKey="date" stroke={C.muted} fontSize={12} tickLine={false} minTickGap={12} />
            <YAxis stroke={C.muted} fontSize={12} tickLine={false} axisLine={false} unit="m" width={48} />
            <Tooltip {...tooltip} cursor={{ fill: C.grid }} formatter={(v: number) => [`${v} min`, "duração"]} />
            <Bar dataKey="min" fill={C.primary} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
