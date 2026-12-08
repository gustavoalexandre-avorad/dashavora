import { createFileRoute, Link, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { BarChart3, Building2, ShieldCheck, Cable, Coins, LayoutDashboard, LogOut, Megaphone, Settings, Users, Wrench } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Logo } from "@/components/app/Logo";
import { FiltersProvider, useDataset } from "@/components/app/data";
import { FiltersBar } from "@/components/app/FiltersBar";
import { cn } from "@/lib/utils";
import { ClientSwitcher } from "@/components/app/ClientSwitcher";
import { isTabHidden, visibleAccountTabs, visibleTabs, type PanelTabPath } from "@/lib/panel-tabs";

export const Route = createFileRoute("/_app")({ component: AppLayout });

const ICONS: Record<PanelTabPath, typeof Users> = {
  "/dashboard": LayoutDashboard,
  "/comercial": BarChart3,
  "/marketing": Megaphone,
  "/funil-crc": Users,
  "/equipe": Users,
  "/atividades": Users,
  "/financeiro": Coins,
  "/construtor": Wrench,
  "/conexoes": Cable,
  "/configuracoes": Settings,
};
const NAV2 = [{ to: "/admin", label: "Administração", icon: ShieldCheck }] as const;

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
  const navigate = useNavigate();
  const org = ds.ws.data?.orgs.find((o) => o.id === ds.ws.data?.activeOrgId);
  const hidden = ds.ws.data?.hiddenTabs;
  const visible = visibleTabs(hidden).map((n) => ({ ...n, icon: ICONS[n.to] }));
  const account = visibleAccountTabs(hidden).map((n) => ({ ...n, icon: ICONS[n.to] }));
  const withdrawn = isTabHidden(pathname, hidden);
  const firstVisible = [...visible, ...account][0]?.to ?? "/dashboard";
  // A withdrawn tab is not reachable by typing its address: the user lands on the first tab still available.
  useEffect(() => {
    if (withdrawn) navigate({ to: firstVisible, replace: true });
  }, [withdrawn, firstVisible, navigate]);
  const filterData = ds.data ?? ds.filterMetadata;
  const showFilters = !["/dashboard", "/conexoes", "/configuracoes"].includes(pathname) && !pathname.startsWith("/admin");
  const isAdmin = ds.ws.data?.platformAdmin ?? false;
  const nav2 = isAdmin ? [...NAV2, ...account] : account;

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
        <nav className="mt-4 space-y-0.5">{visible.map(item)}</nav>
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
          {[...visible, ...nav2].map((n) => (
            <Link key={n.to} to={n.to} className={cn("whitespace-nowrap rounded-md px-2.5 py-1 text-xs", pathname === n.to ? "bg-accent text-accent-foreground" : "text-muted-foreground")}>{n.label}</Link>
          ))}
        </div>
        {showFilters && filterData && (
          <div className="sticky top-0 z-10">
            <FiltersBar data={filterData} fetchedAt={ds.data?.fetchedAt} onRefresh={ds.refresh} refreshing={ds.refreshing} financial={pathname === "/financeiro"} crc={pathname === "/funil-crc"} savedFilters={ds.savedFilters.data ?? []} filtersLoading={ds.savedFilters.isLoading} filtersError={ds.savedFilters.error?.message} />
          </div>
        )}
        <main className="mx-auto min-w-0 max-w-7xl space-y-6 overflow-x-hidden p-4 md:p-6">{withdrawn ? null : <Outlet />}</main>
      </div>
    </div>
  );
}
