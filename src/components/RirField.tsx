import { useEffect, useRef, useState } from "react";

const PRESETS = [0, 1, 2, 3, 4, 5];

/** Seleciona todo o conteúdo ao focar (funciona também no iOS). */
export function selectAllOnFocus(e: React.FocusEvent<HTMLInputElement>) {
  const el = e.currentTarget;
  requestAnimationFrame(() => { try { el.select(); } catch { /* noop */ } });
}

export function RirField({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);
  const [draft, setDraft] = useState(String(value));

  useEffect(() => { setDraft(String(value)); }, [value, open]);

  useEffect(() => {
    if (!open) return;
    function onDown(e: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) { if (e.key === "Escape") setOpen(false); }
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function commit(raw: string) {
    const n = parseInt(raw, 10);
    if (Number.isNaN(n) || n < 0) return; // vazio/inválido: mantém o valor anterior
    if (n !== value) onChange(n);
    setOpen(false);
  }

  return (
    <span ref={rootRef} className="relative inline-flex">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="rir-btn"
        aria-label={`repetições na reserva: ${value}. tocar para alterar`}
        aria-expanded={open}
      >
        {value}
      </button>
      {open && (
        <div className="rir-pop" role="dialog" aria-label="definir RIR">
          <div className="grid grid-cols-6 gap-1">
            {PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => { onChange(p); setOpen(false); }}
                className="rir-preset"
                data-active={p === value}
              >
                {p}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1 mt-1.5">
            <input
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              value={draft}
              autoFocus={typeof window !== "undefined" && window.matchMedia("(pointer: fine)").matches}
              onFocus={selectAllOnFocus}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") commit(draft); }}
              placeholder="outro"
              className="cell-input border border-input !py-1 text-center flex-1"
            />
            <button type="button" onClick={() => commit(draft)} className="rir-ok">ok</button>
          </div>
        </div>
      )}
    </span>
  );
}
