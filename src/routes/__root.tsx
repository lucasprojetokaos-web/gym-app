import { Link, Outlet, createRootRoute, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { Toaster } from "sonner";
import { ClipboardList, Dumbbell, History, Settings, TrendingUp } from "lucide-react";
import { RestBar } from "@/components/RestBar";

export const Route = createRootRoute({
  component: Root,
  notFoundComponent: () => (
    <div className="page">
      <p className="text-muted-foreground mb-4">Página não encontrada.</p>
      <Link to="/" className="btn">voltar ao treino</Link>
    </div>
  ),
});

/** Abas e os caminhos que pertencem a cada uma (o treino em andamento é da aba "treino"). */
const NAV = [
  { to: "/", label: "treino", icon: Dumbbell, paths: ["/treino/"] },
  { to: "/planos", label: "planos", icon: ClipboardList, paths: ["/planos"] },
  { to: "/historico", label: "histórico", icon: History, paths: ["/historico"] },
  { to: "/progresso", label: "progresso", icon: TrendingUp, paths: ["/progresso"] },
  { to: "/ajustes", label: "ajustes", icon: Settings, paths: ["/ajustes"] },
] as const;

/** Mesma chave de github-backup.ts; lida aqui para não carregar aquele módulo na abertura. */
const GITHUB_PENDING = "gym:github-pending";

function Root() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const isActive = (n: (typeof NAV)[number]) => path === n.to || n.paths.some((p) => path.startsWith(p));
  // Backup no GitHub que ficou pendente (sem internet) é enviado quando a conexão volta.
  useEffect(() => {
    const retry = () => {
      if (localStorage.getItem(GITHUB_PENDING)) void import("@/lib/github-backup").then((m) => m.autoPush());
    };
    retry();
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, []);

  return (
    <div className="md:flex md:min-h-dvh">
      <nav className="hidden md:flex md:flex-col md:w-56 md:shrink-0 md:border-r md:p-4 md:gap-1 md:sticky md:top-0 md:h-dvh" aria-label="principal">
        <div className="mono font-bold tracking-widest px-3 py-4 mb-2">
          A<span className="text-primary">O</span>W
          <div className="label normal-case tracking-normal font-normal mt-0.5">academy of weights</div>
        </div>
        {NAV.map((n) => (
          <Link key={n.to} to={n.to} className="rail-link" data-active={isActive(n)}>
            <n.icon size={18} /> {n.label}
          </Link>
        ))}
      </nav>
      <main className="flex-1 min-w-0">
        <Outlet />
        <RestBar />
      </main>
      <nav className="tabbar md:hidden" aria-label="principal">
        {NAV.map((n) => (
          <Link key={n.to} to={n.to} className="tab" data-active={isActive(n)}>
            <n.icon size={22} strokeWidth={1.8} />
            {n.label}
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
