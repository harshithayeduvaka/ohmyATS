// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke } } }));

beforeEach(() => {
  vi.resetModules();
  const storage = new Map<string, string>();
  const scripts: Array<{ id: string; src: string; async: boolean; getAttribute: (key: string) => string | null }> = [];
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  });
  vi.stubGlobal("window", { location: { origin: "https://ohmyats.lovable.app", pathname: "/scan" } });
  vi.stubGlobal("document", {
    createElement: () => {
      const script = { id: "", src: "", async: false, getAttribute: (key: string): string | null => key === "src" ? script.src : null };
      return script;
    },
    head: { appendChild: (script: typeof scripts[number]) => scripts.push(script) },
    getElementById: (id: string) => scripts.find(script => script.id === id) ?? null,
    querySelectorAll: (selector: string) => scripts.filter(script => `#${script.id}` === selector),
  });
  invoke.mockReset();
});

describe("Google Analytics consent", () => {
  it("does not request configuration or load Google scripts without consent", async () => {
    const { initialiseAnalytics } = await import("@/lib/analytics");
    await initialiseAnalytics();
    expect(invoke).not.toHaveBeenCalled();
    expect(document.getElementById("ohmyats-gtag")).toBeNull();
    expect(document.getElementById("ohmyats-gtm")).toBeNull();
  });

  it("does not track when analytics is declined", async () => {
    const { ANALYTICS_CONSENT_KEY, initialiseAnalytics } = await import("@/lib/analytics");
    localStorage.setItem(ANALYTICS_CONSENT_KEY, "declined");
    await initialiseAnalytics();
    expect(invoke).not.toHaveBeenCalled();
    expect(document.getElementById("ohmyats-gtag")).toBeNull();
  });

  it("initialises the saved ID once after acceptance, with advertising denied", async () => {
    invoke.mockResolvedValue({ data: { measurementId: "G-TEST123" }, error: null });
    const { ANALYTICS_CONSENT_KEY, initialiseAnalytics } = await import("@/lib/analytics");
    localStorage.setItem(ANALYTICS_CONSENT_KEY, "accepted");
    await Promise.all([initialiseAnalytics(), initialiseAnalytics()]);
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(document.querySelectorAll("#ohmyats-gtag")).toHaveLength(1);
    expect(document.getElementById("ohmyats-gtag")?.getAttribute("src")).toBe("https://www.googletagmanager.com/gtag/js?id=G-TEST123");
    const layer = (window as Window & { dataLayer?: unknown[] }).dataLayer ?? [];
    const commands = layer.filter(item => Object.prototype.toString.call(item) === "[object Arguments]").map(item => Array.from(item as ArrayLike<unknown>));
    expect(commands).toContainEqual(["consent", "default", { analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" }]);
    expect(commands.filter(command => command[0] === "config")).toHaveLength(1);
  });
});