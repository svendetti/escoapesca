// GeoNames IT, CC BY 4.0. Lazio only, rounded to hundredths of a degree.
import centres from "./lazioCentres.json";

export type Centre = { name: string; lat: number; lon: number };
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

export function townCentre(province: string, name: string) {
  return index.get(province + normalize(name));
}
