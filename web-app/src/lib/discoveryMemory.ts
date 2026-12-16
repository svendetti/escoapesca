import { EMPTY_TRIP_DISCOVERY_FILTERS, LAZIO_PROVINCES, type TripDiscoveryFilters } from "../types/domain";

const key = (userId: string) => `escoapesca:discovery:${userId}`;
export type DiscoveryMemory = { filters: TripDiscoveryFilters; draft: TripDiscoveryFilters; scroll: number; filtersOpen: boolean };
export function normalizeDiscoveryFilters(value: unknown): TripDiscoveryFilters {
  const data = (value && typeof value === "object" ? value : {}) as Partial<TripDiscoveryFilters>;
  return {
    provinceCode: LAZIO_PROVINCES.some(p => p.code === data.provinceCode) ? data.provinceCode! : "",
    ...(data.weekend === true && data.date ? {weekend:true} : {}),
    zone: typeof data.zone === "string" ? data.zone.slice(0, 80) : "",
    techniqueId: typeof data.techniqueId === "number" && Number.isSafeInteger(data.techniqueId) && data.techniqueId > 0 ? data.techniqueId : "",
    waterType: data.waterType === "sea" || data.waterType === "freshwater" ? data.waterType : "",
    date: typeof data.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(data.date) ? data.date : "",
  };
}
export function readDiscoveryMemory(userId: string): DiscoveryMemory {
  try {
    const data = JSON.parse(sessionStorage.getItem(key(userId)) ?? "null");
    return { filters: normalizeDiscoveryFilters(data?.filters), draft: normalizeDiscoveryFilters(data?.draft ?? data?.filters),
      scroll: typeof data?.scroll === "number" && Number.isFinite(data.scroll) ? Math.max(0, data.scroll) : 0,
      filtersOpen: data?.filtersOpen === true };
  } catch { return { filters: { ...EMPTY_TRIP_DISCOVERY_FILTERS }, draft: { ...EMPTY_TRIP_DISCOVERY_FILTERS }, scroll: 0, filtersOpen: false }; }
}
export function writeDiscoveryMemory(userId: string, memory: DiscoveryMemory) {
  try { sessionStorage.setItem(key(userId), JSON.stringify(memory)); } catch { /* Storage may be disabled; browsing still works. */ }
}
