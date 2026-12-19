import { useEffect, useState, useSyncExternalStore } from "react";
import { rememberRest } from "./actions";
import { db } from "./db";

/**
 * Timer de descanso. Guarda o horário de término (sobrevive a recarregar e a ir
 * para segundo plano), mantém a tela acesa e, ao terminar, toca e mostra o aviso.
 * Ao parar, grava o descanso real na série que o iniciou.
 */
export interface RestState {
  startedAt: number;
  endsAt: number;
  duration: number;
  label: string;
  exerciseKey: string;
  setId: string;
  ringing: boolean;
}

export const REST_PRESETS = [45, 60, 90, 120, 150, 180, 240, 300];

const KEY = "gym:rest";
let state: RestState | null = null;
const subs = new Set<() => void>();
let audio: AudioContext | null = null;
let ringTimer: ReturnType<typeof setInterval> | null = null;
let endTimer: ReturnType<typeof setTimeout> | null = null;
let wakeLock: WakeLockSentinel | null = null;

function emit() {
  if (state) localStorage.setItem(KEY, JSON.stringify(state));
  else localStorage.removeItem(KEY);
  subs.forEach((f) => f());
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      state = { ...JSON.parse(raw), ringing: false };
      scheduleEnd();
    }
  } catch {
    localStorage.removeItem(KEY);
  }
}
if (typeof window !== "undefined") load();

/** O iOS só libera áudio depois de um toque: chamar dentro de handlers de clique. */
export function unlockAudio() {
  try {
    audio ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (audio.state === "suspended") void audio.resume();
  } catch {
    /* sem áudio */
  }
}

function beep() {
  if (!audio) return;
  const t = audio.currentTime;
  for (let i = 0; i < 3; i++) {
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = "square";
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.0001, t + i * 0.25);
    g.gain.exponentialRampToValueAtTime(0.5, t + i * 0.25 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.25 + 0.18);
    o.connect(g).connect(audio.destination);
    o.start(t + i * 0.25);
    o.stop(t + i * 0.25 + 0.2);
  }
}

function startRinging() {
  if (!state) return;
  state = { ...state, ringing: true };
  emit();
  unlockAudio();
  beep();
  ringTimer = setInterval(beep, 1500);
  // Para sozinho depois de 30 s tocando.
  setTimeout(() => { if (ringTimer) { clearInterval(ringTimer); ringTimer = null; } }, 30_000);
}

/** Um único timeout até o fim; refeito quando a duração muda e conferido ao voltar ao app. */
function scheduleEnd() {
  if (endTimer) clearTimeout(endTimer);
  endTimer = null;
  if (!state || state.ringing) return;
  endTimer = setTimeout(() => {
    if (state && !state.ringing && Date.now() >= state.endsAt - 50) startRinging();
    else scheduleEnd();
  }, Math.max(0, state.endsAt - Date.now()));
}

function clearRest() {
  if (ringTimer) clearInterval(ringTimer);
  ringTimer = null;
  if (endTimer) clearTimeout(endTimer);
  endTimer = null;
  state = null;
  emit();
  void keepAwake(false);
}

async function keepAwake(on: boolean) {
  try {
    if (on && !wakeLock && "wakeLock" in navigator) wakeLock = await navigator.wakeLock.request("screen");
    if (!on && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch {
    /* não suportado ou negado */
  }
}

if (typeof document !== "undefined") {
  // O iOS solta o wake lock quando o app sai de cena; pede de novo ao voltar.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && state && !state.ringing) {
      wakeLock = null;
      void keepAwake(true);
      scheduleEnd();
    }
  });
}

export function startRest(seconds: number, info: { label: string; exerciseKey: string; setId: string }) {
  unlockAudio();
  void stopRest();
  const t = Date.now();
  state = { startedAt: t, endsAt: t + seconds * 1000, duration: seconds, ringing: false, ...info };
  emit();
  scheduleEnd();
  void keepAwake(true);
}

/** Troca a duração (mantendo o início) e lembra a escolha para este exercício. */
export function setRestDuration(seconds: number) {
  if (!state) return;
  const s = Math.max(15, seconds);
  if (ringTimer) { clearInterval(ringTimer); ringTimer = null; }
  state = { ...state, duration: s, endsAt: state.startedAt + s * 1000, ringing: false };
  emit();
  scheduleEnd();
  void rememberRest(state.exerciseKey, s);
}

export const adjustRest = (delta: number) => state && setRestDuration(state.duration + delta);

/** Encerra o descanso e grava quanto durou de fato (ou o planejado, se tocou). */
export async function stopRest() {
  const s = state;
  clearRest();
  if (s) {
    const elapsed = Math.round((Date.now() - s.startedAt) / 1000);
    await db.sets.update(s.setId, { restSeconds: s.ringing ? s.duration : Math.min(elapsed, s.duration) });
  }
}

/** Cancela sem gravar (série desmarcada). */
export function cancelRestFor(setId: string) {
  if (state?.setId === setId) clearRest();
}

export function useRest(): RestState | null {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => state,
  );
}

export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
