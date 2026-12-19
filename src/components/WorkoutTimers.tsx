import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  adjustRest, closeRestPicker, lastRestFor, rememberRest, startRest, stopRest, useNow, useRest,
} from "@/lib/rest-timer";
import { enablePush, pushEnabled } from "@/lib/push";
import { fmtDuration, intervalSecs } from "@/lib/timing";
import type { Exercise, WorkoutSession } from "@/lib/db";

const PRESETS = [45, 60, 90, 120, 180];

export function TimerBar({
  session, exercises, onStart, onFinish,
}: { session: WorkoutSession; exercises: Exercise[]; onStart: () => void; onFinish: () => void }) {
  const now = useNow(1000);
  const { state } = useRest();
  const active = exercises.find((e) => e.started_at && !e.ended_at);
  const running = !!session.started_at && !session.ended_at;
  const restLeft = state ? Math.max(0, Math.ceil((state.endsAt - now) / 1000)) : 0;

  return (
    <div className="sticky z-30 -mx-4 px-4 py-2 mb-3 bg-background/95 backdrop-blur border-b border-border" style={{ top: "env(safe-area-inset-top)" }}>
      <div className="flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <div className="mono text-[9px] uppercase tracking-widest text-muted-foreground">total</div>
          <div className="mono text-lg font-bold tabular-nums">
            {fmtDuration(intervalSecs(session.started_at, session.ended_at, now))}
          </div>
        </div>
        <div className="flex-1 min-w-0">
          <div className="mono text-[9px] uppercase tracking-widest text-muted-foreground truncate">
            {active ? active.name : "exercício"}
          </div>
          <div className={`mono text-lg font-bold tabular-nums ${active ? "text-primary" : "text-muted-foreground"}`}>
            {active ? fmtDuration(intervalSecs(active.started_at, null, now)) : "--:--"}
          </div>
        </div>
        {state && !state.ringing ? (
          <div className="flex-1 min-w-0">
            <div className="mono text-[9px] uppercase tracking-widest text-rir">descanso</div>
            <div className="flex items-center gap-1">
              <span className="mono text-lg font-bold tabular-nums text-rir">{fmtDuration(restLeft)}</span>
            </div>
          </div>
        ) : null}
        {!session.started_at ? (
          <button onClick={onStart} className="mono text-[11px] font-bold uppercase tracking-widest px-3 py-2 rounded bg-primary text-primary-foreground">
            iniciar treino
          </button>
        ) : running ? (
          <button onClick={onFinish} className="mono text-[10px] uppercase tracking-widest px-2 py-2 rounded border border-failure text-failure">
            finalizar
          </button>
        ) : (
          <span className="mono text-[10px] uppercase tracking-widest text-muted-foreground">finalizado</span>
        )}
      </div>
      {state && !state.ringing && (
        <div className="flex gap-1 mt-2">
          <button onClick={() => adjustRest(-15)} className="flex-1 mono text-xs py-1.5 border border-border rounded">−15s</button>
          <button onClick={() => adjustRest(15)} className="flex-1 mono text-xs py-1.5 border border-border rounded">+15s</button>
          <button onClick={stopRest} className="flex-1 mono text-xs py-1.5 border border-border rounded text-muted-foreground">pular</button>
        </div>
      )}
    </div>
  );
}

/** Escolha do descanso (aparece ao concluir uma série) + alarme em tela cheia. */
export function RestOverlays() {
  const { state, pick } = useRest();
  const qc = useQueryClient();
  const [custom, setCustom] = useState("");

  async function choose(secs: number) {
    if (!pick) return;
    rememberRest(pick.exerciseName, secs);
    startRest(secs, pick.exerciseName);
    const { data, error } = await supabase
      .from("exercise_sets").update({ rest_seconds: secs }).eq("id", pick.setId).select("exercise_id").single();
    if (error) toast.error(error.message);
    if (data) qc.invalidateQueries({ queryKey: ["sets", data.exercise_id] });
    closeRestPicker();
    setCustom("");
  }

  const [pushOn, setPushOn] = useState(() => typeof window !== "undefined" && pushEnabled());
  async function turnOnPush() {
    const err = await enablePush();
    if (err) toast.error(err); else { setPushOn(true); toast.success("Avisos ativados: o alarme chega mesmo em outro app"); }
  }

  const last = pick ? lastRestFor(pick.exerciseName) : null;

  return (
    <>
      {pick && (
        <div className="fixed inset-0 z-[60] flex items-end bg-background/80" onClick={closeRestPicker}>
          <div className="w-full max-w-2xl mx-auto bg-panel border-t border-border rounded-t-lg p-4 max-h-[85dvh] overflow-y-auto" style={{ paddingBottom: "calc(1.5rem + env(safe-area-inset-bottom))" }} onClick={(e) => e.stopPropagation()}>
            <div className="mono text-[10px] uppercase tracking-widest text-muted-foreground mb-3">
              descanso · <span className="text-foreground">{pick.exerciseName}</span>
            </div>
            {!pushOn && (
              <button onClick={turnOnPush} className="w-full mb-2 mono text-[10px] uppercase tracking-widest py-3 leading-snug border border-rir text-rir rounded">
                ativar aviso com celular bloqueado / em outro app
              </button>
            )}
            <div className="grid grid-cols-3 gap-2 mb-2">
              {PRESETS.map((s) => (
                <button key={s} onClick={() => choose(s)} data-active={last === s} className="rir-preset">
                  {fmtDuration(s)}
                </button>
              ))}
              {last && !PRESETS.includes(last) ? (
                <button onClick={() => choose(last)} data-active className="rir-preset">{fmtDuration(last)}</button>
              ) : null}
            </div>
            <div className="flex gap-2">
              <input
                type="number" inputMode="numeric" placeholder="segundos"
                value={custom} onChange={(e) => setCustom(e.target.value)}
                className="cell-input border border-input flex-1 min-w-0"
              />
              <button onClick={() => Number(custom) > 0 && choose(Number(custom))} className="rir-ok">ok</button>
              <button onClick={closeRestPicker} className="mono text-[10px] uppercase tracking-widest px-2 shrink-0 text-muted-foreground">sem descanso</button>
            </div>
          </div>
        </div>
      )}
      {state?.ringing && (
        <button
          onClick={stopRest}
          className="fixed inset-0 z-[70] flex flex-col items-center justify-center gap-4 bg-failure text-destructive-foreground animate-pulse"
        >
          <span className="mono text-xs uppercase tracking-widest">descanso acabou</span>
          <span className="mono text-3xl font-bold uppercase text-center px-6">{state.label}</span>
          <span className="mono text-sm font-bold uppercase tracking-widest border-2 border-current rounded px-8 py-4 mt-6">parar</span>
        </button>
      )}
    </>
  );
}
