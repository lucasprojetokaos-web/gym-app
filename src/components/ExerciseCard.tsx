import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { ArrowDown, ArrowUp, Check, MoreHorizontal, Pin, Plus, Trash2, TrendingUp, Trophy } from "lucide-react";
import { db } from "@/lib/db";
import {
  addPinned,
  addSet,
  deleteExercise,
  deleteSet,
  dismissPinned,
  exerciseContext,
  moveSet,
  renameExercise,
  restFor,
  restoreExercise,
  restoreSet,
  toggleComplete,
  updateExercise,
  updateSet,
} from "@/lib/actions";
import { cancelRestFor, startRest } from "@/lib/rest-timer";
import { e1rm, findPRs, fmtKg, suggestNext } from "@/lib/training";
import { MUSCLE_LABEL, SMALL_GROUPS } from "@/lib/muscles";
import { fmtDate } from "@/lib/dates";
import { useSettings } from "@/lib/hooks";
import { SET_KINDS, SET_KIND_FULL, type CatalogEntry, type Exercise, type Session, type WorkSet } from "@/lib/types";
import { NumField, Sheet, TextArea, undoToast } from "./ui";

interface Props {
  exercise: Exercise;
  sets: WorkSet[];
  session: Session;
  catalog: CatalogEntry | undefined;
  index: number;
  count: number;
  onMove: (dir: -1 | 1) => void;
  /** Série que acabou de ser concluída: mostra a escolha rápida de RIR. */
  rirFor: string | null;
  setRirFor: (id: string | null) => void;
}

const RIR_CHOICES = [
  { v: 0, label: "F" },
  { v: 1, label: "1" },
  { v: 2, label: "2" },
  { v: 3, label: "3" },
  { v: 4, label: "4+" },
];
const rirLabel = (r: number | null) => (r == null ? "–" : r === 0 ? "F" : r >= 4 ? "4+" : String(r));

