import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, ClipboardList, GripVertical, MoreHorizontal, Plus, Save, Trash2, Trophy } from "lucide-react";
import { db } from "@/lib/db";
import {
  addExercise,
  applyTemplate,
  deleteSession,
  exerciseContext,
  finishSession,
  reopenSession,
  reorder,
  restoreSession,
  templateFromSession,
  updateSession,
} from "@/lib/actions";
import { autoPush } from "@/lib/github-backup";
import { stopRest, useNow, useRest } from "@/lib/rest-timer";
import { useActivePins, useCatalog, useSettings } from "@/lib/hooks";
import { computeTiming, fmtDoneSets, findPRs, fmtKg, groupSets, statsOf } from "@/lib/training";
import { SMALL_GROUPS } from "@/lib/muscles";
import { fmtDate, fmtDuration, fmtMinutes } from "@/lib/dates";
import { ExerciseCard } from "@/components/ExerciseCard";
import { ExercisePicker } from "@/components/ExercisePicker";
import { DragHandle, SortableList, SortableRow } from "@/components/SortableList";
import { Confirm, Sheet, TextArea, undoToast } from "@/components/ui";
import type { Exercise, Session, WorkSet } from "@/lib/types";
import { PinForm, PinnedBanners } from "@/components/Pins";

export const Route = createFileRoute("/treino/$id")({ component: SessionPage });

function SessionPage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const catalog = useCatalog();
  const settings = useSettings();
  const data = useLiveQuery(async () => {
    const session = await db.sessions.get(id);
    if (!session) return { session: null } as const;
    const [exercises, sets, template] = await Promise.all([
      db.exercises.where("sessionId").equals(id).sortBy("position"),
      db.sets.where("sessionId").equals(id).toArray(),
      session.templateId ? db.templates.get(session.templateId) : undefined,
    ]);
    return { session, exercises, sets, template };
  }, [id]);
  const templatePins = useActivePins("template", data?.session?.templateId ?? null);
  const [rirFor, setRirFor] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const [menu, setMenu] = useState(false);
  const [finish, setFinish] = useState(false);
  const setsByExercise = useMemo(() => groupSets(data?.sets ?? []), [data?.sets]);

  if (!data) return <div className="page" />;
  if (!data.session) {
    return (
      <div className="page">
        <p className="text-muted-foreground mb-4">Treino não encontrado (talvez tenha sido excluído).</p>
        <Link to="/" className="btn">voltar</Link>
      </div>
    );
  }
  const { session, exercises, sets, template } = data;
  const done = sets.filter((s) => s.completedAt != null).length;

  const move = (i: number, dir: -1 | 1) => {
    const ids = exercises.map((e) => e.id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    void reorder("exercises", ids);
  };

  return (
    <div className="page max-w-3xl">
      <header className="flex items-center gap-1 mb-3 -ml-2">
        <Link to="/" className="icon-btn" aria-label="voltar"><ArrowLeft size={22} /></Link>
        <div className="flex-1 min-w-0">
          <h1 className="font-semibold text-[18px] truncate">{template?.name ?? "treino livre"}</h1>
          <div className="label">
            {fmtDate(session.date)} · {fmtDoneSets(done)}{session.endedAt ? " · finalizado" : ""}
          </div>
        </div>
        <SessionClock session={session} sets={sets} />
        <button className="icon-btn" onClick={() => setMenu(true)} aria-label="opções do treino"><MoreHorizontal size={22} /></button>
      </header>

      {templatePins.length > 0 && (
        <div className="flex flex-col gap-1.5 mb-3">
          <PinnedBanners pins={templatePins} sessionId={session.id} />
        </div>
      )}

      <div className="flex flex-col gap-3">
        {exercises.map((ex, i) => (
          <ExerciseCard
            key={ex.id}
            exercise={ex}
            sets={setsByExercise.get(ex.id) ?? []}
            session={session}
            catalog={catalog.get(ex.nameKey)}
            step={SMALL_GROUPS.includes(catalog.get(ex.nameKey)?.group ?? "other") ? settings.stepSmall : settings.stepBig}
            restDefault={settings.restDefault}
            index={i}
            count={exercises.length}
            onMove={(dir) => move(i, dir)}
            rirFor={rirFor}
            setRirFor={setRirFor}
          />
        ))}
      </div>

      {exercises.length === 0 && (
        <p className="text-muted-foreground text-[15px] my-6 text-center">Nenhum exercício ainda. Adicione o primeiro abaixo.</p>
      )}

      <div className="grid gap-2 mt-4">
        <button className="btn" onClick={() => setPicker(true)}><Plus size={18} /> exercício</button>
        {session.endedAt ? (
          <button className="btn" onClick={() => reopenSession(session.id)}>reabrir treino</button>
        ) : (
          <button className="btn btn-primary" onClick={() => setFinish(true)} disabled={exercises.length === 0}>finalizar treino</button>
        )}
      </div>

      <ExercisePicker open={picker} onClose={() => setPicker(false)} onPick={(name) => void addExercise(session.id, name)} />
      {menu && (
        <SessionMenu
          onClose={() => setMenu(false)}
          sessionId={session.id}
          date={session.date}
          note={session.note}
          templateId={session.templateId}
          exercises={exercises}
          onDeleted={() => navigate({ to: "/" })}
        />
      )}
      {finish && (
        <FinishSheet
          onClose={() => setFinish(false)}
          onFinished={() => navigate({ to: "/" })}
          session={session}
          exercises={exercises}
          sets={sets}
          setsByExercise={setsByExercise}
        />
      )}
    </div>
  );
}

