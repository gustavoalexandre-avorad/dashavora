import { createFileRoute, Link, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { BarChart3, Building2, ShieldCheck, Cable, Coins, LayoutDashboard, LogOut, Megaphone, Settings, Users, Wrench } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Logo } from "@/components/app/Logo";
import { FiltersProvider, useDataset } from "@/components/app/data";
import { FiltersBar } from "@/components/app/FiltersBar";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { amIPlatformAdmin } from "@/lib/admin.functions";
import { ClientSwitcher } from "@/components/app/ClientSwitcher";

export const Route = createFileRoute("/_app")({ component: AppLayout });

const NAV = [
  { to: "/dashboard", label: "Visão Geral", icon: LayoutDashboard },
  { to: "/comercial", label: "Relatórios Comerciais", icon: BarChart3 },
  { to: "/marketing", label: "Marketing e Aquisição", icon: Megaphone },
  { to: "/funil-crc", label: "Funil das CRCs", icon: Users },
  { to: "/equipe", label: "Equipe e Produtividade", icon: Users },
  { to: "/atividades", label: "Atividades e SLA", icon: Users },
  { to: "/financeiro", label: "Análises Financeiras", icon: Coins },
  { to: "/construtor", label: "Construtor de Relatórios", icon: Wrench },
] as const;
const NAV2 = [
  { to: "/conexoes", label: "Conexões Pipedrive", icon: Cable },
  { to: "/configuracoes", label: "Configurações", icon: Settings },
] as const;

function AppLayout() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (!loading && !user) navigate({ to: "/login" });
  }, [loading, user, navigate]);
  if (loading || !user) return <div className="min-h-screen bg-background" />;
  return (
    <FiltersProvider>
      <Shell />
    </FiltersProvider>
  );
}

function Shell() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const ds = useDataset();
  const org = ds.ws.data?.orgs.find((o) => o.id === ds.ws.data?.activeOrgId);
  const showFilters = !["/conexoes", "/configuracoes"].includes(pathname) && !pathname.startsWith("/admin") && ds.data;
  const adminFn = useServerFn(amIPlatformAdmin);
  const isAdmin = useQuery({ queryKey: ["platform-admin", user?.id], queryFn: () => adminFn(), staleTime: 5 * 60_000 }).data?.admin ?? false;
  const nav2 = isAdmin ? [{ to: "/admin", label: "Administração", icon: ShieldCheck }, ...NAV2] : NAV2;

  const item = (n: { to: string; label: string; icon: typeof Users }) => (
    <Link key={n.to} to={n.to} className={cn("flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm transition-colors",
      (pathname === n.to || (n.to === "/admin" && pathname.startsWith("/admin"))) ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground" : "text-sidebar-foreground hover:bg-sidebar-accent/60")}>
      <n.icon className="h-4 w-4 opacity-70" /> {n.label}
    </Link>
  );

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r bg-sidebar p-3 md:flex">
        <div className="px-2 py-2 text-sidebar-foreground"><Logo /></div>
        {ds.ws.data?.platformAdmin ? <div className="mt-3"><ClientSwitcher /></div> : <div className="mt-3 flex items-center gap-2 rounded-md border bg-card px-2.5 py-2 text-xs">
          <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="truncate font-medium">{org?.name ?? "…"}</span>
        </div>}
        <nav className="mt-4 space-y-0.5">{NAV.map(item)}</nav>
        <div className="mt-6 px-2.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Conta</div>
        <nav className="mt-1 space-y-0.5">{nav2.map(item)}</nav>
        <div className="mt-auto border-t pt-3">
          <div className="truncate px-2.5 text-xs text-muted-foreground">{user?.email}</div>
          <button onClick={() => supabase.auth.signOut()} className="mt-1 flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm text-sidebar-foreground hover:bg-sidebar-accent/60">
            <LogOut className="h-4 w-4 opacity-70" /> Sair
          </button>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        {ds.ws.data?.platformAdmin && <div className="border-b p-2 md:hidden"><ClientSwitcher /></div>}
        <div className="flex gap-1 overflow-x-auto border-b p-2 md:hidden">
          {[...NAV, ...nav2].map((n) => (
            <Link key={n.to} to={n.to} className={cn("whitespace-nowrap rounded-md px-2.5 py-1 text-xs", pathname === n.to ? "bg-accent text-accent-foreground" : "text-muted-foreground")}>{n.label}</Link>
          ))}
        </div>
        {showFilters && ds.data && (
          <div className="sticky top-0 z-10">
            <FiltersBar data={ds.data} fetchedAt={ds.data.fetchedAt} onRefresh={ds.refresh} refreshing={ds.refreshing} primaryPipelineId={ds.conn?.primary_pipeline_id} />
          </div>
        )}
        <main className="mx-auto min-w-0 max-w-7xl space-y-6 overflow-x-hidden p-6"><Outlet /></main>
      </div>
    </div>
  );
}
