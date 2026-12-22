import type { TripWaterType } from "../types/domain";

export type IdeaEnvironment = "sea" | "lake" | "river" | "stream";

export function waterForEnvironment(environment: IdeaEnvironment): TripWaterType {
  return environment === "sea" ? "sea" : "freshwater";
}

// Editorial matching for shore suggestions only. Manual trips use the full catalog.
// Keys are stable catalog slugs, independent of region, translated labels and database IDs.
const all = ["sea", "lake", "river", "stream"] as const;
const stillAndRiver = ["lake", "river"] as const;
const seaLakeRiver = ["sea", "lake", "river"] as const;
const seaOnly = ["sea"] as const;
const manualOnly = [] as const;

export const ideaEnvironments = new Map<string, readonly IdeaEnvironment[]>([
  ["surfcasting", seaOnly],
  ["spinning", all],
  ["bolognese", seaLakeRiver],
  ["feeder", seaLakeRiver],
  ["carpfishing", stillAndRiver],
  ["ledgering", seaLakeRiver],
  ["trout-area", ["lake"]],
  ["fly-fishing", all],
  ["eging", seaOnly],
  ["bolentino", manualOnly],
  ["trolling", manualOnly],
  ["kayak-fishing", manualOnly],
  ["pole-fishing", seaLakeRiver],
  ["lake-trout", ["lake"]],
  ["stream-trout", ["stream"]],
  ["black-bass", stillAndRiver],
  ["boat-fishing", manualOnly],
  ["long-casting", manualOnly],
  ["big-game", manualOnly],
  ["shore-fishing", all],
  ["english-fishing", seaLakeRiver],
  ["bottom-fishing", seaLakeRiver],
  ["fixed-pole", seaLakeRiver],
  ["beach-ledgering", seaOnly],
  ["rock-fishing", seaOnly],
  ["light-rock-fishing", seaOnly],
  ["shore-jigging", seaOnly],
  ["vertical-jigging", manualOnly],
  ["drifting", manualOnly],
  ["live-bait", seaLakeRiver],
  ["bombarda", seaLakeRiver],
  ["sabiki", manualOnly],
  ["other", manualOnly],
]);

export function canSuggestTechnique(slug: string, environment: IdeaEnvironment) {
  return ideaEnvironments.get(slug)?.includes(environment) ?? false;
}
