import { useState } from "react";
import { Pin } from "lucide-react";
import { addPinned, dismissPinned } from "@/lib/actions";
import type { PinnedNote } from "@/lib/types";

/** Lembretes fixados: os de treinos anteriores em destaque; os criados neste treino, discretos. */
export function PinnedBanners({ pins, sessionId }: { pins: PinnedNote[]; sessionId: string }) {
  return (
    <>
      {pins.map((p) =>
        p.sourceSessionId === sessionId ? (
          <div key={p.id} className="flex items-center gap-2 text-[14px] text-muted-foreground">
            <Pin size={14} className="shrink-0" /> <span className="flex-1">próximo treino: {p.text}</span>
          </div>
        ) : (
          <div key={p.id} className="flex items-start gap-2 rounded-lg border border-rir/50 bg-rir/10 px-2.5 py-1.5 text-[14px] text-rir">
            <Pin size={15} className="mt-0.5 shrink-0" />
            <span className="flex-1">{p.text}</span>
            <button className="label text-rir underline shrink-0" onClick={() => dismissPinned(p.id)}>ok, feito</button>
          </div>
        ),
      )}
    </>
  );
}

/** Formulário "lembrar no próximo treino". */
export function PinForm({ scope, target, sessionId, label, placeholder, onSaved }: {
  scope: PinnedNote["scope"];
  target: string;
  sessionId: string;
  label: string;
  placeholder: string;
  onSaved?: () => void;
}) {
  const [text, setText] = useState("");
  const id = `pin-${scope}`;
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        await addPinned(scope, target, text, sessionId);
        setText("");
        onSaved?.();
      }}
    >
      <label className="label block mb-1.5" htmlFor={id}>{label}</label>
      <div className="flex gap-2">
        <input id={id} className="field" value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} />
        <button className="btn" disabled={!text.trim()} aria-label="salvar lembrete"><Pin size={16} /></button>
      </div>
    </form>
  );
}
