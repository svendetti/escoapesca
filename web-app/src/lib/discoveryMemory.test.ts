import { afterEach, describe, expect, it, vi } from "vitest";
import { normalizeDiscoveryFilters, readDiscoveryMemory, writeDiscoveryMemory } from "./discoveryMemory";

afterEach(() => vi.unstubAllGlobals());
describe("discovery return state", () => {
  it("keeps applied filters, draft edits and scroll isolated by account", () => {
    const values = new Map<string, string>();
    vi.stubGlobal("sessionStorage", { getItem: (key: string) => values.get(key), setItem: (key: string, value: string) => values.set(key, value) });
    const filters = normalizeDiscoveryFilters({ provinceCode: "RM", techniqueId: 3, waterType: "sea" });
    writeDiscoveryMemory("a", { filters, draft: { ...filters, zone: "Ostia" }, scroll: 720, filtersOpen: true });
    expect(readDiscoveryMemory("a")).toEqual({ filters, draft: { ...filters, zone: "Ostia" }, scroll: 720, filtersOpen: true });
    expect(readDiscoveryMemory("b").scroll).toBe(0);
    expect(readDiscoveryMemory("b").filters.provinceCode).toBe("");
  });
  it("recovers from broken storage and invalid saved values", () => {
    vi.stubGlobal("sessionStorage", { getItem: () => "{broken", setItem: () => { throw Error("denied"); } });
    expect(readDiscoveryMemory("a").scroll).toBe(0);
    expect(() => writeDiscoveryMemory("a", readDiscoveryMemory("a"))).not.toThrow();
    expect(normalizeDiscoveryFilters({ provinceCode: "XX", techniqueId: -1, waterType: "ocean", date: "script", zone: 3 }))
      .toEqual({ provinceCode: "", techniqueId: "", waterType: "", date: "", zone: "" });
  });
});
