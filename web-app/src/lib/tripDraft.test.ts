import { afterEach, expect, it, vi } from "vitest";
import { EMPTY_TRIP } from "../types/domain";
import { clearTripDrafts, draftKey, readDraft, storeDraft } from "./tripDraft";

afterEach(() => vi.unstubAllGlobals());
it("isola le bozze per utente e origine, esclude il punto e cancella al logout", () => {
  const data = new Map<string, string>();
  vi.stubGlobal("sessionStorage", {
    get length() {
      return data.size;
    },
    key: (i: number) => [...data.keys()][i],
    setItem: data.set.bind(data),
    getItem: data.get.bind(data),
    removeItem: data.delete.bind(data),
  });
  const key = draftKey("a", null);
  const values = { ...EMPTY_TRIP, techniqueId: 2, extraTechniqueIds: [4, 7], title: "Lago", publicMeetingPoint: "riservato", privateNotes: "riservato" };
  expect(storeDraft(key, values)).toBe(true);
  expect(data.get(key)).not.toContain("riservato");
  expect(readDraft(key)?.extraTechniqueIds).toEqual([4, 7]);
  expect(readDraft(key)?.title).toEqual("Lago");
  expect(readDraft(draftKey("a", "copy"))).toBeNull();
  expect(readDraft(draftKey("b", null))).toBeNull();
  data.set("unrelated", "keep");
  clearTripDrafts();
  expect(readDraft(key)).toBeNull();
  expect(data.get("unrelated")).toBe("keep");
});
it("mantiene disponibile il modulo quando lo storage è bloccato", () => {
  vi.stubGlobal("sessionStorage", undefined);
  expect(readDraft("test")).toBeNull();
  expect(storeDraft("test", EMPTY_TRIP)).toBe(false);
});