export function ExerciseCard({ exercise, sets, session, catalog, index, count, onMove, rirFor, setRirFor }: Props) {
  const settings = useSettings();
  const ctx = useLiveQuery(() => exerciseContext(exercise.nameKey, session), [exercise.nameKey, session.id, session.date]);
  const pins = useLiveQuery(
    () => db.pinned.where("[scope+target]").equals(["exercise", exercise.nameKey]).filter((p) => p.active).toArray(),
    [exercise.nameKey],
    [],
  );
  const [menu, setMenu] = useState(false);
  const [setSheet, setSetSheet] = useState<string | null>(null);

  const prs = findPRs(sets, ctx?.best ?? null);
  const step = catalog && SMALL_GROUPS.includes(catalog.group) ? settings.stepSmall : settings.stepBig;
  const suggestion = ctx ? suggestNext(ctx.prev, exercise.repMin, exercise.repMax, step) : null;
  // "Anterior" casa série com série do mesmo tipo (1ª válida com 1ª válida, aquecimento com aquecimento).
  const prevFor = (() => {
    const seen = new Map<string, number>();
    return new Map(sets.map((s) => {
      const n = seen.get(s.kind) ?? 0;
      seen.set(s.kind, n + 1);
      return [s.id, ctx?.prev.filter((p) => p.kind === s.kind)[n]] as const;
    }));
  })();
  const oldPins = pins.filter((p) => p.sourceSessionId !== session.id);
  const myPins = pins.filter((p) => p.sourceSessionId === session.id);
  let validNo = 0;

  /** Valor sugerido para o campo vazio: a sugestão de progressão (séries válidas) ou a série equivalente da última vez. */
  const hint = (s: WorkSet) => {
    const prev = prevFor.get(s.id);
    const sug = s.kind === "valid" ? suggestion : null;
    return { weight: sug?.weight ?? prev?.weight ?? null, reps: sug?.reps ?? prev?.reps ?? null };
  };

  async function complete(s: WorkSet) {
    // Sem valores digitados, conclui com os valores sugeridos (os mesmos do placeholder).
    const h = hint(s);
    const patch: Partial<WorkSet> = {};
    if (s.weight == null && h.weight != null) patch.weight = h.weight;
    if (s.reps == null && h.reps != null) patch.reps = h.reps;
    if (Object.keys(patch).length) await updateSet(s.id, patch);
    const done = await toggleComplete(s.id);
    if (done) {
      setRirFor(s.kind === "valid" ? s.id : null);
      startRest(await restFor(exercise.nameKey), { label: exercise.name, exerciseKey: exercise.nameKey, setId: s.id });
    } else {
      cancelRestFor(s.id);
      if (rirFor === s.id) setRirFor(null);
    }
  }

  async function removeExercise() {
    setMenu(false);
    const snap = await deleteExercise(exercise.id);
    if (snap) undoToast(`${exercise.name} removido`, () => restoreExercise(snap));
  }

  const sheetSet = sets.find((s) => s.id === setSheet);

  return (
    <section className="card overflow-hidden" aria-label={exercise.name}>
      <header className="flex items-start gap-1 pl-3 pr-1 pt-2">
        <button className="flex-1 min-w-0 text-left py-1.5" onClick={() => setMenu(true)}>
          <h3 className="font-semibold text-[17px] leading-snug">{exercise.name}</h3>
          <div className="label mt-0.5">
            {catalog ? MUSCLE_LABEL[catalog.group] : "não classificado"}
            {exercise.repMax ? ` · faixa ${exercise.repMin ?? "?"}–${exercise.repMax}` : ""}
          </div>
        </button>
        <button className="icon-btn" onClick={() => setMenu(true)} aria-label={`opções de ${exercise.name}`}>
          <MoreHorizontal size={20} />
        </button>
      </header>

      <div className="px-3 pb-2 flex flex-col gap-1.5 text-[14px]">
        {oldPins.map((p) => (
          <div key={p.id} className="flex items-start gap-2 rounded-lg border border-rir/50 bg-rir/10 px-2.5 py-1.5 text-rir">
            <Pin size={15} className="mt-0.5 shrink-0" />
            <span className="flex-1">{p.text}</span>
            <button className="label !text-rir underline shrink-0" onClick={() => dismissPinned(p.id)}>ok, feito</button>
          </div>
        ))}
        {myPins.map((p) => (
          <div key={p.id} className="flex items-center gap-2 text-muted-foreground">
            <Pin size={14} className="shrink-0" /> <span className="flex-1">próximo treino: {p.text}</span>
          </div>
        ))}
        {suggestion && (
          <div className="flex items-center gap-2 text-primary">
            <TrendingUp size={15} className="shrink-0" />
            <span>
              hoje: <b className="mono">{fmtKg(suggestion.weight)} kg × {suggestion.reps}</b>
              <span className="text-muted-foreground"> · {suggestion.reason}</span>
            </span>
          </div>
        )}
        {ctx?.prevDate && (
          <div className="text-muted-foreground">
            última vez {fmtDate(ctx.prevDate)}
            {ctx.best?.e1rm ? <> · recorde e1RM <span className="mono">{fmtKg(ctx.best.e1rm)}</span></> : null}
          </div>
        )}
        {ctx && !ctx.prevDate && <div className="text-muted-foreground">primeira vez registrado</div>}
        {exercise.note && <p className="italic text-muted-foreground">“{exercise.note}”</p>}
      </div>

      <div className="set-grid set-head" aria-hidden="true">
        <span>série</span>
        <span>anterior</span>
        <span>kg</span>
        <span>reps</span>
        <span>rir</span>
        <span>✓</span>
      </div>
      {sets.map((s) => {
        const prev = prevFor.get(s.id);
        const h = hint(s);
        const done = s.completedAt != null;
        const no = s.kind === "valid" ? String(++validNo) : s.kind === "warmup" ? "AQC" : s.kind === "prep" ? "PREP" : "PAP";
        const pr = prs.get(s.id);
        return (
          <div key={s.id}>
            <div className="set-grid set-row" data-done={done} data-kind={s.kind}>
              <button className="set-no relative" data-kind={s.kind} onClick={() => setSetSheet(s.id)} aria-label={`série ${no}: tipo ${SET_KIND_FULL[s.kind]}, opções`}>
                {no}
                {pr && <Trophy size={13} className="absolute -top-0.5 -right-0.5 text-rir" aria-label="recorde" />}
              </button>
              <button
                className="prev"
                disabled={!prev}
                onClick={() => prev && updateSet(s.id, { weight: prev.weight, reps: prev.reps })}
                aria-label={prev ? `anterior ${fmtKg(prev.weight)} quilos, ${prev.reps} reps: copiar` : "sem anterior"}
              >
                {prev ? `${fmtKg(prev.weight)}×${prev.reps ?? "–"}` : "—"}
              </button>
              <NumField
                decimal
                value={s.weight}
                onCommit={(weight) => updateSet(s.id, { weight })}
                placeholder={h.weight != null ? fmtKg(h.weight) : "kg"}
                aria-label={`carga da série ${no}`}
              />
              <NumField
                value={s.reps}
                onCommit={(reps) => updateSet(s.id, { reps })}
                placeholder={h.reps != null ? String(h.reps) : "reps"}
                aria-label={`repetições da série ${no}`}
              />
              <button
                className="rir-cell"
                data-has={s.rir != null}
                data-rir={s.rir ?? undefined}
                onClick={() => setRirFor(rirFor === s.id ? null : s.id)}
                aria-label={`RIR da série ${no}: ${s.rir == null ? "não informado" : s.rir === 0 ? "falha" : s.rir}`}
              >
                {rirLabel(s.rir)}
              </button>
              <button className="done-btn" data-done={done} onClick={() => complete(s)} aria-label={done ? `desmarcar série ${no}` : `concluir série ${no}`} aria-pressed={done}>
                <Check size={22} strokeWidth={3} />
              </button>
            </div>
            {rirFor === s.id && (
              <div className="rir-quick" role="group" aria-label="repetições em reserva">
                <span className="label pr-1">rir</span>
                {RIR_CHOICES.map((c) => (
                  <button
                    key={c.v}
                    className="chip !px-0"
                    data-active={s.rir === c.v}
                    onClick={() => {
                      void updateSet(s.id, { rir: s.rir === c.v ? null : c.v });
                      setRirFor(null);
                    }}
                    aria-label={c.v === 0 ? "falha" : `${c.label} em reserva`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            )}
            {s.note && <p className="px-3 pb-2 -mt-1 text-[13px] italic text-muted-foreground">↳ {s.note}</p>}
          </div>
        );
      })}
      <button className="w-full min-h-12 border-t flex items-center justify-center gap-2 mono text-[14px] text-muted-foreground active:bg-panel-2" onClick={() => addSet(exercise.id)}>
        <Plus size={18} /> série
      </button>

      {menu && (
        <ExerciseMenu
        onClose={() => setMenu(false)}
        exercise={exercise}
        session={session}
        index={index}
        count={count}
        onMove={onMove}
        onDelete={removeExercise}
        />
      )}
      <SetSheet set={sheetSet} onClose={() => setSetSheet(null)} />
    </section>
  );
}

function ExerciseMenu({ onClose, exercise, session, index, count, onMove, onDelete }: {
  onClose: () => void;
  exercise: Exercise;
  session: Session;
  index: number;
  count: number;
  onMove: (dir: -1 | 1) => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(exercise.name);
  const [pin, setPin] = useState("");
  return (
    <Sheet open onClose={onClose} title={exercise.name}>
      <div className="flex flex-col gap-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void renameExercise(exercise.id, name);
            onClose();
          }}
        >
          <label className="label block mb-1.5" htmlFor="ex-name">nome</label>
          <div className="flex gap-2">
            <input id="ex-name" className="field" value={name} onChange={(e) => setName(e.target.value)} />
            <button className="btn" disabled={!name.trim() || name === exercise.name}>salvar</button>
          </div>
        </form>
        <div>
          <span className="label block mb-1.5">faixa de repetições (para a sugestão de carga)</span>
          <div className="flex items-center gap-2">
            <NumField className="field text-center mono" value={exercise.repMin} onCommit={(repMin) => updateExercise(exercise.id, { repMin })} placeholder="mín" aria-label="repetições mínimas" />
            <span className="text-muted-foreground">–</span>
            <NumField className="field text-center mono" value={exercise.repMax} onCommit={(repMax) => updateExercise(exercise.id, { repMax })} placeholder="máx" aria-label="repetições máximas" />
          </div>
        </div>
        <div>
          <span className="label block mb-1.5">observação deste treino</span>
          <TextArea value={exercise.note} onSave={(note) => updateExercise(exercise.id, { note })} placeholder="ex.: pegada fechada" rows={2} aria-label="observação do exercício" />
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void addPinned("exercise", exercise.nameKey, pin, session.id);
            setPin("");
          }}
        >
          <label className="label block mb-1.5" htmlFor="ex-pin">lembrar no próximo treino</label>
          <div className="flex gap-2">
            <input id="ex-pin" className="field" value={pin} onChange={(e) => setPin(e.target.value)} placeholder="ex.: subir o banco 1 furo" />
            <button className="btn" disabled={!pin.trim()}><Pin size={16} /></button>
          </div>
        </form>
        <div className="grid grid-cols-3 gap-2">
          <button className="btn" disabled={index === 0} onClick={() => onMove(-1)}><ArrowUp size={16} /> subir</button>
          <button className="btn" disabled={index === count - 1} onClick={() => onMove(1)}><ArrowDown size={16} /> descer</button>
          <button className="btn btn-danger" onClick={onDelete}><Trash2 size={16} /> excluir</button>
        </div>
      </div>
    </Sheet>
  );
}

function SetSheet({ set, onClose }: { set: WorkSet | undefined; onClose: () => void }) {
  if (!set) return null;
  const est = e1rm(set.weight, set.reps);
  return (
    <Sheet open onClose={onClose} title="série">
      <div className="flex flex-col gap-4">
        <div>
          <span className="label block mb-1.5">tipo</span>
          <div className="grid grid-cols-2 gap-2">
            {SET_KINDS.map((k) => (
              <button key={k} className="chip !rounded-lg" data-active={set.kind === k} onClick={() => updateSet(set.id, { kind: k })}>
                {SET_KIND_FULL[k]}
              </button>
            ))}
          </div>
          <p className="text-[13px] text-muted-foreground mt-1.5">Só séries válidas concluídas contam no volume, nos recordes e no progresso.</p>
        </div>
        <div>
          <span className="label block mb-1.5">repetições em reserva (RIR)</span>
          <div className="grid grid-cols-6 gap-2">
            <button className="chip !px-0" data-active={set.rir == null} onClick={() => updateSet(set.id, { rir: null })}>–</button>
            {RIR_CHOICES.map((c) => (
              <button key={c.v} className="chip !px-0" data-active={set.rir === c.v} onClick={() => updateSet(set.id, { rir: c.v })}>{c.label}</button>
            ))}
          </div>
          <p className="text-[13px] text-muted-foreground mt-1.5">F = falha (0). 4+ = longe da falha.</p>
        </div>
        <div>
          <span className="label block mb-1.5">nota da série</span>
          <TextArea value={set.note} onSave={(note) => updateSet(set.id, { note })} placeholder="ex.: dor no ombro na última rep" rows={2} aria-label="nota da série" />
        </div>
        {est != null && <p className="mono text-[14px] text-muted-foreground">1RM estimado: {fmtKg(est)} kg</p>}
        <div className="grid grid-cols-3 gap-2">
          <button className="btn" onClick={() => moveSet(set.id, -1)}><ArrowUp size={16} /> subir</button>
          <button className="btn" onClick={() => moveSet(set.id, 1)}><ArrowDown size={16} /> descer</button>
          <button
            className="btn btn-danger"
            onClick={async () => {
              onClose();
              cancelRestFor(set.id);
              const removed = await deleteSet(set.id);
              if (removed) undoToast("série apagada", () => restoreSet(removed));
            }}
          >
            <Trash2 size={16} /> apagar
          </button>
        </div>
      </div>
    </Sheet>
  );
}
