import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Plus } from "lucide-react";
import { Sheet } from "./ui";
import { db, nameKey } from "@/lib/db";
import { MUSCLE_LABEL } from "@/lib/muscles";

/** Busca no catálogo (mais usados primeiro) ou cria um nome novo. */
export function ExercisePicker({ open, onClose, onPick, title = "adicionar exercício" }: {
  open: boolean;
  onClose: () => void;
  onPick: (name: string) => void;
  title?: string;
}) {
  const [q, setQ] = useState("");
  const data = useLiveQuery(async () => {
    if (!open) return null;
    const [catalog, exercises] = await Promise.all([db.catalog.toArray(), db.exercises.toArray()]);
    const uses = new Map<string, number>();
    for (const e of exercises) uses.set(e.nameKey, (uses.get(e.nameKey) ?? 0) + 1);
    return catalog.filter((c) => !c.archived).sort((a, b) => (uses.get(b.key) ?? 0) - (uses.get(a.key) ?? 0) || a.name.localeCompare(b.name));
  }, [open]);

  const key = nameKey(q);
  const list = useMemo(() => {
    const all = data ?? [];
    if (!key) return all;
    return all.filter((c) => c.key.includes(key) || MUSCLE_LABEL[c.group].includes(key));
  }, [data, key]);

  const pick = (name: string) => {
    onPick(name);
    setQ("");
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim()) pick(list.find((c) => c.key === key)?.name ?? q);
        }}
      >
        <input
          className="field mb-3"
          placeholder="buscar ou digitar um nome novo…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoFocus
          enterKeyHint="done"
          aria-label="nome do exercício"
        />
      </form>
      <ul className="flex flex-col">
        {key && !list.some((c) => c.key === key) && (
          <li>
            <button className="w-full flex items-center gap-2 min-h-12 px-2 rounded-lg text-left text-primary" onClick={() => pick(q)}>
              <Plus size={18} /> criar “{q.trim()}”
            </button>
          </li>
        )}
        {list.map((c) => (
          <li key={c.key}>
            <button className="w-full flex items-center justify-between gap-2 min-h-12 px-2 rounded-lg text-left active:bg-panel-2" onClick={() => pick(c.name)}>
              <span className="truncate text-[16px]">{c.name}</span>
              <span className="label shrink-0">{MUSCLE_LABEL[c.group]}</span>
            </button>
          </li>
        ))}
        {data && data.length === 0 && !key && <li className="text-muted-foreground text-[15px] p-2">Digite o nome do primeiro exercício.</li>}
      </ul>
    </Sheet>
  );
}
