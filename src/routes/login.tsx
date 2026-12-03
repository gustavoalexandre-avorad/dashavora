import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/app/Logo";
import brandBackground from "@/assets/avora-background.png.asset.json";
import { useSingleFlight } from "@/hooks/use-single-flight";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Entrar — Dash Ávora" },
      { name: "description", content: "Acesse sua plataforma de inteligência comercial." },
      { property: "og:title", content: "Entrar — Dash Ávora" },
      { property: "og:description", content: "Acesse sua plataforma de inteligência comercial." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:image", content: brandBackground.url },
      { name: "twitter:image", content: brandBackground.url },
    ],
  }),
  component: LoginPage,
});

type Mode = "signin" | "forgot";

function LoginPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { busy, run } = useSingleFlight();
  const [sent, setSent] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      const token = sessionStorage.getItem("pendingInvitation");
      if (token) navigate({ to: "/convite", search: { token } });
      else navigate({ to: "/dashboard" });
    }
  }, [user, navigate]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    void run(async () => { try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
        if (error) throw error;
        setSent("Se o e-mail existir, você receberá um link para redefinir a senha.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível continuar");
    } });
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="flex flex-col justify-between gap-10 p-8 lg:p-12">
        <Logo />
        <div className="mx-auto w-full max-w-sm">
          <h1 className="text-2xl font-semibold tracking-tight">
            {mode === "signin" ? "Entrar na plataforma" : "Recuperar senha"}
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Seus indicadores comerciais, direto do Pipedrive.
          </p>
          {sent ? (
            <div className="mt-8 rounded-lg border bg-accent p-4 text-sm text-accent-foreground">{sent}</div>
          ) : (
            <form onSubmit={submit} className="mt-8 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">E-mail</Label>
                <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              {mode !== "forgot" && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="password">Senha</Label>
                    {mode === "signin" && (
                      <button type="button" onClick={() => setMode("forgot")} className="text-xs text-muted-foreground hover:text-foreground">
                        Esqueci a senha
                      </button>
                    )}
                  </div>
                  <Input id="password" type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
                </div>
              )}
              <Button type="submit" className="w-full" disabled={busy}>
                {mode === "signin" ? "Entrar" : "Enviar link"}
              </Button>
            </form>
          )}
          <p className="mt-6 text-center text-sm text-muted-foreground">
            {mode === "signin" ? "O acesso é liberado pelo administrador da sua empresa." : (
              <button className="font-medium text-foreground underline-offset-4 hover:underline" onClick={() => { setSent(null); setMode("signin"); }}>Voltar para entrar</button>
            )}
          </p>
        </div>
        <p className="text-xs text-muted-foreground">Dados tratados conforme a LGPD.</p>
      </div>
      <div className="relative hidden overflow-hidden border-l bg-sidebar lg:block">
        <img src={brandBackground.url} alt="" width={960} height={1080} decoding="async" fetchPriority="low" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-x-0 bottom-0 bg-sidebar/90 p-12 text-sidebar-foreground">
          <p className="text-3xl font-semibold">Dash Ávora</p>
          <p className="mt-2 text-sm text-sidebar-foreground/80">Inteligência comercial para clínicas.</p>
        </div>
      </div>
    </div>
  );
}
