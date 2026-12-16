import { describe, expect, it } from "vitest";
import { tripCoverKey } from "./tripCover";

describe("privacy-safe cover matching", () => {
  it("uses generic water illustrations without inferring an exact environment", () => {
    expect(tripCoverKey("Mare", "")).toBe("acqua-generica");
    expect(tripCoverKey("Lago", "sea")).toBe("mare");
    expect(tripCoverKey("Spinning", "freshwater")).toBe("acqua-dolce");
    expect(tripCoverKey("Surfcasting", "sea")).toBe("mare");
    expect(tripCoverKey("Spinning Lago di Bracciano", "freshwater", "lake")).toBe("acqua-generica");
  });
  it("uses approved images only for exact structured combinations", () => {
    expect(tripCoverKey("Surfcasting", "sea", "beach")).toBe("surfcasting-mare-spiaggia");
    expect(tripCoverKey("Spinning", "freshwater", "lake")).toBe("spinning-acqua-dolce-lago");
    expect(tripCoverKey("Pesca a mosca", "freshwater", "river")).toBe("mosca-acqua-dolce-fiume");
    expect(tripCoverKey("Spinning", "sea", "lake")).toBe("acqua-generica");
    expect(tripCoverKey("Bolognese", "sea", "beach")).toBe("acqua-generica");
  });
});
