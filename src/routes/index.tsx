import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { ChevronRight, Play, Plus, Share, X } from "lucide-react";
import { db } from "@/lib/db";
import { createSession, hasUnsavedData } from "@/lib/actions";
import { useLastBackup } from "@/lib/device";
import { useSettings } from "@/lib/hooks";
import { daysBetween, fmtDate, todayYmd } from "@/lib/dates";
import { byPosition, fmtDoneSets, sessionOrder } from "@/lib/training";
import { PageHeader } from "@/components/ui";

export const Route = createFileRoute("/")({ component: Hub });

function Hub() {
  const navigate = useNavigate();
  const data = useLiveQuery(async () => {
    const [sessions, templates, templateExercises] = await Promise.all([
      db.sessions.toArray(),
      db.templates.orderBy("position").toArray(),
      db.templateExercises.toArray(),
    ]);
    const open = sessions.filter((s) => s.endedAt == null && daysBetween(s.date, todayYmd()) <= 1).sort(sessionOrder).reverse();
    const counts = new Map<string, number>();
    for (const s of await db.sets.where("sessionId").anyOf(open.map((s) => s.id)).toArray()) {
      if (s.completedAt != null) counts.set(s.sessionId, (counts.get(s.sessionId) ?? 0) + 1);
    }
    const names = new Map<string, string[]>();
    for (const te of templateExercises.sort(byPosition)) {
      const list = names.get(te.templateId);
      if (list) list.push(te.name);
      else names.set(te.templateId, [te.name]);
    }
    const lastUse = new Map<string, string>();
    for (const s of sessions) if (s.templateId && (lastUse.get(s.templateId) ?? "") < s.date) lastUse.set(s.templateId, s.date);
    return { open, counts, templates, names, lastUse, total: sessions.length };
  }, []);

  async function start(templateId: string | null) {
    const id = await createSession(templateId);
    navigate({ to: "/treino/$id", params: { id } });
  }

  const templateName = (id: string | null) => data?.templates.find((t) => t.id === id)?.name;

  return (
    <div className="page max-w-2xl">
      <PageHeader title="treino" />
      <InstallHint />
      <BackupReminder />

      {data?.open.map((s) => (
        <Link key={s.id} to="/treino/$id" params={{ id: s.id }} className="card flex items-center gap-3 p-4 mb-3 border-primary/60">
          <Play size={22} className="text-primary shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="font-semibold text-[17px]">continuar {templateName(s.templateId) ?? "treino livre"}</div>
            <div className="label mt-0.5">
              {fmtDate(s.date)} · {fmtDoneSets(data.counts.get(s.id) ?? 0)}
            </div>
          </div>
          <ChevronRight className="text-muted-foreground" />
        </Link>
      ))}

      <h2 className="label mt-6 mb-2">começar</h2>
      <div className="grid gap-2 md:grid-cols-2">
        {data?.templates.map((t) => (
          <button key={t.id} className="card p-4 text-left active:bg-panel-2 flex items-start gap-3" onClick={() => start(t.id)}>
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-[17px] truncate">{t.name}</div>
              <div className="text-[14px] text-muted-foreground line-clamp-2 mt-0.5">
                {data.names.get(t.id)?.join(" · ") || "sem exercícios"}
              </div>
              {data.lastUse.get(t.id) && <div className="label mt-1.5">último: {fmtDate(data.lastUse.get(t.id)!)}</div>}
            </div>
            <Play size={20} className="text-primary mt-1 shrink-0" />
          </button>
        ))}
        <button className="card p-4 text-left active:bg-panel-2 flex items-center gap-3 border-dashed" onClick={() => start(null)}>
          <Plus size={20} className="text-primary" />
          <div>
            <div className="font-semibold text-[17px]">treino livre</div>
            <div className="text-[14px] text-muted-foreground">adicione os exercícios na hora</div>
          </div>
        </button>
      </div>
      {data && data.templates.length === 0 && (
        <p className="text-[14px] text-muted-foreground mt-3">
          Dica: crie seus planos em <Link to="/planos" className="text-primary underline">planos</Link> ou salve um treino como plano ao finalizar.
        </p>
      )}
    </div>
  );
}

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** No Safari (fora da Tela de Início) os dados podem ser apagados: orienta a instalar. */
function InstallHint() {
  const [hidden, setHidden] = useState(() => localStorage.getItem("gym:install-hint") === "off");
  if (hidden || isStandalone() || !isIos()) return null;
  return (
    <div className="card p-4 mb-3 border-rir/60 relative">
      <button className="icon-btn absolute right-1 top-1" aria-label="dispensar" onClick={() => { localStorage.setItem("gym:install-hint", "off"); setHidden(true); }}>
        <X size={18} />
      </button>
      <div className="font-semibold text-rir mb-1">Instale na Tela de Início</div>
      <p className="text-[15px] text-muted-foreground pr-8">
        Toque em <Share size={15} className="inline -mt-1" /> <b>Compartilhar</b> → <b>Adicionar à Tela de Início</b>. Assim o app abre offline, em tela cheia, e o iOS não apaga seus dados.
      </p>
    </div>
  );
}

function BackupReminder() {
  const settings = useSettings();
  const lastBackup = useLastBackup();
  const pending = useLiveQuery(() => hasUnsavedData(lastBackup), [lastBackup], false);
  const days = lastBackup ? Math.floor((Date.now() - lastBackup) / 86_400_000) : null;
  if (!pending || (days != null && days < settings.backupReminderDays)) return null;
  return (
    <Link to="/ajustes" className="card p-4 mb-3 flex items-center gap-3 border-rir/60">
      <div className="flex-1">
        <div className="font-semibold text-rir">Faça um backup</div>
        <div className="text-[14px] text-muted-foreground">
          {days == null ? "Você ainda não salvou nenhum backup." : `Último backup há ${days} dias.`} Leva um toque.
        </div>
      </div>
      <ChevronRight className="text-muted-foreground" />
    </Link>
  );
}