function SessionClock({ session, sets }: { session: Session; sets: WorkSet[] }) {
  const now = useNow(1000);
  const t = computeTiming(session, sets, now);
  if (t.start == null) return null;
  return <span className="mono text-[15px] text-primary px-1" aria-label="duração do treino">{fmtDuration(t.total)}</span>;
}

function SessionMenu({ onClose, sessionId, date, note, templateId, exercises, onDeleted }: {
  onClose: () => void;
  sessionId: string;
  date: string;
  note: string;
  templateId: string | null;
  exercises: Exercise[];
  onDeleted: () => void;
}) {
  const templates = useLiveQuery(() => db.templates.orderBy("position").toArray(), [], []);
  const [confirm, setConfirm] = useState(false);
  const [planName, setPlanName] = useState("");

  return (
    <Sheet open onClose={onClose} title="treino">
      <div className="flex flex-col gap-5">
        <div>
          <label className="label block mb-1.5" htmlFor="s-date">data</label>
          <input id="s-date" type="date" className="field" value={date} onChange={(e) => e.target.value && updateSession(sessionId, { date: e.target.value })} />
        </div>
        <div>
          <span className="label block mb-1.5">observações do treino</span>
          <TextArea value={note} onSave={(v) => updateSession(sessionId, { note: v })} placeholder="como foi o treino, sono, energia…" rows={3} aria-label="observações do treino" />
        </div>

        {templateId && (
          <PinForm
            scope="template"
            target={templateId}
            sessionId={sessionId}
            label="lembrar no próximo treino deste plano"
            placeholder="ex.: chegar 10 min antes"
            onSaved={() => toast("lembrete salvo para o próximo treino deste plano")}
          />
        )}

        {exercises.length > 1 && (
          <div>
            <span className="label block mb-1.5">ordem dos exercícios (arraste)</span>
            <SortableList items={exercises} onReorder={(ids) => reorder("exercises", ids)} className="flex flex-col gap-1">
              {(e) => (
                <SortableRow key={e.id} id={e.id} className="flex items-center gap-1 rounded-lg border bg-background pr-3">
                  <DragHandle label={`arrastar ${e.name}`}><GripVertical size={18} /></DragHandle>
                  <span className="truncate">{e.name}</span>
                </SortableRow>
              )}
            </SortableList>
          </div>
        )}

        {templates.length > 0 && (
          <div>
            <span className="label block mb-1.5">adicionar exercícios de um plano</span>
            <div className="flex flex-wrap gap-2">
              {templates.map((t) => (
                <button key={t.id} className="btn btn-sm" onClick={async () => { await applyTemplate(t.id, sessionId); toast(`exercícios de ${t.name} adicionados`); onClose(); }}>
                  <ClipboardList size={15} /> {t.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <form onSubmit={async (e) => { e.preventDefault(); await templateFromSession(sessionId, planName); toast(`plano “${planName || "novo plano"}” criado`); onClose(); }}>
          <label className="label block mb-1.5" htmlFor="s-plan">salvar este treino como plano</label>
          <div className="flex gap-2">
            <input id="s-plan" className="field" value={planName} onChange={(e) => setPlanName(e.target.value)} placeholder="nome do plano" />
            <button className="btn"><Save size={16} /></button>
          </div>
        </form>

        <button className="btn btn-danger" onClick={() => setConfirm(true)}><Trash2 size={16} /> excluir treino</button>
      </div>
      <Confirm
        open={confirm}
        onClose={() => setConfirm(false)}
        title="excluir treino"
        message="O treino e todas as séries serão apagados. Você ainda pode desfazer logo em seguida."
        action="excluir"
        onConfirm={async () => {
          void stopRest();
          const snap = await deleteSession(sessionId);
          onDeleted();
          if (snap) undoToast("treino excluído", () => restoreSession(snap));
        }}
      />
    </Sheet>
  );
}

function FinishSheet({ onClose, onFinished, session, exercises, sets, setsByExercise }: {
  onClose: () => void;
  onFinished: () => void;
  session: Session;
  exercises: Exercise[];
  sets: WorkSet[];
  setsByExercise: Map<string, WorkSet[]>;
}) {
  const rest = useRest();
  const timing = computeTiming({ ...session, endedAt: Date.now() }, sets);
  const { sets: work, tonnage } = statsOf(sets);
  const pending = sets.filter((s) => s.completedAt == null).length;
  const prs = useLiveQuery(async () => {
    const contexts = await Promise.all(exercises.map((ex) => exerciseContext(ex.nameKey, session)));
    return exercises.flatMap((ex, i) => {
      const exSets = setsByExercise.get(ex.id) ?? [];
      return [...findPRs(exSets, contexts[i].best)].map(([setId, kinds]) => {
        const s = exSets.find((x) => x.id === setId)!;
        return { name: ex.name, text: `${fmtKg(s.weight)} kg × ${s.reps}${kinds.includes("e1rm") ? " (melhor 1RM estimado)" : " (maior carga)"}` };
      });
    });
  }, [exercises, setsByExercise]);
  const [improvement, setImprovement] = useState(session.improvement);
  const [planName, setPlanName] = useState("");
  const maxSecs = Math.max(1, ...exercises.map((e) => timing.perExercise.get(e.id) ?? 0));

  async function confirm() {
    if (rest) await stopRest();
    await updateSession(session.id, { improvement: improvement.trim() });
    if (planName.trim()) await templateFromSession(session.id, planName);
    await finishSession(session.id);
    onFinished();
    toast.success("treino salvo");
    const pushed = await autoPush();
    if (pushed === "ok") toast("backup enviado ao GitHub");
  }

  return (
    <Sheet open onClose={onClose} title="finalizar treino">
      <div className="grid grid-cols-3 gap-2 mb-4">
        <Stat label="duração" value={fmtMinutes(timing.total)} />
        <Stat label="séries" value={String(work.length)} />
        <Stat label="volume" value={`${fmtKg(Math.round(tonnage / 10) / 100)} t`} />
      </div>

      {pending > 0 && (
        <p className="text-[14px] text-rir mb-3">{pending} série(s) não concluída(s) — elas não contam no histórico.</p>
      )}

      {prs && prs.length > 0 && (
        <div className="mb-4">
          <span className="label block mb-1.5">recordes 🏆</span>
          <ul className="flex flex-col gap-1">
            {prs.map((p, i) => (
              <li key={i} className="flex items-center gap-2 text-[15px]"><Trophy size={15} className="text-rir shrink-0" /> <b>{p.name}</b> <span className="mono text-muted-foreground">{p.text}</span></li>
            ))}
          </ul>
        </div>
      )}

      {timing.total >= 60 && (
        <div className="mb-4">
          <span className="label block mb-1.5">tempo por exercício</span>
          <ul className="flex flex-col gap-1.5">
            {exercises.map((e) => {
              const secs = timing.perExercise.get(e.id) ?? 0;
              return (
                <li key={e.id} className="text-[14px]">
                  <div className="flex justify-between gap-2"><span className="truncate">{e.name}</span><span className="mono text-muted-foreground">{fmtMinutes(secs)}</span></div>
                  <div className="h-1.5 rounded-full bg-panel-2 overflow-hidden mt-1"><div className="h-full bg-primary/70" style={{ width: `${(secs / maxSecs) * 100}%` }} /></div>
                </li>
              );
            })}
          </ul>
          <p className="text-[13px] text-muted-foreground mt-2">Descanso registrado: {fmtMinutes(timing.rest)} de {fmtMinutes(timing.total)}.</p>
        </div>
      )}

      <label className="label block mb-1.5" htmlFor="f-imp">o que melhorar no próximo</label>
      <textarea id="f-imp" className="field mb-4" rows={2} value={improvement} onChange={(e) => setImprovement(e.target.value)} placeholder="ex.: descansar menos no supino" />

      {!session.templateId && (
        <>
          <label className="label block mb-1.5" htmlFor="f-plan">salvar como plano (opcional)</label>
          <input id="f-plan" className="field mb-4" value={planName} onChange={(e) => setPlanName(e.target.value)} placeholder="nome do plano" />
        </>
      )}

      <button className="btn btn-primary w-full" onClick={confirm}>salvar e finalizar</button>
    </Sheet>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-background border p-3 text-center">
      <div className="mono text-[20px] font-bold">{value}</div>
      <div className="label mt-0.5">{label}</div>
    </div>
  );
}
