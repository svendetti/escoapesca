import { townCentre, type Centre } from "./lazioTownCentres";
import { findCoastalZone } from "./lazioCoastalZones";
import { ideaAreas } from "./ideaAreas";
import { findFreshwaterZone } from "./lazioFreshwaterZones";
import type { CatalogItem, FishingTripDiscovery, ProfileValues, TripDiscoveryFilters } from "../types/domain";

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

export function centre(province: string, zone: string) {
  const inland = findFreshwaterZone(zone);
  if (inland) return inland.provinceCode === province ? inland.point : undefined;
  const known = ideaAreas.find(area => area.provinceCode === province && area.name === zone);
  if (known) return { name: known.name, lat: known.lat, lon: known.lon };
  const direct = (name: string) => townCentre(province, name);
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

export function discoveryCount(trips: number, ideas: number) {
  return [
    trips && (trips === 1 ? "1 uscita" : trips + " uscite"),
    ideas && (ideas === 1 ? "1 occasione" : ideas + " occasioni"),
  ].filter(Boolean).join(" · ");
}

export function ideaPeriod({ date, weekend }: Pick<TripDiscoveryFilters, "date" | "weekend">, now = new Date()) {
  if (!date) return "Prossimi 7 giorni";
  const day = quickDays(now).find(d => d.date === date && d.weekend === Boolean(weekend));
  if (day) return weekend ? "Questo weekend" : day.label;
  const formatted = date.split("-").reverse().join("/");
  return weekend ? "Weekend del " + formatted : formatted;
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
