import { afterEach, expect, it, vi } from "vitest";
import { conditions, forecast, romeHour } from "./forecast";

const time = ["2026-12-16T08:00", "2026-12-16T09:00", "2026-12-16T10:00"];
const weather = {
  hourly: {
    time,
    temperature_2m: [0],
    precipitation_probability: [0, 40, 50],
    wind_speed_10m: [10, 13, 28],
    wind_direction_10m: [359],
  },
};
afterEach(() => vi.unstubAllGlobals());

it("usa l’ora italiana anche con ora legale", () => {
  expect(romeHour(new Date("2026-12-16T07:25:00Z"))).toBe(time[0]);
  expect(romeHour(new Date("2026-06-16T07:25:00Z"))).toBe("2026-06-16T09:00");
});
it("separa valori nulli, zero e peggioramenti durante l’uscita", () => {
  expect(conditions({ weather }, time[0], time[1])).toMatchObject({
    temp: 0,
    rain: 0,
    wave: null,
    direction: "N",
    change: ["probabilità di pioggia"],
  });
  const sea = { hourly: { time, wave_height: [0.6, 0.7, 1.3], sea_level_height_msl: [-0.1] } };
  expect(conditions({ weather, sea }, time[0], time[2])).toMatchObject({
    level: -0.1,
    change: ["probabilità di pioggia", "vento", "onde"],
  });
  expect(conditions({ weather }, "unknown", time[1])).toBeNull();
});
it("riutilizza la richiesta e non invia identificatori, testo, referrer o dati privati", async () => {
  const mocked = vi.fn().mockResolvedValue({ ok: true, json: async () => weather });
  vi.stubGlobal("fetch", mocked);
  const zone = { lat: 41.76, lon: 12.3, publicZone: "zona riservata", exactLat: 41.712345, id: "segreto" };
  await Promise.all([forecast(zone, false), forecast(zone, false)]);
  expect(mocked).toHaveBeenCalledTimes(1);
  const [url, options] = mocked.mock.calls[0];
  expect(url).not.toMatch(/zona|segreto|712345/);
  expect(options).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer" });
});
