import type { CatalogItem } from "../types/domain";

// Navigation shortcuts only. A technique can be used in different waters.
const categories = [
  ["Galleggiante", ["bolognese", "pole-fishing", "english-fishing", "fixed-pole"]],
  ["Fondo", ["bottom-fishing", "feeder", "ledgering", "carpfishing"]],
  ["Artificiali e vivo", ["spinning", "fly-fishing", "eging", "black-bass", "live-bait"]],
  ["Trota", ["trout-area", "lake-trout", "stream-trout", "bombarda"]],
  ["Costa", ["surfcasting", "beach-ledgering", "shore-fishing", "rock-fishing", "light-rock-fishing", "shore-jigging", "long-casting"]],
  ["Barca e kayak", ["boat-fishing", "kayak-fishing", "bolentino", "trolling", "big-game", "vertical-jigging", "drifting", "sabiki"]],
] as const;

const bySlug = new Map<string, string>();
for (const [label, slugs] of categories) {
  for (const slug of slugs) bySlug.set(slug, label);
}

export function techniqueGroups(techniques: CatalogItem[]) {
  const groups = new Map<string, CatalogItem[]>(categories.map(([label]) => [label, []]));
  groups.set("Altro", []);
  for (const item of techniques) {
    groups.get(bySlug.get(item.slug) ?? "Altro")!.push(item);
  }
  return Array.from(groups, ([label, items]) => ({
    label, items: items.sort((a, b) => a.label.localeCompare(b.label, "it")),
  })).filter(group => group.items.length > 0);
}

// Keep the full catalog name in the menu and use the short name on cards and chips.
export function shortTechniqueLabel(item: CatalogItem) {
  return item.slug === "sabiki" ? "Sabiki" : item.label;
}
