import { useEffect, useState, useSyncExternalStore } from "react";
import { cancelRestAlarm, scheduleRestAlarm } from "@/lib/push";

export interface RestState { endsAt: number; duration: number; label: string; ringing: boolean }
export interface RestPick { setId: string; exerciseName: string }

const KEY = "log-treino:rest";
let state: RestState | null = null;
let pick: RestPick | null = null;
const subs = new Set<() => void>();
let loaded = false;
let audio: AudioContext | null = null;
let ringTimer: ReturnType<typeof setInterval> | null = null;
let checkTimer: ReturnType<typeof setInterval> | null = null;
let wakeLock: any = null;
let snapshot: { state: RestState | null; pick: RestPick | null } = { state, pick };

function emit() {
  snapshot = { state, pick };
  if (typeof window !== "undefined") {
    if (state && !state.ringing) localStorage.setItem(KEY, JSON.stringify(state));
    else localStorage.removeItem(KEY);
  }
  subs.forEach((f) => f());
}

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { state = JSON.parse(raw); snapshot = { state, pick }; ensureChecker(); }
  } catch { /* ignore */ }
}

export function unlockAudio() {
  if (typeof window === "undefined") return;
  try {
    if (!audio) audio = new (window.AudioContext || (window as any).webkitAudioContext)();
    if (audio.state === "suspended") void audio.resume();
  } catch { /* ignore */ }
}

function beep() {
  if (!audio) return;
  const now = audio.currentTime;
  for (let i = 0; i < 3; i++) {
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = "square";
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.0001, now + i * 0.25);
    g.gain.exponentialRampToValueAtTime(0.6, now + i * 0.25 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.25 + 0.18);
    o.connect(g).connect(audio.destination);
    o.start(now + i * 0.25);
    o.stop(now + i * 0.25 + 0.2);
  }
}

function startRinging() {
  if (!state) return;
  state = { ...state, ringing: true };
  emit();
  unlockAudio();
  const ring = () => { beep(); navigator.vibrate?.([400, 150, 400, 150, 400]); };
  ring();
  ringTimer = setInterval(ring, 1500);
  if (document.hidden && "Notification" in window && Notification.permission === "granted") {
    try {
      new Notification("Descanso acabou", { body: `Volte para: ${state.label}`, tag: "rest", requireInteraction: true } as NotificationOptions);
    } catch { /* ignore */ }
  }
}

function ensureChecker() {
  if (checkTimer) return;
  checkTimer = setInterval(() => {
    if (state && !state.ringing && Date.now() >= state.endsAt) startRinging();
  }, 250);
}

async function keepAwake(on: boolean) {
  try {
    if (on && !wakeLock && (navigator as any).wakeLock) wakeLock = await (navigator as any).wakeLock.request("screen");
    if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch { /* ignore */ }
}

export function startRest(seconds: number, label: string) {
  unlockAudio();
  stopRest();
  state = { endsAt: Date.now() + seconds * 1000, duration: seconds, label, ringing: false };
  emit();
  ensureChecker();
  void keepAwake(true);
  void scheduleRestAlarm(state.endsAt, label);
}

export function adjustRest(delta: number) {
  if (!state || state.ringing) return;
  state = { ...state, endsAt: Math.max(Date.now(), state.endsAt + delta * 1000), duration: Math.max(0, state.duration + delta) };
  emit();
  void scheduleRestAlarm(state.endsAt, state.label);
}

export function stopRest() {
  if (state && !state.ringing) void cancelRestAlarm();
  if (ringTimer) clearInterval(ringTimer);
  ringTimer = null;
  navigator.vibrate?.(0);
  state = null;
  emit();
  void keepAwake(false);
}

export function openRestPicker(p: RestPick) { unlockAudio(); pick = p; emit(); }
export function closeRestPicker() { pick = null; emit(); }

export function lastRestFor(name: string): number | null {
  if (typeof window === "undefined") return null;
  const v = Number(localStorage.getItem(`log-treino:rest-by:${name.toLowerCase()}`));
  return v > 0 ? v : null;
}
export function rememberRest(name: string, secs: number) {
  localStorage.setItem(`log-treino:rest-by:${name.toLowerCase()}`, String(secs));
}

const server = { state: null, pick: null };
export function useRest() {
  useEffect(load, []);
  return useSyncExternalStore(
    (f) => { subs.add(f); return () => subs.delete(f); },
    () => snapshot,
    () => server,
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
