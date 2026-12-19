import { useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { toast } from "sonner";

/** Folha que sobe de baixo no celular e vira diálogo central no PC. Fecha com Esc ou tocando fora. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3 -mt-1">
          <h2 className="h1">{title}</h2>
          <button className="icon-btn -mr-2" onClick={onClose} aria-label="fechar">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Confirm({
  open,
  title,
  message,
  action,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  message: ReactNode;
  action: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <p className="text-[15px] text-muted-foreground mb-4">{message}</p>
      <div className="grid grid-cols-2 gap-2">
        <button className="btn" onClick={onClose}>cancelar</button>
        <button className="btn btn-danger" onClick={() => { onConfirm(); onClose(); }}>{action}</button>
      </div>
    </Sheet>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="card p-6 text-center text-muted-foreground text-[15px]">{children}</div>;
}

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="flex items-center justify-between gap-2 mb-4 min-h-11">
      <h1 className="h1">{title}</h1>
      <div className="flex items-center gap-1">{children}</div>
    </header>
  );
}

/** Aceita vírgula ou ponto. Vazio → null. */
export function parseNum(s: string): number | null {
  const t = s.trim().replace(",", ".");
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

const show = (n: number | null) => (n == null ? "" : String(n).replace(".", ","));

/**
 * Campo numérico que guarda o texto enquanto se digita ("62," não vira 62 na hora)
 * e grava cada valor válido. Sincroniza com o banco quando não está em foco.
 */
export function NumField({
  value,
  onCommit,
  decimal = false,
  className = "num-in",
  ...rest
}: {
  value: number | null;
  onCommit: (v: number | null) => void;
  decimal?: boolean;
  className?: string;
  placeholder?: string;
  "aria-label": string;
}) {
  const [text, setText] = useState(show(value));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(show(value));
  }, [value]);
  return (
    <input
      {...rest}
      className={className}
      inputMode={decimal ? "decimal" : "numeric"}
      enterKeyHint="done"
      value={text}
      onFocus={(e) => {
        focused.current = true;
        e.currentTarget.select();
      }}
      onChange={(e) => {
        const v = decimal ? e.target.value.replace(/[^\d.,]/g, "") : e.target.value.replace(/\D/g, "");
        setText(v);
        const n = parseNum(v);
        if ((n != null || v === "") && !/[.,]$/.test(v) && n !== value) onCommit(n);
      }}
      onBlur={() => {
        focused.current = false;
        const n = parseNum(text);
        if (n !== value) onCommit(n);
        setText(show(n));
      }}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
    />
  );
}

/** Aviso com botão "desfazer" (substitui o confirm() do navegador para itens pequenos). */
export function undoToast(message: string, undo: () => unknown) {
  toast(message, { action: { label: "desfazer", onClick: () => void undo() }, duration: 6000 });
}

/** Texto que grava ao sair do campo (notas e nomes). */
export function TextArea({
  value,
  onSave,
  ...rest
}: {
  value: string;
  onSave: (v: string) => void;
  placeholder?: string;
  rows?: number;
  "aria-label"?: string;
  autoFocus?: boolean;
}) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <textarea
      {...rest}
      className="field"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => text !== value && onSave(text.trim())}
    />
  );
}
