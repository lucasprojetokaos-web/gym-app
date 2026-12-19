import { REST_PRESETS, adjustRest, setRestDuration, stopRest, useNow, useRest, type RestState } from "@/lib/rest-timer";
import { fmtDuration, fmtRest } from "@/lib/dates";

/** Barra do descanso (acima das abas) e aviso em tela cheia quando o tempo acaba. */
export function RestBar() {
  const rest = useRest();
  if (!rest) return null;

  if (rest.ringing) {
    return (
      <button
        className="fixed inset-0 z-[70] flex flex-col items-center justify-center gap-4 bg-primary text-primary-foreground"
        onClick={() => void stopRest()}
        aria-live="assertive"
      >
        <span className="mono text-sm uppercase tracking-[0.2em]">descanso acabou</span>
        <span className="mono text-6xl font-bold">{fmtDuration(rest.duration)}</span>
        <span className="text-lg font-semibold px-6 text-center">{rest.label}</span>
        <span className="mono text-sm uppercase tracking-widest mt-6 border-2 border-current rounded-lg px-6 py-3">toque para voltar</span>
      </button>
    );
  }

  return (
    <>
      {/* Espaço no fim da página para a barra não cobrir o último conteúdo. */}
      <div className="h-32 md:hidden" aria-hidden="true" />
      <div className="fixed z-50 left-2 right-2 md:left-auto md:right-6 md:w-96 bottom-[calc(var(--tabbar-h)+env(safe-area-inset-bottom)+8px)] md:bottom-6 card shadow-2xl overflow-hidden">
        <Countdown rest={rest} />
        <div className="px-3 pb-3 flex gap-1.5 overflow-x-auto" aria-label="duração do descanso">
          {REST_PRESETS.map((p) => (
            <button key={p} className="chip chip-sm shrink-0" data-active={p === rest.duration} onClick={() => setRestDuration(p)}>
              {fmtRest(p)}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

/** Só esta parte atualiza enquanto o descanso corre. */
function Countdown({ rest }: { rest: RestState }) {
  const now = useNow(500);
  const left = Math.max(0, Math.ceil((rest.endsAt - now) / 1000));
  const pct = Math.min(100, ((rest.duration - left) / rest.duration) * 100);
  return (
    <div role="timer" aria-label={`descanso: ${fmtDuration(left)} restantes`}>
      <div className="h-1 bg-panel-2">
        <div className="h-full bg-primary transition-[width] duration-500 ease-linear" style={{ width: `${pct}%` }} />
      </div>
      <div className="p-3 pb-2 flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <div className="label truncate">descanso · {rest.label}</div>
          <div className="mono text-3xl font-bold leading-tight">{fmtDuration(left)}</div>
        </div>
        <button className="btn btn-sm" onClick={() => adjustRest(-15)} aria-label="menos 15 segundos">−15</button>
        <button className="btn btn-sm" onClick={() => adjustRest(15)} aria-label="mais 15 segundos">+15</button>
        <button className="btn btn-sm btn-primary" onClick={() => void stopRest()}>pular</button>
      </div>
    </div>
  );
}
