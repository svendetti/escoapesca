// GeoNames IT, CC BY 4.0. Lazio only, rounded to hundredths of a degree.
import centres from "./lazioCentres.json";
import { findCoastalZone } from "./lazioCoastalZones";
import type { CatalogItem, FishingTripDiscovery, ProfileValues } from "../types/domain";

export type Preferences = Pick<
  ProfileValues,
  | "displayName"
  | "municipalityName"
  | "provinceCode"
  | "skillLevel"
  | "waterType"
  | "travelRadiusKm"
  | "techniqueIds"
>;
type Centre = { name: string; lat: number; lon: number };
const normalize = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const index = new Map<string, Centre>();
for (const [province, name, lat, lon] of centres) {
  index.set(province + normalize(String(name)), { name: String(name), lat: Number(lat), lon: Number(lon) });
}

export function centre(province: string, zone: string) {
  const direct = (name: string) => index.get(province + normalize(name));
  const coastal = findCoastalZone(zone);
  if (coastal && coastal.provinceCode !== province) return undefined;
  const name = zone.replace(/^lago (di )?/i, "");
  return direct(zone) ?? direct(name) ?? (coastal && direct(coastal.municipality)) ?? undefined;
}

export function distanceKm(from?: Centre, to?: Centre) {
  if (!from || !to) return undefined;
  const rad = Math.PI / 180;
  const h =
    Math.sin(((to.lat - from.lat) * rad) / 2) ** 2 +
    Math.cos(from.lat * rad) * Math.cos(to.lat * rad) * Math.sin(((to.lon - from.lon) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
export function distanceLabel(km?: number) {
  return km === undefined ? "" : km < 1 ? "Stessa zona" : "≈ " + Math.round(km) + " km";
}

export function rankedTrips(trips: FishingTripDiscovery[], profile?: Preferences, sort = true, catalog: CatalogItem[] = []) {
  const favorites = new Set(catalog.filter(item => profile?.techniqueIds.includes(item.id)).map(item => item.label));
  const origin = profile && centre(profile.provinceCode, profile.municipalityName);
  const rows = trips.map((trip) => {
    const km = distanceKm(origin, centre(trip.provinceCode, trip.publicZone));
    const favorite = !!profile?.techniqueIds.includes(trip.techniqueId) ||
      (favorites.size > 0 && trip.techniqueName.split(", ").some(name => favorites.has(name)));
    const beginner = ["any", "beginner"].includes(trip.recommendedLevel);
    const score = !profile
      ? 0
      : (favorite ? 5 : 0) +
        (profile.waterType === trip.waterType ? 3 : 0) +
        (profile.skillLevel === trip.recommendedLevel || trip.recommendedLevel === "any" ? 1 : 0) +
        (km !== undefined && km <= Number(profile.travelRadiusKm || 25)
          ? 4
          : trip.provinceCode === profile.provinceCode
            ? 2
            : 0);
    return { trip, km, favorite, beginner, score };
  });
  return sort && profile
    ? rows.sort((a, b) => b.score - a.score || (a.km ?? Infinity) - (b.km ?? Infinity))
    : rows;
}

export function localDay(offset = 0, now = new Date()) {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
export function quickDays(now = new Date()) {
  return [
    { label: "Oggi", date: localDay(0, now), weekend: false },
    { label: "Domani", date: localDay(1, now), weekend: false },
    { label: "Weekend", date: localDay(now.getDay() === 0 ? -1 : 6 - now.getDay(), now), weekend: true },
  ];
}

export type DiscoverySort = "popular" | "stars" | "smart" | "date";

export function sortDiscovery(
  rows: ReturnType<typeof rankedTrips>, sort: DiscoverySort, growth: Map<string, number>,
) {
  // Stable sorting preserves the previous date or affinity order for ties.
  return rows.sort(({ trip: a }, { trip: b }) => {
    const promotion = Number(!!growth.get(b.id)) - Number(!!growth.get(a.id));
    if (promotion || sort === "smart" || sort === "date") return promotion;
    const people = b.participantCount - a.participantCount;
    const stars = (b.organizerStars ?? 0) - (a.organizerStars ?? 0);
    return sort === "stars" ? stars || people : people || stars;
  });
}
