import { createFileRoute, Link, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { Activity, BarChart3, Building2, ShieldCheck, Cable, Coins, Filter, LayoutDashboard, LogOut, Megaphone, Menu, Settings, Users, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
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
  "/funil-crc": Filter,
  "/equipe": Users,
  "/atividades": Activity,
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

  const item = (n: { to: string; label: string; icon: typeof Users }, mobile: boolean) => {
    const active = pathname === n.to || (n.to === "/admin" && pathname.startsWith("/admin"));
    const link = <Link key={n.to} to={n.to} aria-current={active ? "page" : undefined}
      className={cn("relative flex min-h-10 items-center gap-3 rounded-md px-3 py-2 text-[13px] leading-snug transition-colors focus-visible:outline-2 focus-visible:outline-sidebar-ring",
        active ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-chart-1"
          : "text-sidebar-foreground/85 hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground")}>
      <n.icon aria-hidden="true" className={cn("size-4 shrink-0", active ? "text-chart-1" : "opacity-70")} /> {n.label}
    </Link>;
    return mobile ? <SheetClose asChild key={n.to}>{link}</SheetClose> : link;
  };

  const workspace = ds.ws.data?.platformAdmin ? <ClientSwitcher /> : (
    <div className="flex min-h-10 items-center gap-2 rounded-md border border-sidebar-border bg-sidebar-accent/45 px-3 text-xs text-sidebar-foreground">
      <Building2 aria-hidden="true" className="size-4 shrink-0 opacity-70" />
      <span className="truncate font-medium">{org?.name ?? "…"}</span>
    </div>
  );
  const navigation = (mobile: boolean) => (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="px-4 pb-5 pt-1">{workspace}</div>
      <div className={cn("min-h-0 flex-1 px-3 pb-4", mobile && "overflow-y-auto")}>
        <nav aria-label="Relatórios" className="space-y-1">{visible.map((n) => item(n, mobile))}</nav>
        {nav2.length > 0 && <>
          <div className="mb-2 mt-6 px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-sidebar-foreground/65">Conta</div>
          <nav aria-label="Conta" className="space-y-1">{nav2.map((n) => item(n, mobile))}</nav>
        </>}
      </div>
      <div className="shrink-0 border-t border-sidebar-border px-4 py-3">
        <div className="flex items-center gap-2.5 px-2 py-2">
          <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-md bg-sidebar-accent text-xs font-semibold text-sidebar-accent-foreground">{user?.email?.slice(0, 1).toUpperCase()}</span>
          <span className="truncate text-xs text-sidebar-foreground/85" title={user?.email}>{user?.email}</span>
        </div>
        <button type="button" onClick={() => supabase.auth.signOut()} className="flex min-h-10 w-full items-center gap-3 rounded-md px-2 text-sm text-sidebar-foreground/85 transition-colors hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-sidebar-ring">
          <LogOut aria-hidden="true" className="size-4 opacity-70" /> Sair
        </button>
      </div>
    </div>
  );

  return (
    <div className="report-shell flex min-h-dvh">
      <aside className="hidden w-60 shrink-0 border-r border-sidebar-border bg-sidebar lg:block">
        <div className="sticky top-0 flex min-h-dvh flex-col">
          <div className="px-5 py-5 text-sidebar-foreground"><Logo /></div>
          {navigation(false)}
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b bg-card px-4 py-2 lg:hidden">
          <Logo />
          {org?.name && <span className="ml-auto min-w-0 truncate text-xs text-muted-foreground" title={org.name}>{org.name}</span>}
          <Sheet>
            <SheetTrigger asChild><Button variant="outline" size="icon" aria-label="Abrir navegação"><Menu aria-hidden="true" /></Button></SheetTrigger>
            <SheetContent side="left" className="flex w-[min(20rem,calc(100vw-2rem))] flex-col gap-0 border-sidebar-border bg-sidebar p-0 text-sidebar-foreground [&>button]:text-sidebar-foreground">
              <SheetTitle className="sr-only">Navegação do Dash Ávora</SheetTitle>
              <SheetDescription className="sr-only">Abra um relatório ou altere o cliente ativo.</SheetDescription>
              <div className="px-5 py-5"><Logo /></div>
              {navigation(true)}
            </SheetContent>
          </Sheet>
        </header>
        {showFilters && filterData && (
          <div className="mx-auto max-w-[92rem] px-4 pt-4 sm:px-6 xl:px-8">
            <FiltersBar data={filterData} fetchedAt={ds.data?.fetchedAt} onRefresh={ds.refresh} refreshing={ds.refreshing} financial={pathname === "/financeiro"} crc={pathname === "/funil-crc"} savedFilters={ds.savedFilters.data ?? []} filtersLoading={ds.savedFilters.isLoading} filtersError={ds.savedFilters.error?.message} />
          </div>
        )}
        <main className="mx-auto min-w-0 max-w-[92rem] space-y-6 overflow-x-clip px-4 pb-10 pt-5 sm:px-6 sm:pt-7 xl:px-8">{withdrawn ? null : <Outlet />}</main>
      </div>
    </div>
  );
}
