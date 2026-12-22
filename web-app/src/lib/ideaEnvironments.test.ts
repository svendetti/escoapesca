import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { canSuggestTechnique, ideaEnvironments, waterForEnvironment } from "./ideaEnvironments";
import { findFreshwaterZone } from "./lazioFreshwaterZones";
import { ideaDraft, nearbyAreas } from "./tripIdeas";
import { EMPTY_TRIP_DISCOVERY_FILTERS as filters } from "../types/domain";

const environments = ["sea", "lake", "river", "stream"] as const;
const matches = (slug: string) => environments.filter(env => canSuggestTechnique(slug, env));

describe("Ambienti delle Occasioni", () => {
  it("copre tutte le tecniche del catalogo, comprese quelle solo manuali", () => {
    const seed = readFileSync(new URL("../../../database/seeds/001_beta_lazio_catalogs.sql", import.meta.url), "utf8");
    const rows = seed.split("INSERT INTO fishing_techniques")[1].split("ON CONFLICT")[0];
    const slugs = Array.from(rows.matchAll(/\('([^']+)',/g), match => match[1]);
    expect([...ideaEnvironments.keys()].sort()).toEqual(slugs.sort());
    for (const slug of ["boat-fishing", "kayak-fishing", "trolling", "sabiki", "other", "unknown"]) {
      expect(matches(slug)).toEqual([]);
    }
  });

  it("mantiene solo due tipi d'acqua pubblici", () => {
    expect(environments.map(waterForEnvironment)).toEqual(["sea", "freshwater", "freshwater", "freshwater"]);
    expect(findFreshwaterZone("Fiume Tevere · Roma")?.environment).toBe("river");
    expect(findFreshwaterZone("Lago Albano")?.environment).toBe("lake");
  });

  it("distingue gli ambienti senza dipendere da nomi o province", () => {
    for (const slug of ["spinning", "fly-fishing"]) expect(matches(slug)).toEqual(environments);
    for (const slug of ["eging", "surfcasting", "beach-ledgering"]) expect(matches(slug)).toEqual(["sea"]);
    for (const slug of ["bolognese", "feeder"]) expect(matches(slug)).toEqual(["sea", "lake", "river"]);
    expect(matches("carpfishing")).toEqual(["lake", "river"]);
    expect(matches("lake-trout")).toEqual(["lake"]);
    expect(matches("stream-trout")).toEqual(["stream"]);
  });

  it("applica la stessa regola a tutte le coste e la ricontrolla quando si apre la bozza", () => {
    const profile = { displayName: "Ada", provinceCode: "RM", municipalityName: "Roma", skillLevel: "expert",
      waterType: "both", travelRadiusKm: "100", techniqueIds: [17, 26, 42] } as const;
    const catalog = [
      { id: 17, slug: "eging", label: "Eging" },
      { id: 26, slug: "feeder", label: "Feeder" },
      { id: 42, slug: "stream-trout", label: "Trota torrente" },
    ];
    const now = Date.parse("2026-12-18T12:00Z");
    for (const zone of ["Ostia", "Anzio"]) {
      const [candidate] = nearbyAreas({ ...profile, techniqueIds: [...profile.techniqueIds] }, catalog, { ...filters, zone }, 0);
      expect(candidate.techniques.map(t => t.id)).toEqual([17, 26]);
      const seed = { zone, startsAt: now + 19 * 3600000 };
      expect(ideaDraft({ ...seed, techniqueId: 17 }, catalog, now)?.waterType).toBe("sea");
      expect(ideaDraft({ ...seed, techniqueId: 42 }, catalog, now)).toBeNull();
    }
  });
});
