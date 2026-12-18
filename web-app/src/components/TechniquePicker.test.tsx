import { existsSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { TechniquePicker } from "./TechniquePicker";
import { TripCover } from "./TripCover";

const techniques = [
  "surfcasting", "spinning", "bolognese", "feeder", "carpfishing", "ledgering", "trout-area",
  "fly-fishing", "eging", "bolentino", "trolling", "kayak-fishing", "other",
].map((slug, index) => ({ id: index + 1, slug, label: slug }));

it("shows every technique with its own local thumbnail and keeps favorites first", () => {
  const html = renderToStaticMarkup(
    <TechniquePicker techniques={techniques} favorites={[8]} selected={12} onSelect={() => {}} />,
  );
  const images = Array.from(html.matchAll(/<img [^>]*src="([^"]+)"/g), match => match[1]);
  expect(images).toHaveLength(techniques.length);
  expect(new Set(images).size).toBe(techniques.length);
  for (const image of images) expect(existsSync(`public${image}`)).toBe(true);
  expect(html.indexOf(">fly-fishing<")).toBeLessThan(html.indexOf(">surfcasting<"));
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
