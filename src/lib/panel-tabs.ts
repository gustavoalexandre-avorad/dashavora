/** Sidebar tabs a client can be shown. The list is shared by the layout, the admin screen and the server. */
export const PANEL_TABS = [
  { to: "/dashboard", label: "Visão Geral" },
  { to: "/comercial", label: "Relatórios Comerciais" },
  { to: "/marketing", label: "Marketing e Aquisição" },
  { to: "/funil-crc", label: "Funil das CRCs" },
  { to: "/equipe", label: "Equipe e Produtividade" },
  { to: "/atividades", label: "Atividades e SLA" },
  { to: "/financeiro", label: "Análises Financeiras" },
  { to: "/construtor", label: "Construtor de Relatórios" },
] as const;

/** Account tabs, also withdrawable per client. */
export const ACCOUNT_TABS = [
  { to: "/conexoes", label: "Conexões Pipedrive" },
  { to: "/configuracoes", label: "Configurações" },
] as const;

/** Every tab the admin may withdraw from a client. */
export const HIDEABLE_TABS = [...PANEL_TABS, ...ACCOUNT_TABS] as const;

export type PanelTabPath = (typeof HIDEABLE_TABS)[number]["to"];

/** Report panels the client may still see: the withdrawn ones are removed, the order is kept. */
export const visibleTabs = (hidden: readonly string[] | null | undefined) =>
  PANEL_TABS.filter((tab) => !(hidden ?? []).includes(tab.to));

/** Account tabs the client may still see. */
export const visibleAccountTabs = (hidden: readonly string[] | null | undefined) =>
  ACCOUNT_TABS.filter((tab) => !(hidden ?? []).includes(tab.to));

/** True when this address belongs to a withdrawn tab. */
export const isTabHidden = (pathname: string, hidden: readonly string[] | null | undefined) =>
  HIDEABLE_TABS.some((tab) => tab.to === pathname) && (hidden ?? []).includes(pathname);
