import { ideaCovers } from "./ideaCovers";
import { describe, expect, it } from "vitest";
import { EMPTY_TRIP_DISCOVERY_FILTERS as filters } from "../types/domain";

import { ideaAreas } from "./ideaAreas";
import { canSuggestTechnique } from "./ideaEnvironments";
import { findCoastalZone } from "./lazioCoastalZones";
import { LAZIO_FRESHWATER_ZONES } from "./lazioFreshwaterZones";
import { centre, type Preferences } from "./locality";
import { availableDays, bestIdeas, ideaDraft, ideasForArea, nearbyAreas } from "./tripIdeas";
import { validateTrip } from "./validation";

const profile: Preferences = {
  displayName: "Ada", provinceCode: "RM", municipalityName: "Roma", skillLevel: "beginner",
  waterType: "both", travelRadiusKm: "50", techniqueIds: [1, 2, 3],
};
const catalog = [
  { id: 1, slug: "surfcasting", label: "Surfcasting" },
  { id: 2, slug: "spinning", label: "Spinning" },
  { id: 3, slug: "kayak-fishing", label: "Kayak fishing" },
];
const now = Date.parse("2026-12-18T12:00Z");
const date = "2026-12-19";
const ostia = nearbyAreas(profile, catalog, { ...filters, zone: "ostia" }, 0)[0];

