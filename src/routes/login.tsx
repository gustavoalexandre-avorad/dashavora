import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/app/Logo";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Entrar — Clinilytics" },
      { name: "description", content: "Acesse sua plataforma de inteligência comercial." },
      { property: "og:title", content: "Entrar — Clinilytics" },
      { property: "og:description", content: "Acesse sua plataforma de inteligência comercial." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LoginPage,
});

type Mode = "signin" | "signup" | "forgot";

function LoginPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [clinic, setClinic] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      const token = sessionStorage.getItem("pendingInvitation");
      if (token) navigate({ to: "/convite", search: { token } });
      else navigate({ to: "/dashboard" });
    }
  }, [user, navigate]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin, data: { clinic_name: clinic || undefined } },
        });
        if (error) throw error;
        setSent("Enviamos um link de confirmação para o seu e-mail.");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
        if (error) throw error;
        setSent("Se o e-mail existir, você receberá um link para redefinir a senha.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível continuar");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="flex flex-col justify-between p-8 lg:p-12">
        <Logo />
        <div className="mx-auto w-full max-w-sm">
          <h1 className="text-2xl font-semibold tracking-tight">
            {mode === "signin" ? "Entrar na plataforma" : mode === "signup" ? "Criar conta da clínica" : "Recuperar senha"}
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {mode === "signup" ? "Comece conectando o Pipedrive da sua clínica." : "Seus indicadores comerciais, direto do Pipedrive."}
          </p>
          {sent ? (
            <div className="mt-8 rounded-lg border bg-accent p-4 text-sm text-accent-foreground">{sent}</div>
          ) : (
            <form onSubmit={submit} className="mt-8 space-y-4">
              {mode === "signup" && (
                <div className="space-y-1.5">
                  <Label htmlFor="clinic">Nome da clínica</Label>
                  <Input id="clinic" value={clinic} onChange={(e) => setClinic(e.target.value)} placeholder="Clínica Sorriso" />
                </div>
              )}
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
                {mode === "signin" ? "Entrar" : mode === "signup" ? "Criar conta" : "Enviar link"}
              </Button>
            </form>
          )}
          <p className="mt-6 text-center text-sm text-muted-foreground">
            {mode === "signin" ? "Ainda não tem conta? " : "Já tem conta? "}
            <button
              className="font-medium text-foreground underline-offset-4 hover:underline"
              onClick={() => { setSent(null); setMode(mode === "signin" ? "signup" : "signin"); }}
            >
              {mode === "signin" ? "Criar conta" : "Entrar"}
            </button>
          </p>
        </div>
        <p className="text-xs text-muted-foreground">Dados tratados conforme a LGPD.</p>
      </div>
      <div className="hidden border-l bg-surface lg:flex lg:items-center lg:justify-center lg:p-12">
        <div className="w-full max-w-md space-y-3">
          {[["Leads no período", "1.284"], ["Agendamentos", "412"], ["Valor vendido", "R$ 1,9 mi"]].map(([l, v], i) => (
            <div key={l} className="rounded-lg border bg-card p-5 shadow-sm" style={{ marginLeft: i * 24 }}>
              <div className="text-xs text-muted-foreground">{l}</div>
              <div className="mt-1 text-2xl font-semibold tabular">{v}</div>
            </div>
          ))}
          <p className="pt-4 text-sm text-muted-foreground">Ilustração. Seus números reais aparecem após conectar o Pipedrive.</p>
        </div>
      </div>
    </div>
  );
}
