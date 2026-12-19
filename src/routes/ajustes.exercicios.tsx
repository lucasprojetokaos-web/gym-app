import { Link, createFileRoute } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, ChevronRight, X } from "lucide-react";
import { db, nameKey } from "@/lib/db";
import { renameEverywhere } from "@/lib/actions";
import { MUSCLE_GROUPS, MUSCLE_LABEL, type MuscleGroup, type Secondary } from "@/lib/muscles";
import { Empty, Sheet } from "@/components/ui";
import type { CatalogEntry } from "@/lib/types";

export const Route = createFileRoute("/ajustes/exercicios")({ component: Catalog });

const FACTORS = [0.25, 0.5, 1];

function Catalog() {
  const data = useLiveQuery(async () => {
    const [catalog, exercises] = await Promise.all([db.catalog.toArray(), db.exercises.toArray()]);
    const uses = new Map<string, number>();
    for (const e of exercises) uses.set(e.nameKey, (uses.get(e.nameKey) ?? 0) + 1);
    return { catalog, uses };
  }, []);
  const [q, setQ] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

  const list = useMemo(() => {
    if (!data) return [];
    const k = nameKey(q);
    return data.catalog
      .filter((c) => (showArchived ? c.archived : !c.archived) && (!k || c.key.includes(k)))
      .sort((a, b) => Number(b.group === "other") - Number(a.group === "other") || a.name.localeCompare(b.name));
  }, [data, q, showArchived]);
  const entry = data?.catalog.find((c) => c.key === editing);

  return (
    <div className="page max-w-2xl">
      <header className="flex items-center gap-1 mb-4 -ml-2">
        <Link to="/ajustes" className="icon-btn" aria-label="voltar"><ArrowLeft size={22} /></Link>
        <h1 className="h1">exercícios</h1>
      </header>
      <input className="field mb-2" value={q} onChange={(e) => setQ(e.target.value)} placeholder="buscar…" aria-label="buscar exercício" />
      <div className="seg mb-3">
        <button data-active={!showArchived} onClick={() => setShowArchived(false)}>ativos</button>
        <button data-active={showArchived} onClick={() => setShowArchived(true)}>arquivados</button>
      </div>
      {data && list.length === 0 && <Empty>{showArchived ? "Nenhum exercício arquivado." : "Os exercícios aparecem aqui quando você os usa num treino ou plano."}</Empty>}
      <div className="card divide-y">
        {list.map((c) => (
          <button key={c.key} className="w-full text-left px-4 py-3 flex items-center gap-3 active:bg-panel-2" onClick={() => setEditing(c.key)}>
            <div className="flex-1 min-w-0">
              <div className="text-[16px] truncate">{c.name}</div>
              <div className={`label mt-0.5 ${c.group === "other" ? "!text-rir" : ""}`}>
                {MUSCLE_LABEL[c.group]}
                {c.secondaries.map((s) => ` · ${MUSCLE_LABEL[s.group]} ×${String(s.factor).replace(".", ",")}`).join("")}
              </div>
            </div>
            <span className="label">{data?.uses.get(c.key) ?? 0}×</span>
            <ChevronRight size={18} className="text-muted-foreground" />
          </button>
        ))}
      </div>
      {entry && <EditEntry entry={entry} uses={data?.uses.get(entry.key) ?? 0} onClose={() => setEditing(null)} />}
    </div>
  );
}

function EditEntry({ entry, uses, onClose }: { entry: CatalogEntry; uses: number; onClose: () => void }) {
  const [name, setName] = useState(entry.name);
  const update = (patch: Partial<CatalogEntry>) => db.catalog.update(entry.key, patch);
  const setSecondaries = (secondaries: Secondary[]) => update({ secondaries });
  const free = MUSCLE_GROUPS.filter((g) => g !== "other" && g !== entry.group && !entry.secondaries.some((s) => s.group === g)) as Secondary["group"][];

  return (
    <Sheet open onClose={onClose} title="exercício">
      <div className="flex flex-col gap-4">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const merging = nameKey(name) !== entry.key && (await db.catalog.get(nameKey(name)));
            await renameEverywhere(entry.key, name);
            toast.success(merging ? `juntado com “${name.trim()}”` : `renomeado em ${uses} treinos e nos planos`);
            onClose();
          }}
        >
          <label className="label block mb-1.5" htmlFor="c-name">nome (renomeia em todo o histórico)</label>
          <div className="flex gap-2">
            <input id="c-name" className="field" value={name} onChange={(e) => setName(e.target.value)} />
            <button className="btn" disabled={!name.trim() || name.trim() === entry.name}>salvar</button>
          </div>
          <p className="text-[13px] text-muted-foreground mt-1">Usar o nome de outro exercício junta os dois (útil para nomes duplicados).</p>
        </form>

        <div>
          <label className="label block mb-1.5" htmlFor="c-group">grupo principal (conta 1 série)</label>
          <select
            id="c-group"
            className="field"
            value={entry.group}
            onChange={(e) => {
              const group = e.target.value as MuscleGroup;
              void update({ group, secondaries: entry.secondaries.filter((s) => s.group !== group) });
            }}
          >
            {MUSCLE_GROUPS.map((g) => <option key={g} value={g}>{MUSCLE_LABEL[g]}</option>)}
          </select>
        </div>

        <div>
          <span className="label block mb-1.5">auxiliares (contam fração da série)</span>
          <div className="flex flex-col gap-2">
            {entry.secondaries.map((s) => (
              <div key={s.group} className="flex items-center gap-2">
                <span className="flex-1 text-[15px]">{MUSCLE_LABEL[s.group]}</span>
                {FACTORS.map((f) => (
                  <button
                    key={f}
                    className="chip !min-w-12 !px-2"
                    data-active={s.factor === f}
                    onClick={() => setSecondaries(entry.secondaries.map((x) => (x.group === s.group ? { ...x, factor: f } : x)))}
                  >
                    {String(f).replace(".", ",")}
                  </button>
                ))}
                <button className="icon-btn" onClick={() => setSecondaries(entry.secondaries.filter((x) => x.group !== s.group))} aria-label={`remover ${MUSCLE_LABEL[s.group]}`}>
                  <X size={18} />
                </button>
              </div>
            ))}
            {free.length > 0 && (
              <select
                className="field"
                value=""
                onChange={(e) => e.target.value && setSecondaries([...entry.secondaries, { group: e.target.value as Secondary["group"], factor: 0.5 }])}
                aria-label="adicionar auxiliar"
              >
                <option value="">+ adicionar auxiliar…</option>
                {free.map((g) => <option key={g} value={g}>{MUSCLE_LABEL[g]}</option>)}
              </select>
            )}
          </div>
          <p className="text-[13px] text-muted-foreground mt-1.5">0,5 é o padrão mais apoiado pela pesquisa para séries indiretas.</p>
        </div>

        <button className="btn" onClick={() => { void update({ archived: !entry.archived }); onClose(); }}>
          {entry.archived ? "desarquivar" : "arquivar (some da busca, mantém o histórico)"}
        </button>
      </div>
    </Sheet>
  );
}
