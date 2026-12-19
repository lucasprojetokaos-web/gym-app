import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { getUserId } from "@/lib/db";
import { toast } from "sonner";

type Scope = "exercise" | "template";
interface Note { id: string; text: string; source_session_id: string | null; created_at: string }

/** Observações fixadas que aparecem no próximo treino até serem dispensadas. */
export function PinnedNotes({ scope, target, sessionId }: { scope: Scope; target: string; sessionId: string }) {
  const qc = useQueryClient();
  const key = ["pinned", scope, target.toLowerCase()];
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const [hidden, setHidden] = useState<string[]>([]);

  const { data: notes = [] } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pinned_notes").select("id, text, source_session_id, created_at")
        .eq("scope", scope).ilike("target", target).eq("active", true)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data as Note[];
    },
  });

  async function add() {
    const t = text.trim();
    if (!t) return setAdding(false);
    const { error } = await supabase.from("pinned_notes").insert({
      user_id: await getUserId(), scope, target, text: t, source_session_id: sessionId,
    });
    if (error) toast.error(error.message);
    setText(""); setAdding(false);
    qc.invalidateQueries({ queryKey: key });
  }
  async function dismiss(id: string) {
    await supabase.from("pinned_notes").update({ active: false }).eq("id", id);
    qc.invalidateQueries({ queryKey: key });
  }

  const fromBefore = notes.filter((n) => n.source_session_id !== sessionId && !hidden.includes(n.id));
  const mine = notes.filter((n) => n.source_session_id === sessionId);

  return (
    <div className="px-3 py-1 space-y-1">
      {fromBefore.map((n) => (
        <div key={n.id} className="border border-rir/60 bg-rir/10 rounded p-2">
          <p className="mono text-xs text-rir">📌 {n.text}</p>
          <div className="flex gap-2 mt-1.5">
            <button onClick={() => setHidden((h) => [...h, n.id])} className="mono text-[10px] uppercase tracking-widest px-2 py-1 border border-border rounded">
              manter aparecendo
            </button>
            <button onClick={() => dismiss(n.id)} className="mono text-[10px] uppercase tracking-widest px-2 py-1 border border-border rounded text-muted-foreground">
              dispensar
            </button>
          </div>
        </div>
      ))}
      {mine.map((n) => (
        <div key={n.id} className="flex items-center gap-2 mono text-[11px] text-muted-foreground">
          <span className="flex-1">📌 próximo: {n.text}</span>
          <button onClick={() => dismiss(n.id)} className="text-[10px] uppercase hover:text-failure">remover</button>
        </div>
      ))}
      {adding ? (
        <div className="flex gap-1">
          <input autoFocus value={text} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") add(); }}
            placeholder="ex.: subi o banco 1 furo" className="cell-input border border-input flex-1 text-xs" />
          <button onClick={add} className="rir-ok">ok</button>
        </div>
      ) : (
        <button onClick={() => setAdding(true)} className="mono text-[10px] uppercase tracking-widest text-muted-foreground hover:text-foreground">
          📌 lembrar no próximo
        </button>
      )}
    </div>
  );
}
