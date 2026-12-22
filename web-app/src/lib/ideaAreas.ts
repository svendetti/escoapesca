import { LAZIO_FRESHWATER_ZONES } from "./lazioFreshwaterZones";
import { waterForEnvironment, type IdeaEnvironment } from "./ideaEnvironments";

// Public areas, never meeting points. GeoNames IT (CC BY 4.0), rounded to 0.01°.
function area(provinceCode: string, name: string, lat: number, lon: number, environment: IdeaEnvironment, basin = name) {
  return { provinceCode, name, lat, lon, environment, water: waterForEnvironment(environment), basin };
}

export const ideaAreas = [
  area("VT", "Marina di Montalto", 42.33, 11.59, "sea"),
  area("VT", "Lido di Tarquinia", 42.22, 11.71, "sea"),
  area("RM", "Civitavecchia", 42.09, 11.80, "sea"),
  area("RM", "Santa Marinella", 42.03, 11.85, "sea"),
  area("RM", "Santa Severa", 42.02, 11.95, "sea"),
  area("RM", "Campo di Mare", 41.97, 12.04, "sea"),
  area("RM", "Ladispoli", 41.95, 12.07, "sea"),
  area("RM", "Passoscuro", 41.90, 12.16, "sea"),
  area("RM", "Maccarese", 41.88, 12.22, "sea"),
  area("RM", "Fregene", 41.85, 12.20, "sea"),
  area("RM", "Focene", 41.81, 12.21, "sea"),
  area("RM", "Fiumicino", 41.77, 12.24, "sea"),
  area("RM", "Ostia", 41.73, 12.28, "sea"),
  area("RM", "Torvaianica", 41.62, 12.46, "sea"),
  area("RM", "Tor San Lorenzo", 41.55, 12.54, "sea"),
  area("RM", "Lido dei Pini", 41.54, 12.59, "sea"),
  area("RM", "Lavinio", 41.50, 12.59, "sea"),
  area("RM", "Anzio", 41.45, 12.62, "sea"),
  area("RM", "Nettuno", 41.46, 12.66, "sea"),
  area("LT", "Sabaudia", 41.27, 13.03, "sea"),
  area("LT", "San Felice Circeo", 41.24, 13.09, "sea"),
  area("LT", "Terracina", 41.29, 13.24, "sea"),
  area("LT", "Sperlonga", 41.26, 13.43, "sea"),
  area("LT", "Gaeta", 41.21, 13.57, "sea"),
  area("LT", "Formia", 41.26, 13.61, "sea"),
  area("LT", "Scauri", 41.26, 13.70, "sea"),
  ...LAZIO_FRESHWATER_ZONES.flatMap(zone => zone.point
    ? [area(zone.provinceCode, zone.value, zone.point.lat, zone.point.lon, zone.environment, zone.name)]
    : []),
];
export type IdeaArea = (typeof ideaAreas)[number];
