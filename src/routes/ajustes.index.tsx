import { Link, createFileRoute } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ChevronRight, CloudUpload, Download, Github, HardDrive, Upload } from "lucide-react";
import { db, requestPersistence } from "@/lib/db";
import { setSetting } from "@/lib/actions";
import { exportBackup, importBackup, normalize, shareOrDownload, type ImportSummary } from "@/lib/backup";
import { getGithubConfig, pushToGithub, restoreFromGithub, saveGithubConfig } from "@/lib/github-backup";
import { useSettings } from "@/lib/hooks";
import { REST_PRESETS } from "@/lib/rest-timer";
import { NumField, PageHeader, Sheet } from "@/components/ui";

export const Route = createFileRoute("/ajustes/")({ component: SettingsPage });

const ago = (t: number) => {
  if (!t) return "nunca";
  const d = Math.floor((Date.now() - t) / 86_400_000);
  const when = new Date(t).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  return d === 0 ? `hoje (${when})` : d === 1 ? `ontem (${when})` : `há ${d} dias (${when})`;
};

const summaryText = (r: ImportSummary) =>
  `${r.sessions} treinos, ${r.sets} séries e ${r.templates} planos ${r.source === "lovable" ? "importados do app antigo" : "restaurados"}`;

function Section({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="card p-4">
      <h2 className="flex items-center gap-2 font-semibold text-[16px] mb-3">{icon} {title}</h2>
      {children}
    </section>
  );
}

function SettingsPage() {
  const settings = useSettings();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pendingImport, setPendingImport] = useState<{ raw: unknown; sessions: number; source: string } | null>(null);

  async function saveFile() {
    const r = await shareOrDownload(await exportBackup());
    if (r === "cancelled") return;
    await setSetting("lastBackupAt", Date.now());
    toast.success(r === "shared" ? "backup pronto: escolha “Salvar em Arquivos”" : "backup baixado");
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const raw = JSON.parse(await file.text());
      const { data, source } = normalize(raw);
      setPendingImport({ raw, sessions: data.sessions.length, source: source === "lovable" ? "app antigo (Lovable)" : "backup" });
    } catch (err) {
      toast.error(err instanceof SyntaxError ? "o arquivo não é um JSON válido" : (err as Error).message);
    }
  }

  async function runImport(mode: "replace" | "merge") {
    if (!pendingImport) return;
    try {
      const r = await importBackup(pendingImport.raw, mode);
      toast.success(summaryText(r));
    } catch (err) {
      toast.error((err as Error).message);
    }
    setPendingImport(null);
  }

  return (
    <div className="page max-w-2xl">
      <PageHeader title="ajustes" />
      <div className="flex flex-col gap-3">
        <Section title="Backup em arquivo" icon={<HardDrive size={18} className="text-primary" />}>
          <p className="text-[14px] text-muted-foreground mb-3">
            Seus dados ficam só neste aparelho. Salve o arquivo no iCloud Drive (menu Compartilhar → <b>Salvar em Arquivos</b>) para não perder nada se trocar de celular.
          </p>
          <p className="label mb-3">último backup: {ago(settings.lastBackupAt)}</p>
          <div className="grid grid-cols-2 gap-2">
            <button className="btn btn-primary" onClick={saveFile}><Download size={17} /> salvar backup</button>
            <button className="btn" onClick={() => fileRef.current?.click()}><Upload size={17} /> restaurar</button>
          </div>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={onFile} />
          <p className="text-[13px] text-muted-foreground mt-2">“Restaurar” também aceita o export do app antigo (Lovable).</p>
        </Section>

        <GithubSection />

        <Section title="Preferências" icon={<span className="text-primary mono">⚙</span>}>
          <span className="label block mb-1.5">descanso padrão</span>
          <div className="flex flex-wrap gap-1.5 mb-1">
            {REST_PRESETS.map((p) => (
              <button key={p} className="chip" data-active={settings.restDefault === p} onClick={() => setSetting("restDefault", p)}>
                {p < 60 ? `${p}s` : `${Math.floor(p / 60)}:${String(p % 60).padStart(2, "0")}`}
              </button>
            ))}
          </div>
          <p className="text-[13px] text-muted-foreground mb-4">Cada exercício lembra o último tempo escolhido na barra de descanso.</p>
          <span className="label block mb-1.5">incremento sugerido de carga (kg)</span>
          <div className="grid grid-cols-2 gap-2 mb-1">
            <label className="text-[14px] text-muted-foreground">compostos
              <NumField decimal className="field mono mt-1" value={settings.stepBig} onCommit={(v) => v && setSetting("stepBig", v)} aria-label="incremento para compostos" />
            </label>
            <label className="text-[14px] text-muted-foreground">isolados
              <NumField decimal className="field mono mt-1" value={settings.stepSmall} onCommit={(v) => v && setSetting("stepSmall", v)} aria-label="incremento para isolados" />
            </label>
          </div>
          <p className="text-[13px] text-muted-foreground mb-4">Usado na sugestão de dupla progressão (faixa de reps definida no plano ou no exercício).</p>
          <span className="label block mb-1.5">lembrete de backup a cada</span>
          <div className="flex gap-1.5">
            {[3, 7, 14, 30].map((d) => (
              <button key={d} className="chip" data-active={settings.backupReminderDays === d} onClick={() => setSetting("backupReminderDays", d)}>{d} dias</button>
            ))}
          </div>
        </Section>

        <Link to="/ajustes/exercicios" className="card p-4 flex items-center gap-3 active:bg-panel-2">
          <div className="flex-1">
            <div className="font-semibold text-[16px]">Exercícios e grupos musculares</div>
            <div className="text-[14px] text-muted-foreground">classificar, auxiliares, renomear e juntar nomes</div>
          </div>
          <ChevronRight className="text-muted-foreground" />
        </Link>

        <StorageInfo />
      </div>

      <Sheet open={pendingImport != null} onClose={() => setPendingImport(null)} title="restaurar">
        <p className="text-[15px] mb-4">
          Arquivo do <b>{pendingImport?.source}</b> com <b>{pendingImport?.sessions}</b> treinos. Como importar?
        </p>
        <div className="flex flex-col gap-2">
          <button className="btn btn-primary" onClick={() => runImport("merge")}>juntar com os dados atuais</button>
          <button className="btn btn-danger" onClick={() => runImport("replace")}>substituir tudo (apaga os dados atuais)</button>
        </div>
      </Sheet>
    </div>
  );
}