const ideas = () => ideasForArea(ostia, [date], ["morning"], now);
describe("Occasioni da riva", () => {
  it("riconosce ogni zona nel modulo e nel meteo pubblico", () => {
    expect(new Set(ideaAreas.map(a => a.name)).size).toBe(ideaAreas.length);
    expect(ideaAreas.filter(a => a.water === "sea")).toHaveLength(26);
    expect(ideaAreas.filter(a => a.water === "freshwater").map(a => a.name).sort())
      .toEqual(LAZIO_FRESHWATER_ZONES.map(z => z.value).sort());
    for (const a of ideaAreas) {
      expect(centre(a.provinceCode, a.name)).toMatchObject({ lat: a.lat, lon: a.lon });
      if (a.water === "sea") expect(findCoastalZone(a.name)?.provinceCode).toBe(a.provinceCode);
      expect(canSuggestTechnique("kayak-fishing", a.environment)).toBe(false);
      expect(canSuggestTechnique("boat-fishing", a.environment)).toBe(false);
    }
  });
  it("rispetta filtri, preferenze, raggio e limiti di richiesta", () => {
    const near = nearbyAreas(profile, catalog, filters, 0);
    expect(near.length).toBeLessThanOrEqual(4);
    expect(new Set(near.map(c => c.area.water)).size).toBe(2);
    expect(nearbyAreas(profile, catalog, filters, 10).map(c => c.area.basin).sort())
      .toEqual(["Fiume Aniene", "Fiume Tevere"]);
    expect(nearbyAreas({ ...profile, municipalityName: "Sconosciuto" }, catalog, filters, 0)).toEqual([]);
    expect(nearbyAreas(profile, catalog, { ...filters, waterType: "freshwater", techniqueId: 1 }, 0)).toEqual([]);
    expect(nearbyAreas(profile, catalog, { ...filters, zone: "ostia", provinceCode: "VT" }, 0)).toEqual([]);
    expect(nearbyAreas(profile, catalog, { ...filters, techniqueId: 3 }, 0)).toEqual([]);
  });
  it("in Esplora la scelta esplicita di acqua e tecnica prevale sul profilo", () => {
    const angler: Preferences = { ...profile, techniqueIds: [2], waterType: "freshwater" };
    const sea = nearbyAreas(angler, catalog, { ...filters, waterType: "sea", techniqueId: 1 }, 0);
    expect(sea.length).toBeGreaterThan(0);
    expect(sea.every(c => c.area.water === "sea" && c.techniques.every(t => t.id === 1))).toBe(true);
    expect(nearbyAreas(angler, catalog, filters, 0).every(c => c.area.water === "freshwater")).toBe(true);
  });
  it("distingue le copertine di Tevere e Aniene anche con la stessa tecnica", () => {
    const areas = nearbyAreas(profile, catalog, { ...filters, techniqueId: 2 }, 10);
    const ideas = areas.flatMap(c => ideasForArea(c, [date], ["morning"], now));
    expect(new Set(ideaCovers(ideas)).size).toBe(2);
  });
  it("apre una bozza protetta per ogni voce del catalogo di acqua dolce", () => {
    for (const z of LAZIO_FRESHWATER_ZONES) {
      const local: Preferences = { ...profile, municipalityName: z.municipality, provinceCode: z.provinceCode,
        travelRadiusKm: "100", waterType: "freshwater", techniqueIds: [2] };
      const choice = nearbyAreas(local, catalog, { ...filters, zone: z.value, provinceCode: z.provinceCode }, 0)
        .find(candidate => candidate.area.name === z.value);
      expect(choice, z.value).toBeDefined();
      const [idea] = ideasForArea(choice!, [date], ["morning"], now);
      expect(ideaDraft(idea.seed, catalog, now)).toMatchObject({
        publicZone: z.value, provinceCode: z.provinceCode, waterType: "freshwater", tripType: "protected",
      });
    }
  });
  it("sceglie il tratto più vicino, rispetta il comune cercato e separa trota lago e torrente", () => {
    const angler: Preferences = { ...profile, municipalityName: "Vicovaro", techniqueIds: [15] };
    const trout = [{ id: 15, slug: "stream-trout", label: "Trota torrente" }];
    const local = nearbyAreas(angler, trout, { ...filters, zone: "Licenza" }, 0);
    expect(local.map(c => c.area.name)).toEqual(["Torrente Licenza · Vicovaro"]);
    const chosen = nearbyAreas(angler, trout, { ...filters, zone: "Percile Licenza" }, 0);
    expect(chosen.map(c => c.area.name)).toEqual(["Torrente Licenza · Percile"]);
    expect(nearbyAreas(angler, trout, { ...filters, zone: "Aniene" }, 0)).toEqual([]);
    expect(nearbyAreas(angler, [{ ...trout[0], slug: "lake-trout" }], { ...filters, zone: "Licenza" }, 0)).toEqual([]);
  });
  it("combina data, weekend e disponibilità anche di domenica", () => {
    expect(availableDays(now, ["weekend"], filters)).toEqual([date, "2026-12-20"]);
    expect(availableDays(now, ["weekdays"], { ...filters, weekend: true, date })).toEqual([]);
    expect(availableDays(now, ["morning"], { ...filters, date })).toEqual([date]);
    expect(availableDays(now, [], { ...filters, date: "2027-01-03" })).toEqual([]);
    expect(ideasForArea(ostia, [date], ["afternoon"], now)[0].startTime).toBe("13:00");
  });
  it("dal lunedì include la domenica entro sette giorni di calendario", () => {
    const monday = Date.parse("2026-12-21T11:00Z");
    const weekend = availableDays(monday, ["weekend"], filters);
    expect(weekend).toEqual(["2026-12-26", "2026-12-27"]);
    const rows = ideasForArea(ostia, weekend, ["morning"], monday);
    const sunday = rows.find(row => row.date === "2026-12-27")!;
    expect(ideaDraft(sunday.seed, catalog, monday)?.date).toBe("2026-12-27");
    expect(availableDays(monday, [], filters)).toHaveLength(7);
    expect(availableDays(monday, [], { ...filters, date: "2026-12-28" })).toEqual([]);
  });
  it("esclude uscite imminenti, passate o oltre la settimana", () => {
    for (const t of ["2026-12-19T06:00Z", "2026-12-20T08:00Z", "2026-12-12T08:00Z"]) {
      expect(ideasForArea(ostia, [date], ["morning"], Date.parse(t))).toEqual([]);
    }
  });
  it("propone le idee senza previsioni, con una sola proposta per bacino", () => {
    const candidates = nearbyAreas(profile, catalog, filters, 0);
    const all = candidates.flatMap(c => ideasForArea(c, [date], ["morning"], now));
    expect(new Set(bestIdeas(all, 3).map(i => i.area.basin)).size).toBe(3);
    expect(bestIdeas(all, 2)).toHaveLength(2);
    expect(bestIdeas(all, 3)[0].km).toBe(Math.min(...all.map(i => i.km)));
  });
  it("in Home privilegia cinque bacini diversi e completa con altre date se necessario", () => {
    const areas = nearbyAreas(profile, catalog, filters, 0, 5);
    const days = availableDays(now, ["morning"], filters);
    const ideas = areas.flatMap(c => ideasForArea(c, days, ["morning"], now));
    expect(new Set(bestIdeas(ideas, 5, true).map(i => i.area.basin)).size).toBe(5);
    const one = ideasForArea(ostia, days, ["morning", "afternoon"], now);
    expect(new Set(bestIdeas(one, 5, true).map(i => i.date)).size).toBe(5);
    expect(bestIdeas(one.filter(i => i.date === date), 5, true)).toHaveLength(1);
    expect(bestIdeas(one, 3)).toHaveLength(1);
  });
  it("propone la sera solo in mare su richiesta", () => {
    const lake = nearbyAreas(profile, catalog, { ...filters, waterType: "freshwater" }, 0)[0];
    expect(ideasForArea(ostia, [date], ["evening-night"], now)[0].startTime).toBe("19:00");
    expect(ideasForArea(lake, [date], ["evening-night"], now)).toEqual([]);
    expect(ideasForArea(ostia, [date], [], now).every(i => i.startTime !== "19:00")).toBe(true);
  });
  it("non salta il giorno del cambio di ora legale e conserva gli orari locali", () => {
    const start = Date.parse("2027-03-27T22:30Z");
    expect(availableDays(start, ["weekend"], filters)).toEqual(["2027-03-27", "2027-03-28"]);
    const [idea] = ideas();
    const seed = { ...idea.seed, startsAt: Date.parse("2027-03-28T06:00Z") };
    expect(ideaDraft(seed, catalog, start)?.startTime).toBe("08:00");
  });
  it("prepara una bozza valida, protetta, con gli orari italiani e senza dati riservati", () => {
    const [idea] = ideas();
    expect(idea.seed.startsAt).toBe(Date.parse("2026-12-19T07:00Z"));
    const draft = ideaDraft(idea.seed, catalog, now)!;
    expect(draft).toMatchObject({ title: "Surfcasting — Ostia", tripType: "protected", publicMeetingPoint: "",
      maxParticipants: 3, startTime: "08:00", endTime: "11:00", endMode: "same_day", date });
    expect(validateTrip(draft, new Date(now))).toEqual({});
    expect(ideaDraft(idea.seed, catalog, now + 3600000)).toEqual(draft);
    expect(ideaDraft(idea.seed, catalog, idea.seed.startsAt)).toBeNull();
    expect(ideaDraft({ ...idea.seed, techniqueId: 3 }, catalog, now)).toBeNull();
  });
});
