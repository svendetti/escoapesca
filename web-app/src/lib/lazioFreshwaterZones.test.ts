import { describe, expect, it } from "vitest";
import { findFreshwaterZone, LAZIO_FRESHWATER_ZONES, searchFreshwaterZones } from "./lazioFreshwaterZones";
import { centre } from "./locality";
import { ideaAreas } from "./ideaAreas";

describe("località di acqua dolce", () => {
  it("offre una lista per tutte le province con nomi pubblici distinti e coordinate indicative", () => {
    expect(new Set(LAZIO_FRESHWATER_ZONES.map(z => z.value)).size).toBe(LAZIO_FRESHWATER_ZONES.length);
    for (const code of ["RM", "VT", "RI", "FR", "LT"]) {
      const rows = searchFreshwaterZones("", code);
      expect(rows.length).toBeGreaterThan(0);
      for (const z of rows) {
        expect(z.provinceCode).toBe(code);
        expect(findFreshwaterZone(z.value)).toEqual(z);
        expect(centre(code, z.value), z.value).toBeDefined();
      }
    }
  });
  it("riconosce i nomi esatti delle Occasioni e consente di cercare per comune", () => {
    for (const area of ideaAreas.filter(a => a.water === "freshwater")) {
      expect(findFreshwaterZone(area.name)?.provinceCode).toBe(area.provinceCode);
    }
    expect(searchFreshwaterZones("castel gandolfo", "VT")[0].value).toBe("Lago Albano");
    expect(searchFreshwaterZones("Trevignano bracciano", "RI")[0].provinceCode).toBe("RM");
    expect(searchFreshwaterZones("sant’elia", "RM")[0].provinceCode).toBe("FR");
  });
  it("trova tratti fuori provincia e conserva la distinzione tra sponde", () => {
    const rows = searchFreshwaterZones(" TEVERE ", "VT");
    expect(rows[0].provinceCode).toBe("VT");
    expect(new Set(rows.map(z => z.provinceCode))).toEqual(new Set(["RM", "VT", "RI"]));
    expect(searchFreshwaterZones("bolsena", "RM").length).toBeGreaterThan(1);
    expect(centre("RM", "Fiume Tevere · Orte")).toBeUndefined();
    expect(centre("VT", "Fiume Tevere · Orte")).toEqual(centre("VT", "Orte"));
  });
  it("non forza l'abbinamento delle zone libere o dei nomi ambigui", () => {
    expect(findFreshwaterZone("Tevere")).toBeUndefined();
    expect(searchFreshwaterZones("laghetto non in elenco", "RM")).toEqual([]);
    expect(centre("RM", "Tevere nord sul ponte 123")).toBeUndefined();
  });
});