function GithubSection() {
  const [cfg, setCfg] = useState(() => getGithubConfig() ?? { token: "", repo: "", path: "gym-logbook-backup.json" });
  const [configured, setConfigured] = useState(() => !!getGithubConfig());
  const [busy, setBusy] = useState(false);
  const [restore, setRestore] = useState(false);
  const settings = useSettings();

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await pushToGithub(cfg);
      saveGithubConfig(cfg);
      setConfigured(true);
      toast.success("conectado: backup enviado ao GitHub");
    } catch (err) {
      toast.error(`GitHub: ${(err as Error).message}`);
    }
    setBusy(false);
  }

  async function doRestore(mode: "replace" | "merge") {
    setRestore(false);
    setBusy(true);
    try {
      toast.success(summaryText(await restoreFromGithub(mode)));
    } catch (err) {
      toast.error(`GitHub: ${(err as Error).message}`);
    }
    setBusy(false);
  }

  return (
    <Section title="Backup automático no GitHub" icon={<Github size={18} className="text-primary" />}>
      {configured ? (
        <>
          <p className="text-[14px] text-muted-foreground mb-1">
            Ligado em <b className="text-foreground">{cfg.repo}</b>. Um backup é enviado ao finalizar cada treino (ou quando a internet voltar).
          </p>
          <p className="label mb-3">último backup: {ago(settings.lastBackupAt)}</p>
          <div className="grid grid-cols-2 gap-2">
            <button className="btn" disabled={busy} onClick={async () => { setBusy(true); try { await pushToGithub(); toast.success("backup enviado"); } catch (e) { toast.error(`GitHub: ${(e as Error).message}`); } setBusy(false); }}>
              <CloudUpload size={17} /> enviar agora
            </button>
            <button className="btn" disabled={busy} onClick={() => setRestore(true)}><Download size={17} /> restaurar</button>
          </div>
          <button className="btn btn-ghost w-full mt-2" onClick={() => { saveGithubConfig(null); setConfigured(false); }}>desligar neste aparelho</button>
        </>
      ) : (
        <form onSubmit={save} className="flex flex-col gap-2">
          <p className="text-[14px] text-muted-foreground mb-1">
            Grátis e automático. Crie um repositório <b>privado</b> (ex.: <span className="mono">treino-backup</span>) e um token em{" "}
            <a className="text-primary underline" href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer">github.com/settings/personal-access-tokens</a>{" "}
            com acesso só a esse repositório e permissão <b>Contents: Read and write</b>.
          </p>
          <input className="field" placeholder="dono/repositorio" value={cfg.repo} onChange={(e) => setCfg({ ...cfg, repo: e.target.value })} autoCapitalize="none" autoCorrect="off" aria-label="repositório" required pattern="[\w.-]+/[\w.-]+" />
          <input className="field" type="password" placeholder="token (github_pat_…)" value={cfg.token} onChange={(e) => setCfg({ ...cfg, token: e.target.value })} autoComplete="off" aria-label="token" required />
          <input className="field" placeholder="arquivo" value={cfg.path} onChange={(e) => setCfg({ ...cfg, path: e.target.value })} autoCapitalize="none" aria-label="caminho do arquivo" />
          <button className="btn btn-primary" disabled={busy}>{busy ? "conectando…" : "conectar e enviar backup"}</button>
          <p className="text-[13px] text-muted-foreground">O token fica só neste aparelho e não entra nos arquivos de backup.</p>
        </form>
      )}
      <Sheet open={restore} onClose={() => setRestore(false)} title="restaurar do GitHub">
        <div className="flex flex-col gap-2">
          <button className="btn btn-primary" onClick={() => doRestore("merge")}>juntar com os dados atuais</button>
          <button className="btn btn-danger" onClick={() => doRestore("replace")}>substituir tudo</button>
        </div>
      </Sheet>
    </Section>
  );
}

function StorageInfo() {
  const counts = useLiveQuery(async () => ({ sessions: await db.sessions.count(), sets: await db.sets.count() }), []);
  const [info, setInfo] = useState<{ persisted: boolean; usage?: number } | null>(null);
  useEffect(() => {
    void (async () => {
      const persisted = await requestPersistence();
      const est = await navigator.storage?.estimate?.().catch(() => undefined);
      setInfo({ persisted, usage: est?.usage });
    })();
  }, []);
  return (
    <section className="card p-4 text-[14px] text-muted-foreground">
      <div className="label mb-2">armazenamento neste aparelho</div>
      <p>{counts ? `${counts.sessions} treinos · ${counts.sets} séries` : "…"}{info?.usage != null ? ` · ${(info.usage / 1024 / 1024).toFixed(1)} MB` : ""}</p>
      <p className="mt-1">
        Armazenamento persistente:{" "}
        {info == null ? "…" : info.persisted ? <span className="text-primary">ativo</span> : <span className="text-rir">não concedido (abra pelo ícone da Tela de Início)</span>}
      </p>
    </section>
  );
}
