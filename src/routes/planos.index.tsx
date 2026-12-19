import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { db } from "@/lib/db";
import { createTemplate } from "@/lib/actions";
import { Empty, PageHeader } from "@/components/ui";

export const Route = createFileRoute("/planos/")({ component: Plans });

function Plans() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const data = useLiveQuery(async () => {
    const [templates, exercises, sets] = await Promise.all([
      db.templates.orderBy("position").toArray(),
      db.templateExercises.toArray(),
      db.templateSets.toArray(),
    ]);
    const setsPer = new Map<string, number>();
    for (const s of sets) setsPer.set(s.templateExerciseId, (setsPer.get(s.templateExerciseId) ?? 0) + 1);
    return templates.map((t) => {
      const ex = exercises.filter((e) => e.templateId === t.id).sort((a, b) => a.position - b.position);
      return { ...t, exercises: ex.map((e) => e.name), sets: ex.reduce((n, e) => n + (setsPer.get(e.id) ?? 0), 0) };
    });
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const id = await createTemplate(name);
    setName("");
    navigate({ to: "/planos/$id", params: { id } });
  }

  return (
    <div className="page max-w-2xl">
      <PageHeader title="planos" />
      <form onSubmit={create} className="flex gap-2 mb-4">
        <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="nome do novo plano (ex.: Push A)" aria-label="nome do novo plano" />
        <button className="btn btn-primary"><Plus size={18} /> criar</button>
      </form>
      {data?.length === 0 && <Empty>Nenhum plano ainda. Crie um acima ou salve um treino como plano ao finalizar.</Empty>}
      <div className="grid gap-2 md:grid-cols-2">
        {data?.map((t) => (
          <Link key={t.id} to="/planos/$id" params={{ id: t.id }} className="card p-4 flex items-center gap-3 active:bg-panel-2">
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-[17px] truncate">{t.name}</div>
              <div className="label mt-0.5">{t.exercises.length} exercícios · {t.sets} séries</div>
              <div className="text-[14px] text-muted-foreground line-clamp-2 mt-1">{t.exercises.join(" · ")}</div>
            </div>
            <ChevronRight className="text-muted-foreground shrink-0" />
          </Link>
        ))}
      </div>
    </div>
  );
}
