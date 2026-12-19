import { supabase } from "@/integrations/supabase/client";

export const VAPID_PUBLIC_KEY = "BCZRmPceG9jYWyJViLZy5rGhu6vsCwFuthVxuoV4zFyTKnk5gbhgclEpynQPQ-hhWeaJ4JmFXLA9lHODyjsJS2E";

function b64ToBytes(s: string) {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export function pushSupported() {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export function pushEnabled() {
  return pushSupported() && Notification.permission === "granted" && localStorage.getItem("log-treino:push") === "1";
}

/** Precisa ser chamado a partir de um toque do usuário (exigência do iPhone). */
export async function enablePush(): Promise<string | null> {
  if (!pushSupported()) return "Este navegador não suporta avisos. No iPhone, abra pelo ícone da tela de início.";
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return "Permissão de notificações negada.";
  const reg = await navigator.serviceWorker.register("/push-sw.js", { scope: "/push/" });
  await navigator.serviceWorker.ready.catch(() => null);
  const active = reg.active ?? reg.installing ?? reg.waiting;
  if (!reg.active && active) {
    await new Promise<void>((r) => active.addEventListener("statechange", () => active.state === "activated" && r()));
  }
  const sub = (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID_PUBLIC_KEY) }));
  const j = sub.toJSON();
  const { error } = await supabase.from("push_subscriptions").upsert(
    { endpoint: j.endpoint!, p256dh: j.keys!["p256dh"]!, auth: j.keys!["auth"]! },
    { onConflict: "endpoint" },
  );
  if (error) return error.message;
  localStorage.setItem("log-treino:push", "1");
  return null;
}

export async function scheduleRestAlarm(endsAt: number, label: string) {
  if (!pushEnabled()) return;
  await cancelRestAlarm();
  await supabase.from("rest_alarms").insert({ fire_at: new Date(endsAt).toISOString(), label });
}

export async function cancelRestAlarm() {
  if (!pushEnabled()) return;
  await supabase.from("rest_alarms").delete().is("sent_at", null);
}
