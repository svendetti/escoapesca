type Variable =
  | "temperature_2m"
  | "wind_speed_10m"
  | "wind_gusts_10m"
  | "weather_code"
  | "wind_direction_10m"
  | "precipitation_probability"
  | "wave_height"
  | "sea_level_height_msl";
type Hourly = { time: string[] } & Partial<Record<Variable, (number | null)[]>>;
export type WeatherData = { hourly: Hourly; daily?: { time: string[]; sunrise: string[]; sunset: string[] } };
type Report = { weather: WeatherData; sea?: WeatherData };
const forecastLifetime = 900000;
const cache = new Map<string, { until: number; request: Promise<Report> }>();
const weatherUrl = "https://api.open-meteo.com/v1/forecast";
const seaUrl = "https://marine-api.open-meteo.com/v1/marine";

async function fetchData(url: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    if (!response.ok) throw new Error("forecast");
    const data = await response.json();
    if (!Array.isArray(data?.hourly?.time)) throw new Error("forecast");
    return data as WeatherData;
  } finally {
    clearTimeout(timer);
  }
}

// Coordinates come only from the public, rounded gazetteer. No trip IDs or user input.
export function forecast(zone: { lat: number; lon: number }, marine: boolean) {
  const params = new URLSearchParams({
    latitude: String(zone.lat),
    longitude: String(zone.lon),
    timezone: "Europe/Rome",
    forecast_days: "7",
  });
  const key = params.toString() + marine;
  const entry = cache.get(key);
  if (entry && entry.until > Date.now()) return entry.request;
  const request = Promise.all([
    fetchData(
      weatherUrl +
        "?" +
        params +
        "&hourly=temperature_2m,precipitation_probability,wind_speed_10m,wind_direction_10m,wind_gusts_10m,weather_code&daily=sunrise,sunset",
    ),
    marine
      ? fetchData(seaUrl + "?" + params + "&hourly=wave_height,sea_level_height_msl").catch(() => undefined)
      : undefined,
  ])
    .then(([weather, sea]) => {
      if (marine && !sea) cache.delete(key);
      return { weather, sea };
    })
    .catch((error) => {
      cache.delete(key);
      throw error;
    });
  if (cache.size >= 20) cache.delete(cache.keys().next().value!);
  cache.set(key, { request, until: Date.now() + forecastLifetime });
  return request;
}

const italianHour = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Rome",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

export function romeHour(date: Date) {
  return italianHour.format(date).replace(" ", "T") + ":00";
}
export function conditions(report: Report, start: string, end: string) {
  const { hourly, daily } = report.weather;
  const i = hourly.time.indexOf(start);
  if (i < 0) return null;
  const day = daily?.time.indexOf(start.slice(0, 10)) ?? -1;
  const j = report.sea?.hourly.time.indexOf(start) ?? -1;
  const at = (hours: Hourly | undefined, field: Variable, n: number) => hours?.[field]?.[n] ?? null;
  const temp = at(hourly, "temperature_2m", i);
  const rain = at(hourly, "precipitation_probability", i);
  const wind = at(hourly, "wind_speed_10m", i);
  const degrees = at(hourly, "wind_direction_10m", i);
  const direction =
    degrees === null ? "" : ["N", "NE", "E", "SE", "S", "SO", "O", "NO"][Math.round(degrees / 45) % 8];
  const wave = at(report.sea?.hourly, "wave_height", j);
  const level = at(report.sea?.hourly, "sea_level_height_msl", j);
  const change = new Set<string>();
  const attention = new Set<string>();
  for (let k = 0; k <= 6 && hourly.time[i + k] <= end; k++) {
    const code = at(hourly, "weather_code", i + k);
    const gust = at(hourly, "wind_gusts_10m", i + k);
    const laterRain = at(hourly, "precipitation_probability", i + k);
    const laterWind = at(hourly, "wind_speed_10m", i + k);
    const seaIndex = report.sea?.hourly.time.indexOf(hourly.time[i + k]) ?? -1;
    const laterWave = at(report.sea?.hourly, "wave_height", seaIndex);
    // Informational highlights only, never used to rank or exclude suggestions.
    if (code === 95 || code === 96 || code === 99) attention.add("temporali");
    if (code === 45 || code === 48) attention.add("nebbia");
    if (code === 65 || code === 82) attention.add("pioggia intensa");
    if (gust !== null && gust > 32) attention.add("raffiche oltre 32 km/h");
    if (laterWind !== null && laterWind > 20) attention.add("vento oltre 20 km/h");
    if (laterWave !== null && laterWave > 0.8) attention.add("onde oltre 0,8 m");
    if (rain !== null && laterRain !== null && laterRain >= rain + 30) change.add("probabilità di pioggia");
    if (wind !== null && laterWind !== null && laterWind >= wind + 12) change.add("vento");
    if (wave !== null && laterWave !== null && laterWave >= wave + 0.5) change.add("onde");
  }
  return {
    temp,
    gust: at(hourly, "wind_gusts_10m", i),
    attention: [...attention],
    rain,
    wind,
    direction,
    wave,
    level,
    change: [...change],
    sunrise: daily?.sunrise?.[day]?.slice(-5),
    sunset: daily?.sunset?.[day]?.slice(-5),
  };
}
