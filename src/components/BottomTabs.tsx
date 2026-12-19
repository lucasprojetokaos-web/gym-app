import { Link, useLocation } from "@tanstack/react-router";

const TABS = [
  { to: "/workout", label: "treino" },
  { to: "/templates", label: "planos" },
  { to: "/history", label: "histórico" },
  { to: "/report", label: "relatório" },
  { to: "/volume", label: "volume" },
] as const;

export function BottomTabs() {
  const { pathname } = useLocation();
  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-40 flex bg-panel border-t border-border"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      {TABS.map((t) => {
        const active = pathname === t.to || (t.to === "/workout" && pathname === "/");
        return (
          <Link key={t.to} to={t.to} className="tab-btn" data-active={active}>
            <span className="tab-dot" />
            <span>{t.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
