import { EMPTY_TRIP, type CatalogItem, type TripDiscoveryFilters, type TripValues } from "../types/domain";
import { romeHour } from "./forecast";
import { ideaAreas, type IdeaArea } from "./ideaAreas";
import { canSuggestTechnique } from "./ideaEnvironments";
import { findFreshwaterZone, searchFreshwaterZones } from "./lazioFreshwaterZones";
import { centre, distanceKm, type Preferences } from "./locality";
import { automaticTripTitle } from "./tripExperience";

const hour = 3600000;
const clock = (h: number) => String(h).padStart(2, "0") + ":00";
type Candidate = {
  area: IdeaArea;
  km: number;
  radius: number;
  techniques: CatalogItem[];
};

export function nearbyAreas(profile: Preferences, catalog: CatalogItem[], filters: TripDiscoveryFilters, radius: number, maxAreas = 4) {
  const origin = centre(profile.provinceCode, profile.municipalityName);
  const limit = Math.min(Number(profile.travelRadiusKm), radius || Infinity);
  const selectedTechniques = catalog.filter(t => filters.techniqueId
    ? filters.techniqueId === t.id : profile.techniqueIds.includes(t.id));
  const water = filters.waterType || profile.waterType;
  const candidates: Candidate[] = [];
  const query = filters.zone.trim().toLowerCase();
  const inlandMatches = query ? new Set(searchFreshwaterZones(query, filters.provinceCode).map(z => z.value)) : null;
  for (const area of ideaAreas) {
    if (water !== "both" && water !== area.water) continue;
    if (filters.provinceCode && filters.provinceCode !== area.provinceCode) continue;
    if (inlandMatches && (area.water === "sea" ? !area.name.toLowerCase().includes(query) : !inlandMatches.has(area.name))) continue;
    const km = distanceKm(origin, area);
    if (km === undefined || !limit || km > limit) continue;
    const techniques = selectedTechniques.filter(t => canSuggestTechnique(t.slug, area.environment));
    if (techniques.length) candidates.push({ area, techniques, km, radius: limit });
  }
  // Keep the nearest stretch of each water body. Prefer distinct environments in the shortlist.
  const exact = findFreshwaterZone(query)?.value;
  const sorted = candidates.sort((a, b) =>
    Number(b.area.name === exact) - Number(a.area.name === exact) || a.km - b.km);
  const selected: Candidate[] = [];
  const alternatives: Candidate[] = [];
  const basins = new Set<string>();
  for (const item of sorted) {
    if (basins.has(item.area.basin)) continue;
    basins.add(item.area.basin);
    if (selected.some(s => s.area.environment === item.area.environment)) alternatives.push(item);
    else selected.push(item);
  }
  return [...selected, ...alternatives].slice(0, maxAreas);
}

export function availableDays(now: number, slots: string[], filters: TripDiscoveryFilters) {
  const first = firstDay(now);
  const dates = Array.from({ length: 7 }, (_, i) => new Date(first + i * 24 * hour).toISOString().slice(0, 10));
  return dates.filter(date => {
    const day = Date.parse(date + "T00:00Z");
    if (filters.date && filters.date !== date &&
      !(filters.weekend && day === Date.parse(filters.date + "T00:00Z") + 86400000)) return false;
    const weekend = [0, 6].includes(new Date(day).getUTCDay());
    return !slots.includes(weekend ? "weekdays" : "weekend") || slots.includes(weekend ? "weekend" : "weekdays");
  });
}

// Work with calendar dates in Rome, including today, even across a DST change.
function firstDay(now: number) {
  return Date.parse(romeHour(new Date(now)).slice(0, 10) + "T00:00Z");
}

const windows = [
  { slot: "morning", start: 8 },
  { slot: "afternoon", start: 13 },
  { slot: "evening-night", start: 19 },
];

export type IdeaSeed = { zone: string; techniqueId: number; startsAt: number };
export type TripIdea = {
  seed: IdeaSeed;
  technique: CatalogItem;
  area: IdeaArea;
  km: number;
  date: string;
  startTime: string;
  endTime: string;
  score: number;
};

export function ideasForArea(candidate: Candidate, days: string[], slots: string[], now: number) {
  const { area, techniques, km, radius } = candidate;
  const ideas: TripIdea[] = [];
  const specific = windows.some(t => slots.includes(t.slot));
  const lastDay = firstDay(now) + 6 * 24 * hour;
  for (const date of days) {
    if (Date.parse(date + "T00:00Z") > lastDay) continue;
    for (const { start, slot } of windows) {
      if (specific ? !slots.includes(slot) : slot === "evening-night") continue;
      if (area.water === "freshwater" && slot === "evening-night") continue;
      const startTime = clock(start);
      const local = date + "T" + startTime;
      const startsAt = [1, 2].map(offset => Date.parse(local + "Z") - offset * hour)
        .find(ms => romeHour(new Date(ms)) === local);
      if (!startsAt || startsAt < now + 2 * hour) continue;
      for (const technique of techniques) {
        const score = 20 * (1 - km / radius);
        const seed = { zone: area.name, techniqueId: technique.id, startsAt };
        ideas.push({ seed, technique, area, km, date, startTime, endTime: clock(start + 3), score });
      }
    }
  }
  return ideas;
}

export const IDEA_COUNT = 5;

export function bestIdeas(ideas: TripIdea[], limit: number, allowOtherDates = false) {
  const result: TripIdea[] = [];
  // Prefer different techniques and times when two ideas score almost equally.
  const rank = (idea: TripIdea) => idea.score
    - (result.some(r => r.technique.id === idea.technique.id) ? 3 : 0)
    - (result.some(r => r.seed.startsAt === idea.seed.startsAt) ? 2 : 0);
  while (result.length < limit) {
    const distinct = ideas.filter(i => !result.some(r => r.area.basin === i.area.basin));
    // We can offer another day at the same location once every basin has been shown.
    const pool = distinct.length || !allowOtherDates ? distinct : ideas.filter(i =>
      !result.some(r => r.area.basin === i.area.basin && r.date === i.date));
    const [next] = pool
      .sort((a, b) => rank(b) - rank(a) || a.seed.startsAt - b.seed.startsAt);
    if (!next) break;
    result.push(next);
  }
  return result;
}

export function ideaDraft(seed: IdeaSeed, catalog: CatalogItem[], now: number): TripValues | null {
  const area = ideaAreas.find(item => item.name === seed.zone);
  const technique = catalog.find(t => t.id === seed.techniqueId);
  if (!area || !technique || !canSuggestTechnique(technique.slug, area.environment) ||
      !Number.isFinite(seed.startsAt) || seed.startsAt <= now || seed.startsAt > now + 7 * 24 * hour + hour) return null;
  const [date, startTime] = romeHour(new Date(seed.startsAt)).split("T");
  const start = Number(startTime.slice(0, 2));
  if (Date.parse(date + "T00:00Z") > firstDay(now) + 6 * 24 * hour ||
      !windows.some(t => t.start === start && (t.slot !== "evening-night" || area.water === "sea")) ||
      seed.startsAt % hour !== 0) return null;
  return {
    ...EMPTY_TRIP, techniqueId: technique.id, waterType: area.water, publicZone: area.name,
    provinceCode: area.provinceCode, title: automaticTripTitle(technique.label, area.name),
    date, startTime, endMode: "same_day", endTime: clock(start + 3),
    maxParticipants: 3, tripType: "protected",
  };
}
