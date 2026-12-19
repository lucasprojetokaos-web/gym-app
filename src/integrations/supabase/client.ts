// Versão simplificada do cliente gerado pelo Lovable (sem o broker de sessão do editor).
import { createClient } from "@supabase/supabase-js";

export const supabase = createClient<any>(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  { auth: { persistSession: true, autoRefreshToken: true } },
);
