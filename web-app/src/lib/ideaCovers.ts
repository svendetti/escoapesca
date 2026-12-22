import type { TripIdea } from "./tripIdeas";

// Illustrative local photographs, never a claim about a specific fishing spot.
const lake = "spinning-acqua-dolce-lago-960";
const inland = "acqua-dolce-960";
const water = "acqua-generica-960";
const coast = "mare-960";
const beach = "surfcasting-mare-spiaggia-960";
const river = "mosca-acqua-dolce-fiume-960";

function options({ technique: { slug }, area: { environment } }: TripIdea) {
  const sea = environment === "sea";
  const specific: Record<string, string> = {
    spinning: sea ? "shore-fishing-360" : lake,
    surfcasting: beach,
    "fly-fishing": sea ? coast : river,
    bolognese: sea ? "bolognese-360" : "pole-fishing-360",
    "shore-fishing": sea ? "shore-fishing-360" : "fixed-pole-360",
    "live-bait": sea ? coast : inland,
  };
  const backdrop = sea ? [coast, "shore-fishing-360", beach, "beach-ledgering-360", water]
    : environment === "lake" ? [inland, water, lake, "bombarda-360", "english-fishing-360"]
    : environment === "river" ? ["pole-fishing-360", inland, water, "fixed-pole-360", lake]
    : [river, water, inland];
  const incompatible = sea && ["feeder", "fixed-pole", "english-fishing", "ledgering", "bombarda", "pole-fishing"].includes(slug);
  return incompatible ? backdrop : [specific[slug] ?? slug + "-360", ...backdrop];
}

export function ideaCovers(ideas: TripIdea[]) {
  const used: string[] = [];
  for (const idea of ideas) {
    const choices = options(idea);
    const photo = choices.find(key => !used.includes(key))
      ?? choices.find(key => key !== used.at(-1)) ?? choices[0];
    used.push(photo);
  }
  return used.map(key => "/images/notturna/" + key + ".webp");
}
