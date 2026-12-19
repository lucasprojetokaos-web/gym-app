import { exportBackup, importBackup, type ImportSummary } from "./backup";
import { setSetting } from "./actions";

/**
 * Backup automático em um repositório privado do GitHub (API de conteúdo).
 * A configuração fica só neste aparelho (localStorage) e nunca entra no arquivo de backup.
 */
export interface GithubConfig {
  token: string;
  /** "dono/repositorio" */
  repo: string;
  path: string;
}

const KEY = "gym:github";
const PENDING = "gym:github-pending";
const API = "https://api.github.com";

export function getGithubConfig(): GithubConfig | null {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return c?.token && c?.repo ? c : null;
  } catch {
    return null;
  }
}

export function saveGithubConfig(c: GithubConfig | null) {
  if (c) localStorage.setItem(KEY, JSON.stringify({ ...c, repo: c.repo.trim(), path: c.path.trim() || "gym-logbook-backup.json" }));
  else localStorage.removeItem(KEY);
}

const headers = (c: GithubConfig, raw = false) => ({
  Authorization: `Bearer ${c.token.trim()}`,
  Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
});
const url = (c: GithubConfig) => `${API}/repos/${c.repo}/contents/${c.path.split("/").map(encodeURIComponent).join("/")}`;

async function fail(res: Response): Promise<never> {
  const msg =
    res.status === 401 ? "token inválido ou expirado" :
    res.status === 403 ? "o token não tem permissão de escrita neste repositório" :
    res.status === 404 ? "repositório não encontrado (confira dono/nome e a permissão do token)" :
    `erro ${res.status} do GitHub`;
  throw new Error(msg);
}

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export async function pushToGithub(c = getGithubConfig()): Promise<void> {
  if (!c) throw new Error("backup no GitHub não configurado");
  const head = await fetch(url(c), { headers: headers(c), cache: "no-store" });
  if (!head.ok && head.status !== 404) await fail(head);
  const sha = head.ok ? (await head.json()).sha : undefined;
  const backup = await exportBackup();
  const res = await fetch(url(c), {
    method: "PUT",
    headers: { ...headers(c), "Content-Type": "application/json" },
    body: JSON.stringify({
      message: `backup ${backup.exportedAt.slice(0, 16).replace("T", " ")}`,
      content: toBase64(JSON.stringify(backup)),
      ...(sha ? { sha } : {}),
    }),
  });
  if (!res.ok) await fail(res);
  localStorage.removeItem(PENDING);
  await setSetting("lastBackupAt", Date.now());
}

export async function restoreFromGithub(mode: "replace" | "merge", c = getGithubConfig()): Promise<ImportSummary> {
  if (!c) throw new Error("backup no GitHub não configurado");
  const res = await fetch(url(c), { headers: headers(c, true), cache: "no-store" });
  if (!res.ok) await fail(res);
  return importBackup(await res.json(), mode);
}

/**
 * Envia o backup se configurado; sem internet ou com erro, marca como pendente
 * para tentar de novo quando o app abrir ou a conexão voltar.
 */
export async function autoPush(): Promise<"ok" | "pending" | "off"> {
  if (!getGithubConfig()) return "off";
  if (!navigator.onLine) {
    localStorage.setItem(PENDING, "1");
    return "pending";
  }
  try {
    await pushToGithub();
    return "ok";
  } catch {
    localStorage.setItem(PENDING, "1");
    return "pending";
  }
}

export const hasPendingPush = () => localStorage.getItem(PENDING) === "1";
