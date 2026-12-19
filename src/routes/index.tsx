import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "LOG // TREINO — diário de treino de academia" },
      { name: "description", content: "App pessoal para registrar treinos de academia entre séries: cargas, repetições, tipo de série e relatório de progressão." },
      { property: "og:title", content: "LOG // TREINO — diário de treino de academia" },
      { property: "og:description", content: "Registre cargas e repetições entre séries e acompanhe sua progressão." },
    ],
    links: [{ rel: "canonical", href: "https://log-track-now.lovable.app/" }],
  }),
  component: Index,
});

function Index() {
  const navigate = useNavigate();
  useEffect(() => {
    let cancelled = false;
    supabase.auth.getUser().then(({ data }) => {
      if (cancelled) return;
      navigate({ to: data.user ? "/workout" : "/auth", replace: true });
    });
    return () => { cancelled = true; };
  }, [navigate]);
  return (
    <div className="min-h-screen flex items-center justify-center">
      <span className="mono text-xs text-muted-foreground tracking-widest uppercase">loading…</span>
    </div>
  );
}
