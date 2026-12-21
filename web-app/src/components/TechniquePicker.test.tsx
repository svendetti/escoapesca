import { existsSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { EMPTY_TRIP } from "../types/domain";
import { TripForm } from "./TripForm";
import { TechniquePicker } from "./TechniquePicker";
import { techniqueGroups } from "../lib/techniqueGroups";
import { TechniqueOptions } from "./TechniqueOptions";
import { TripCover } from "./TripCover";

const techniques = [
  "surfcasting", "spinning", "bolognese", "feeder", "carpfishing", "ledgering", "trout-area",
  "fly-fishing", "eging", "bolentino", "trolling", "kayak-fishing", "other",
  "pole-fishing", "lake-trout", "stream-trout", "black-bass", "boat-fishing", "long-casting", "big-game", "shore-fishing",
  "english-fishing", "bottom-fishing", "fixed-pole", "beach-ledgering",
  "rock-fishing", "light-rock-fishing", "shore-jigging", "vertical-jigging",
  "drifting", "live-bait", "bombarda", "sabiki",
].map((slug, index) => ({ id: index + 1, slug, label: slug }));

it("shows every technique with its own local thumbnail and prioritizes familiar techniques before favorites", () => {
  const html = renderToStaticMarkup(
    <TechniquePicker techniques={techniques} favorites={[8]} selected={12} onSelect={() => {}} />,
  );
  const images = Array.from(html.matchAll(/<img [^>]*src="([^"]+)"/g), match => match[1]);
  expect(images).toHaveLength(techniques.length);
  expect(new Set(images).size).toBe(techniques.length);
  for (const image of images) expect(existsSync(`public${image}`)).toBe(true);
  const labels = Array.from(html.matchAll(/<span>([^<]+)<\/span>/g), match => match[1]);
  expect(labels.slice(0, 7)).toEqual([
    "surfcasting", "spinning", "bolognese", "bottom-fishing", "carpfishing", "feeder", "fly-fishing",
  ]);
  expect(labels.at(-1)).toBe("other");
  expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
  expect(html).toMatch(/aria-pressed="true"[^>]*><img [^>]*kayak-fishing/);
});

it("keeps new catalog entries selectable even without a dedicated photo", () => {
  const html = renderToStaticMarkup(
    <TechniquePicker techniques={[{ id: 21, slug: "new", label: "Nuova" }]} selected="" onSelect={() => {}} />,
  );
  expect(html).toContain("acqua-generica-480.webp");
  expect(html).toContain("Nuova");
});

it("keeps the trip cover without a caption over the image", () => {
  const html = renderToStaticMarkup(<TripCover technique="Spinning" water="freshwater" />);
  expect(html).toContain("<img");
  expect(html).not.toContain("<span");
});

it("evidenzia insieme la tecnica principale e quelle aggiuntive", () => {
  const html = renderToStaticMarkup(
    <TechniquePicker techniques={techniques} selected={2} extras={[4, 8]} onSelect={() => {}} />,
  );
  expect(html.match(/aria-pressed="true"/g)).toHaveLength(3);
});

it("mantiene tutte le 33 voci una sola volta nel menu e nei gruppi fotografici", () => {
  const groups = techniqueGroups(techniques);
  expect(groups.map(group => group.items.length)).toEqual([4, 4, 5, 4, 7, 8, 1]);
  expect(groups.flatMap(group => group.items).map(item => item.slug).sort())
    .toEqual(techniques.map(item => item.slug).sort());
  expect(groups.at(-1)?.items.map(item => item.slug)).toEqual(["other"]);
  const html = renderToStaticMarkup(<select><TechniqueOptions techniques={techniques} /></select>);
  expect(html.match(/<option /g)).toHaveLength(33);
  for (const item of techniques) expect(html).toContain(`value="${item.id}">${item.label}</option>`);
});

it("mantiene visibili le nuove tecniche senza categoria", () => {
  const unknown = { id: 100, slug: "new", label: "Nuova" };
  expect(techniqueGroups([unknown])).toEqual([{ label: "Altro", items: [unknown] }]);
});

it("mantiene il menu raggruppato, il riepilogo breve e le due scelte di acqua", () => {
  const catalog = techniques.map(item => item.slug === "sabiki"
    ? { ...item, label: "Pesca dalla barca con il sabiki" } : item);
  const sabiki = catalog.find(item => item.slug === "sabiki")!;
  const html = renderToStaticMarkup(
    <TripForm techniques={catalog} errors={{}} saving={false} submitLabel="Vedi anteprima"
      savingLabel="Attendi" onChange={() => {}} onSubmit={event => event.preventDefault()}
      values={{ ...EMPTY_TRIP, techniqueId: 1, extraTechniqueIds: [sabiki.id], waterType: "sea" }} />,
  );
  expect(html).not.toContain("technique-filters");
  expect(html).toContain("Scegli dall’elenco");
  expect(html).toContain("<optgroup");
  expect(html).toContain('aria-label="Rimuovi Sabiki"');
  expect(html).toContain("Deseleziona tutte");
  expect(html.match(/name="waterType"/g)).toHaveLength(2);
  expect(html).not.toMatch(/<select[^>]+name="waterType"/);
  expect(html).toContain("Acqua dolce");
});
