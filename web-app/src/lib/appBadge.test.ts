import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { syncAppBadge } from "./appBadge";

afterEach(() => vi.unstubAllGlobals());

describe("badge delle notifiche", () => {
  it("sostituisce il totale con il conteggio effettivo delle non lette", async () => {
    const setAppBadge = vi.fn();
    vi.stubGlobal("navigator", { setAppBadge });
    await syncAppBadge(5);
    await syncAppBadge(2);
    expect(setAppBadge.mock.calls).toEqual([[5], [2]]);
  });

  it("azzera il badge e chiude solo le notifiche dell'app a lettura completata", async () => {
    const clearAppBadge = vi.fn();
    const close = vi.fn();
    const unrelated = vi.fn();
    const getNotifications = async () => [
      { tag: "escoapesca-42", close },
      { tag: "altro", close: unrelated },
    ];
    vi.stubGlobal("navigator", {
      clearAppBadge, serviceWorker: { getRegistration: async () => ({ getNotifications }) },
    });
    await syncAppBadge(1);
    expect(close).not.toHaveBeenCalled();
    await syncAppBadge(0);
    expect(clearAppBadge).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledOnce();
    expect(unrelated).not.toHaveBeenCalled();
  });

  it("tollera API assenti o permessi negati", async () => {
    vi.stubGlobal("navigator", {});
    await syncAppBadge(0);
    vi.stubGlobal("navigator", { setAppBadge: vi.fn().mockRejectedValue(new Error("denied")) });
    await syncAppBadge(1);
  });

  it.each([true, false])("mostra il push e segnala attività anche a finestre chiuse (aperta=%s)", async (open) => {
    const setAppBadge = vi.fn();
    const showNotification = vi.fn();
    const postMessage = vi.fn();
    const listeners = new Map<string, (event: object) => void>();
    const self = {
      addEventListener: (key: string, handler: (event: object) => void) => listeners.set(key, handler),
      navigator: { setAppBadge },
      registration: { showNotification },
      clients: { matchAll: async () => open ? [{ postMessage }] : [] },
    };
    const source = readFileSync(new URL("../../public/push-sw.js", import.meta.url), "utf8");
    runInNewContext(source, { self });
    await new Promise<void>((waitUntil) => {
      listeners.get("push")!({ data: { json: () => ({ title: "Uscita" }) }, waitUntil });
    });
    expect(showNotification).toHaveBeenCalledWith("Uscita", expect.objectContaining({
      badge: "/notification-badge.png", icon: "/icon-192.png",
    }));
    expect(setAppBadge).toHaveBeenCalledWith();
    expect(postMessage).toHaveBeenCalledTimes(open ? 1 : 0);
    if (open) expect(postMessage).toHaveBeenCalledWith({ type: "escoapesca:push-received" });
  });
});
