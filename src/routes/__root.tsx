import { Link, Outlet, createRootRoute, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { Toaster } from "sonner";
import { ClipboardList, Dumbbell, History, Settings, TrendingUp } from "lucide-react";
import { RestBar } from "@/components/RestBar";
import { autoPush, hasPendingPush } from "@/lib/github-backup";

export const Route = createRootRoute({
  component: Root,
  notFoundComponent: () => (
    <div className="page">
      <p className="text-muted-foreground mb-4">Página não encontrada.</p>
      <Link to="/" className="btn">voltar ao treino</Link>
    </div>
  ),
});

const NAV = [
  { to: "/", label: "treino", icon: Dumbbell },
  { to: "/planos", label: "planos", icon: ClipboardList },
  { to: "/historico", label: "histórico", icon: History },
  { to: "/progresso", label: "progresso", icon: TrendingUp },
  { to: "/ajustes", label: "ajustes", icon: Settings },
] as const;

function Root() {
  // A tela do treino em andamento pertence à aba "treino".
  const inSession = useRouterState({ select: (s) => s.location.pathname.startsWith("/treino") });
  const cls = (base: string, to: string) => (to === "/" && inSession ? `${base} !text-primary` : base);
  // Backup no GitHub que ficou pendente (sem internet) é enviado quando a conexão volta.
  useEffect(() => {
    const retry = () => hasPendingPush() && void autoPush();
    retry();
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, []);

  return (
    <div className="md:flex md:min-h-dvh">
      <nav className="hidden md:flex md:flex-col md:w-56 md:shrink-0 md:border-r md:p-4 md:gap-1 md:sticky md:top-0 md:h-dvh" aria-label="principal">
        <div className="mono font-bold tracking-widest px-3 py-4 mb-2">
          LOG <span className="text-primary">//</span> TREINO
        </div>
        {NAV.map(({ to, label, icon: Icon }) => (
          <Link key={to} to={to} className={cls("rail-link", to)} activeOptions={{ exact: to === "/" }}>
            <Icon size={18} /> {label}
          </Link>
        ))}
      </nav>
      <main className="flex-1 min-w-0">
        <Outlet />
      </main>
      <RestBar />
      <nav className="tabbar" aria-label="principal">
        {NAV.map(({ to, label, icon: Icon }) => (
          <Link key={to} to={to} className={cls("tab", to)} activeOptions={{ exact: to === "/" }}>
            <Icon size={22} strokeWidth={1.8} />
            {label}
          </Link>
        ))}
      </nav>
      <Toaster
        theme="dark"
        position="top-center"
        offset={{ top: "calc(env(safe-area-inset-top) + 8px)" }}
        toastOptions={{ style: { fontFamily: "var(--font-mono-stack)", fontSize: 14 } }}
      />
    </div>
  );
}
