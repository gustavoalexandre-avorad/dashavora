import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "@/hooks/useAuth";
import { acceptInvitation } from "@/lib/members.functions";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/app/Logo";
import { useSingleFlight } from "@/hooks/use-single-flight";
export const Route = createFileRoute("/convite")({ validateSearch: z.object({ token: z.string().optional() }), head: () => ({ meta: [{ title: "Convite à clínica — Dash Ávora" }, { name: "description", content: "Aceite seu convite de acesso à clínica." }, { property: "og:title", content: "Convite à clínica — Dash Ávora" }, { property: "og:description", content: "Acesso seguro aos relatórios da clínica." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }), component: Page });
function Page() {
  const { token } = Route.useSearch();
  const { user } = useAuth();
  const accept = useServerFn(acceptInvitation), navigate = useNavigate(), qc = useQueryClient();
  const [error, setError] = useState("");
  const { busy, run } = useSingleFlight();
  return <main className="mx-auto max-w-md space-y-6 px-6 py-16"><Logo /><h1 className="text-xl font-semibold">Convite à clínica</h1>{error && <p role="alert" className="text-sm text-destructive">{error}</p>}{!token ? <p>Convite incompleto.</p> : !user ? <><p className="text-sm text-muted-foreground">Entre com a conta do e-mail que recebeu o convite.</p><Button asChild><Link to="/login" onClick={() => sessionStorage.setItem("pendingInvitation", token)}>Entrar</Link></Button></> : <><p className="text-sm">Aceitar com {user.email}</p><Button disabled={busy} onClick={() => void run(async () => { try { await accept({ data: { token } }); sessionStorage.removeItem("pendingInvitation"); await qc.invalidateQueries(); await navigate({ to: "/dashboard" }); } catch (e) { setError((e as Error).message); } })}>Aceitar convite</Button></>}</main>;
}