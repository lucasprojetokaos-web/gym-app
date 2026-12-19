import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { ArrowLeft, GripVertical, Play, Plus, Trash2, X } from "lucide-react";
import { db } from "@/lib/db";
import {
  addTemplateExercise,
  addTemplateSet,
  createSession,
  deleteTemplate,
  deleteTemplateExercise,
  deleteTemplateSet,
  reorder,
  restoreTemplate,
  updateTemplate,
  updateTemplateExercise,
  updateTemplateSet,
} from "@/lib/actions";
import { SET_KINDS, SET_KIND_LABEL, SET_KIND_FULL, type TemplateExercise, type TemplateSet } from "@/lib/types";
import { ExercisePicker } from "@/components/ExercisePicker";
import { DragHandle, SortableList, SortableRow } from "@/components/SortableList";
import { Confirm, NumField, undoToast } from "@/components/ui";

export const Route = createFileRoute("/planos/$id")({ component: PlanEditor });

function PlanEditor() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const data = useLiveQuery(async () => {
    const template = await db.templates.get(id);
    if (!template) return { template: null } as const;
    const exercises = await db.templateExercises.where("templateId").equals(id).sortBy("position");
    const sets = await db.templateSets.where("templateExerciseId").anyOf(exercises.map((e) => e.id)).toArray();
    return { template, exercises, sets };
  }, [id]);
  const [picker, setPicker] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [order, setOrder] = useState<TemplateExercise[]>([]);
  useEffect(() => {
    if (data?.template) setOrder(data.exercises);
  }, [data]);

  if (!data) return <div className="page" />;
  if (!data.template) {
    return (
      <div className="page">
        <p className="text-muted-foreground mb-4">Plano não encontrado.</p>
        <Link to="/planos" className="btn">voltar</Link>
      </div>
    );
  }
  const { template, sets } = data;

  return (
    <div className="page max-w-3xl">
      <header className="flex items-center gap-1 mb-4 -ml-2">
        <Link to="/planos" className="icon-btn" aria-label="voltar"><ArrowLeft size={22} /></Link>
        <NameInput value={template.name} onSave={(name) => updateTemplate(id, { name })} />
      </header>

      <SortableList items={order} onReorder={(next) => { setOrder(next); void reorder("templateExercises", next.map((e) => e.id)); }} className="flex flex-col gap-3">
        {order.map((ex) => (
          <SortableRow key={ex.id} id={ex.id} className="card overflow-hidden">
            <PlanExercise exercise={ex} sets={sets.filter((s) => s.templateExerciseId === ex.id).sort((a, b) => a.position - b.position)} />
          </SortableRow>
        ))}
      </SortableList>

      <div className="grid gap-2 mt-4">
        <button className="btn" onClick={() => setPicker(true)}><Plus size={18} /> exercício</button>
        <button
          className="btn btn-primary"
          disabled={order.length === 0}
          onClick={async () => {
            const sid = await createSession(id);
            navigate({ to: "/treino/$id", params: { id: sid } });
          }}
        >
          <Play size={18} /> iniciar treino com este plano
        </button>
        <button className="btn btn-danger" onClick={() => setConfirm(true)}><Trash2 size={16} /> excluir plano</button>
      </div>

      <ExercisePicker open={picker} onClose={() => setPicker(false)} onPick={(name) => void addTemplateExercise(id, name)} />
      <Confirm
        open={confirm}
        onClose={() => setConfirm(false)}
        title="excluir plano"
        message="Os treinos já feitos com este plano continuam no histórico."
        action="excluir"
        onConfirm={async () => {
          const snap = await deleteTemplate(id);
          navigate({ to: "/planos" });
          if (snap) undoToast("plano excluído", () => restoreTemplate(snap));
        }}
      />
    </div>
  );
}

function NameInput({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <input
      className="field !border-transparent focus:!border-primary !bg-transparent font-semibold !text-[18px]"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => text.trim() && text !== value && onSave(text.trim())}
      aria-label="nome do plano"
    />
  );
}

function PlanExercise({ exercise, sets }: { exercise: TemplateExercise; sets: TemplateSet[] }) {
  let validNo = 0;
  return (
    <>
      <div className="flex items-center gap-1 pr-1">
        <DragHandle label={`arrastar ${exercise.name}`}><GripVertical size={18} /></DragHandle>
        <div className="flex-1 min-w-0 py-2">
          <div className="font-semibold text-[17px] truncate">{exercise.name}</div>
          <div className="flex items-center gap-1.5 mt-1">
            <span className="label">faixa</span>
            <NumField className="num-in !w-14 !h-9 !text-[16px]" value={exercise.repMin} onCommit={(repMin) => updateTemplateExercise(exercise.id, { repMin })} placeholder="mín" aria-label="repetições mínimas" />
            <span className="text-muted-foreground">–</span>
            <NumField className="num-in !w-14 !h-9 !text-[16px]" value={exercise.repMax} onCommit={(repMax) => updateTemplateExercise(exercise.id, { repMax })} placeholder="máx" aria-label="repetições máximas" />
            <span className="label">reps</span>
          </div>
        </div>
        <button className="icon-btn" onClick={() => deleteTemplateExercise(exercise.id)} aria-label={`remover ${exercise.name}`}><Trash2 size={18} /></button>
      </div>
      <div className="grid grid-cols-[64px_1fr_1fr_44px] gap-2 px-3 pb-1 label text-center">
        <span>tipo</span><span>kg alvo</span><span>reps alvo</span><span />
      </div>
      {sets.map((s) => {
        const label = s.kind === "valid" ? String(++validNo) : SET_KIND_LABEL[s.kind];
        return (
          <div key={s.id} className="grid grid-cols-[64px_1fr_1fr_44px] gap-2 px-3 py-1 border-t items-center">
            <button
              className="set-no"
              data-kind={s.kind}
              onClick={() => updateTemplateSet(s.id, { kind: SET_KINDS[(SET_KINDS.indexOf(s.kind) + 1) % SET_KINDS.length] })}
              aria-label={`tipo ${SET_KIND_FULL[s.kind]}: tocar para trocar`}
            >
              {label}
            </button>
            <NumField decimal value={s.weight} onCommit={(weight) => updateTemplateSet(s.id, { weight })} placeholder="kg" aria-label="carga alvo" />
            <NumField value={s.reps} onCommit={(reps) => updateTemplateSet(s.id, { reps })} placeholder="reps" aria-label="repetições alvo" />
            <button className="icon-btn" onClick={() => deleteTemplateSet(s.id)} aria-label="remover série"><X size={18} /></button>
          </div>
        );
      })}
      <button className="w-full min-h-11 border-t flex items-center justify-center gap-2 mono text-[14px] text-muted-foreground active:bg-panel-2" onClick={() => addTemplateSet(exercise.id)}>
        <Plus size={16} /> série
      </button>
    </>
  );
}
