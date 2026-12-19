import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export const Route = createFileRoute("/auth")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Entrar — LOG // TREINO" },
      { name: "description", content: "Acesse seu diário de treino de academia: registre séries, cargas e acompanhe a progressão." },
      { property: "og:title", content: "Entrar — LOG // TREINO" },
      { property: "og:description", content: "Diário de treino de academia com registro rápido e relatório de progressão." },
    ],
    links: [{ rel: "canonical", href: "https://log-track-now.lovable.app/auth" }],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) navigate({ to: "/workout", replace: true });
    });
  }, [navigate]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
      }
      navigate({ to: "/workout", replace: true });
    } catch (err: any) {
      toast.error(err.message ?? "Erro");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="mono text-2xl font-bold tracking-tight">
            <span className="text-primary">LOG</span>
            <span className="text-muted-foreground"> // </span>
            <span>TREINO</span>
          </h1>
          <p className="mono text-[10px] uppercase tracking-widest text-muted-foreground mt-2">
            v1.0 · personal lift log
          </p>
        </div>

        <form onSubmit={submit} className="space-y-3 bg-panel border border-border rounded-md p-5">
          <label className="block">
            <div className="mono text-[10px] uppercase tracking-widest text-muted-foreground mb-1">email</div>
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-background border border-input rounded px-3 py-2 mono text-sm focus:border-primary outline-none"
            />
          </label>
          <label className="block">
            <div className="mono text-[10px] uppercase tracking-widest text-muted-foreground mb-1">password</div>
            <input
              type="password"
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-background border border-input rounded px-3 py-2 mono text-sm focus:border-primary outline-none"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="w-full bg-primary text-primary-foreground mono text-xs uppercase tracking-widest font-semibold py-3 rounded disabled:opacity-50"
          >
            {busy ? "…" : mode === "signin" ? "→ entrar" : "+ criar conta"}
          </button>
          <button
            type="button"
            onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
            className="w-full mono text-[10px] uppercase tracking-widest text-muted-foreground py-1"
          >
            {mode === "signin" ? "criar nova conta" : "já tenho conta"}
          </button>
        </form>
      </div>
    </div>
  );
}
