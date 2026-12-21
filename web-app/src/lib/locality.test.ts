import { describe, expect, it } from "vitest";
import { centre, distanceKm, rankedTrips, sortDiscovery, quickDays, type Preferences } from "./locality";
import type { FishingTripDiscovery } from "../types/domain";

describe("zone e preferenze", () => {
  it("riconosce le zone del Lazio senza interpretare coordinate o indirizzi", () => {
    const origin = centre("RM", "Roma");
    expect(distanceKm(origin, centre("RM", "Ostia"))).toBeCloseTo(23, -1);
    expect(centre("RM", "Lago di Bracciano")?.name).toBe("Bracciano");
    expect(centre("VT", "Ostia")).toBeUndefined();
    expect(centre("RM", "41.12,12.12")).toBeUndefined();
    expect(distanceKm(origin, centre("RM", "Via Roma 123"))).toBeUndefined();
  });
  it("il weekend comprende la domenica in corso", () => {
    expect(quickDays(new Date(2026, 11, 20, 11))[2].date).toBe("2026-12-19");
    expect(quickDays(new Date(2026, 11, 21, 11))[2].date).toBe("2026-12-26");
  });
  it("distingue compatibilità e ordine cronologico senza modificare la risposta", () => {
    const profile: Preferences = {
      displayName: "Ada",
      provinceCode: "RM",
      municipalityName: "Roma",
      techniqueIds: [1],
      skillLevel: "beginner",
      waterType: "sea",
      travelRadiusKm: "25",
    };
    const trips = [
      {
        provinceCode: "RM",
        publicZone: "Bracciano",
        techniqueId: 2,
        waterType: "freshwater",
        recommendedLevel: "expert",
      },
      { provinceCode: "RM", publicZone: "Ostia", techniqueId: 1, waterType: "sea", recommendedLevel: "any" },
    ] as FishingTripDiscovery[];
    expect(rankedTrips(trips, profile)[0]).toMatchObject({ favorite: true, beginner: true, trip: trips[1] });
    expect(rankedTrips(trips, profile, false)[0].trip).toBe(trips[0]);
    const mixed = { ...trips[0], techniqueName: "Spinning, Surfcasting" };
    expect(rankedTrips([mixed], profile, false, [
      { id: 1, label: "Surfcasting", slug: "surfcasting" },
    ])[0].favorite).toBe(true);
  });
});

describe("Ordine di Esplora", () => {
  const trips = [
    { id: "a", participantCount: 2, organizerStars: 5 },
    { id: "b", participantCount: 3, organizerStars: 3 },
    { id: "c", participantCount: 3, organizerStars: 4 },
  ].map(t => ({ ...t, provinceCode: "RM", publicZone: "Ostia" } as FishingTripDiscovery));
  it("ordina per gruppo e poi per stelle, con precedenza alle nuove adesioni", () => {
    const rows = rankedTrips(trips);
    expect(sortDiscovery(rows, "popular", new Map()).map(r => r.trip.id)).toEqual(["c", "b", "a"]);
    expect(sortDiscovery(rows, "popular", new Map([["a", 1]]))[0].trip.id).toBe("a");
    expect(sortDiscovery(rows, "stars", new Map()).map(r => r.trip.id)).toEqual(["a", "c", "b"]);
  });
});
