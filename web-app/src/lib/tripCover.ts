/** Only structured environment values may select a location-specific illustration. */
export type CoverEnvironment = "beach" | "lake" | "river";
export function tripCoverKey(technique: string, water: string, environment?: CoverEnvironment): string {
  const name = technique.trim().toLowerCase();
  if (name === "surfcasting" && water === "sea" && environment === "beach") return "surfcasting-mare-spiaggia";
  if (name === "spinning" && water === "freshwater" && environment === "lake") return "spinning-acqua-dolce-lago";
  if (["pesca a mosca", "mosca", "pesca_a_mosca"].includes(name) && water === "freshwater" && environment === "river") return "mosca-acqua-dolce-fiume";
  // Generic illustrations distinguish water types without reading the title or location.
  if (!environment && water === "sea") return "mare";
  if (!environment && water === "freshwater") return "acqua-dolce";
  return "acqua-generica";
}
