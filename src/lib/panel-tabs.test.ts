import { describe, expect, it } from "vitest";
import { HIDEABLE_TABS, PANEL_TABS, isTabHidden, visibleAccountTabs, visibleTabs } from "./panel-tabs";

describe("abas visíveis por cliente", () => {
  it("sem nada retirado, as 8 abas de painel aparecem na ordem original", () => {
    expect(visibleTabs([]).map((t) => t.to)).toEqual(PANEL_TABS.map((t) => t.to));
    expect(visibleAccountTabs([]).map((t) => t.to)).toEqual(["/conexoes", "/configuracoes"]);
  });

  it("retirar uma aba tira só ela e mantém a ordem", () => {
    expect(visibleTabs(["/financeiro"]).map((t) => t.to)).toEqual([
      "/dashboard", "/comercial", "/marketing", "/funil-crc", "/equipe", "/atividades", "/construtor",
    ]);
  });

  it("Conexões e Configurações também podem ser retiradas", () => {
    expect(visibleAccountTabs(["/conexoes"]).map((t) => t.to)).toEqual(["/configuracoes"]);
    expect(HIDEABLE_TABS).toHaveLength(10);
  });

  it("lista vazia ou ausente não esconde nada", () => {
    expect(visibleTabs(null)).toHaveLength(8);
    expect(visibleTabs(undefined)).toHaveLength(8);
  });

  it("endereço de aba retirada é bloqueado, o de aba visível não", () => {
    expect(isTabHidden("/construtor", ["/construtor"])).toBe(true);
    expect(isTabHidden("/construtor", [])).toBe(false);
    expect(isTabHidden("/configuracoes", ["/configuracoes"])).toBe(true);
    expect(isTabHidden("/admin", ["/configuracoes"])).toBe(false);
  });
});
