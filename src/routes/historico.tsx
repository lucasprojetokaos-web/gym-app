import { Link, createFileRoute } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { ChevronDown, Pencil, Trash2, Trophy } from "lucide-react";
import { db } from "@/lib/db";
import { deleteSession, restoreSession } from "@/lib/actions";
import { useAllData } from "@/lib/hooks";
import { computeTiming, findPRs, fmtKg, isWork, priorBest, exerciseHistory, statsOf } from "@/lib/training";
import { fmtDate, fmtMinutes } from "@/lib/dates";
import { Confirm, Empty, PageHeader, undoToast } from "@/components/ui";
import type { Exercise, Session, WorkSet } from "@/lib/types";

export const Route = createFileRoute("/historico")({ component: HistoryPage });

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

function HistoryPage() {
  const all = useAllData();
  const templates = useLiveQuery(() => db.templates.toArray(), [], []);
  const [q, setQ] = useState("");
  const [toDelete, setToDelete] = useState<string | null>(null);

  const rows = useMemo(() => {
    if (!all) return [];
    const exBySession = new Map<string, Exercise[]>();
    for (const e of all.exercises) exBySession.set(e.sessionId, [...(exBySession.get(e.sessionId) ?? []), e]);
    const histories = new Map<string, ReturnType<typeof exerciseHistory>>();
    const historyOf = (key: string) => {
      if (!histories.has(key)) histories.set(key, exerciseHistory(key, all.sessions, all.exercises, all.setsByExercise));
      return histories.get(key)!;
    };
    return [...all.sessions].reverse().map((s) => {
      const exercises = (exBySession.get(s.id) ?? []).sort((a, b) => a.position - b.position);
      const sets = exercises.flatMap((e) => all.setsByExercise.get(e.id) ?? []);
      const prCount = exercises.reduce((n, e) => n + findPRs(all.setsByExercise.get(e.id) ?? [], priorBest(historyOf(e.nameKey), s)).size, 0);
      return { session: s, exercises, sets, work: sets.filter(isWork).length, prCount, duration: computeTiming(s, sets).total };
    });
  }, [all]);

  const key = q.trim().toLowerCase();
  const filtered = key
    ? rows.filter((r) => r.session.date.includes(key) || r.exercises.some((e) => e.nameKey.includes(key)) || r.session.note.toLowerCase().includes(key))
    : rows;

  let lastMonth = "";
  return (
    <div className="page max-w-3xl">
      <PageHeader title="histórico" />
      <input className="field mb-4" value={q} onChange={(e) => setQ(e.target.value)} placeholder="buscar exercício, data ou nota…" aria-label="buscar no histórico" />
      {all && rows.length === 0 && <Empty>Nenhum treino registrado ainda.</Empty>}
      {all && rows.length > 0 && filtered.length === 0 && <Empty>Nada encontrado para “{q}”.</Empty>}
      <div className="flex flex-col gap-2">
        {filtered.map((r) => {
          const [y, m] = r.session.date.split("-");
          const month = `${MONTHS[Number(m) - 1]} ${y}`;
          const header = month !== lastMonth ? (lastMonth = month) : null;
          return (
            <div key={r.session.id}>
              {header && <h2 className="label mt-4 mb-2 first:mt-0">{header}</h2>}
              <SessionItem {...r} templateName={templates.find((t) => t.id === r.session.templateId)?.name} setsByExercise={all!.setsByExercise} onDelete={() => setToDelete(r.session.id)} />
            </div>
          );
        })}
      </div>
      <Confirm
        open={toDelete != null}
        onClose={() => setToDelete(null)}
        title="excluir treino"
        message="O treino e todas as séries serão apagados. Você ainda pode desfazer logo em seguida."
        action="excluir"
        onConfirm={async () => {
          const snap = toDelete ? await deleteSession(toDelete) : null;
          if (snap) undoToast("treino excluído", () => restoreSession(snap));
        }}
      />
    </div>
  );
}

function SessionItem({ session, exercises, work, prCount, duration, templateName, setsByExercise, onDelete }: {
  session: Session;
  exercises: Exercise[];
  work: number;
  prCount: number;
  duration: number;
  templateName?: string;
  setsByExercise: Map<string, WorkSet[]>;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <article className="card">
      <button className="w-full text-left p-4 flex items-start gap-3" onClick={() => setOpen(!open)} aria-expanded={open}>
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="font-semibold text-[16px]">{fmtDate(session.date)}</span>
            <span className="text-muted-foreground text-[15px] truncate">{templateName ?? "treino livre"}</span>
          </div>
          <div className="label mt-1 flex items-center gap-2 flex-wrap">
            <span>{work} séries</span>
            {duration > 0 && <span>· {fmtMinutes(duration)}</span>}
            {prCount > 0 && <span className="text-rir flex items-center gap-1">· <Trophy size={12} /> {prCount}</span>}
            {session.endedAt == null && <span className="text-primary">· em aberto</span>}
          </div>
          {!open && <div className="text-[14px] text-muted-foreground mt-1.5 line-clamp-2">{exercises.map((e) => e.name).join(" · ")}</div>}
        </div>
        <ChevronDown size={20} className={`text-muted-foreground shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="px-4 pb-4 flex flex-col gap-3">
          {exercises.map((e) => {
            const sets = (setsByExercise.get(e.id) ?? []).filter((s) => s.completedAt != null);
            const st = statsOf(sets);
            return (
              <div key={e.id}>
                <div className="flex justify-between gap-2">
                  <span className="font-semibold text-[15px]">{e.name}</span>
                  {st.best && <span className="mono text-[13px] text-muted-foreground shrink-0">melhor {fmtKg(st.best.weight)}×{st.best.reps}</span>}
                </div>
                <div className="flex flex-wrap gap-1.5 mt-1">
                  {sets.length === 0 && <span className="text-[13px] text-muted-foreground">nenhuma série concluída</span>}
                  {sets.map((s) => (
                    <span key={s.id} className={`mono text-[13px] rounded border px-1.5 py-0.5 ${s.kind !== "valid" ? "text-muted-foreground border-dashed" : s.rir === 0 ? "text-failure border-failure/50" : ""}`}>
                      {fmtKg(s.weight)}×{s.reps}
                      {s.rir != null ? (s.rir === 0 ? " F" : ` @${s.rir}`) : ""}
                    </span>
                  ))}
                </div>
                {e.note && <p className="text-[13px] italic text-muted-foreground mt-1">“{e.note}”</p>}
              </div>
            );
          })}
          {session.note && <p className="text-[14px] text-muted-foreground border-t pt-2">📝 {session.note}</p>}
          {session.improvement && <p className="text-[14px] text-rir">→ melhorar: {session.improvement}</p>}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <Link to="/treino/$id" params={{ id: session.id }} className="btn btn-sm"><Pencil size={15} /> abrir / editar</Link>
            <button className="btn btn-sm btn-danger" onClick={onDelete}><Trash2 size={15} /> excluir</button>
          </div>
        </div>
      )}
    </article>
  );
}
