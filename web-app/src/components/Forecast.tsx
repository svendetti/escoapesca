import { useState } from "react";
import { conditions, forecast, romeHour } from "../lib/forecast";
import { centre } from "../lib/locality";

type Zone = {
  provinceCode: string;
  publicZone: string;
  waterType: string;
  startsAt: string;
  endsAt: string;
  status: string;
};
const value = (n: number | null, unit: string, digits = 0) =>
  n === null ? "—" : n.toLocaleString("it-IT", { maximumFractionDigits: digits }) + unit;

export function Forecast({ trip }: { trip: Zone }) {
  const [report, setReport] = useState<ReturnType<typeof conditions>>(null);
  const [status, setStatus] = useState("");
  const area = centre(trip.provinceCode, trip.publicZone);
  const marine = trip.waterType === "sea";
  if (
    !area ||
    ["cancelled", "draft", "completed"].includes(trip.status) ||
    Date.parse(trip.endsAt) <= Date.now()
  )
    return null;
  const at = romeHour(new Date(Math.max(Date.parse(trip.startsAt), Date.now())));
  const distant = Date.parse(trip.startsAt) - Date.now() >= 7 * 86400000;
  async function load() {
    if (!area || distant) return;
    setStatus("Caricamento…");
    try {
      const reading = conditions(await forecast(area, marine), at, romeHour(new Date(trip.endsAt)));
      setReport(reading);
      setStatus(reading ? "" : "Dati non ancora disponibili per questa data.");
    } catch {
      setStatus("Meteo non disponibile. Riapri per riprovare.");
    }
  }
  return (
    <details
      className="lake-panel"
      onToggle={(e) => {
        if (e.currentTarget.open) void load();
      }}
    >
      <summary>
        {marine ? "Meteo e mare" : "Meteo"} · {area.name}
      </summary>
      {distant ? (
        <p>Previsioni disponibili nella settimana dell’uscita.</p>
      ) : (
        <>
          <small role="status">{status}</small>
          {report && !status && (
            <>
              <p>
                Previsione di zona · {at.slice(8, 10)}/{at.slice(5, 7)} alle {at.slice(-5)}
              </p>
              <dl className="weather-grid">
                <div>
                  <dt>Temperatura</dt>
                  <dd>{value(report.temp, " °C")}</dd>
                </div>
                <div>
                  <dt>Pioggia</dt>
                  <dd>{value(report.rain, "%")}</dd>
                </div>
                <div>
                  <dt>Vento</dt>
                  <dd>
                    {value(report.wind, " km/h")} {report.direction}
                  </dd>
                </div>
                <div>
                  <dt>Alba / tramonto</dt>
                  <dd>
                    {report.sunrise ?? "—"} / {report.sunset ?? "—"}
                  </dd>
                </div>
                {marine && (
                  <>
                    <div>
                      <dt>Onde</dt>
                      <dd>{value(report.wave, " m", 2)}</dd>
                    </div>
                    <div>
                      <dt>Livello del mare</dt>
                      <dd>{value(report.level, " m", 2)}</dd>
                    </div>
                  </>
                )}
              </dl>
              {report.change.length > 0 && (
                <p className="trend-note">
                  Possibile peggioramento entro sei ore. In aumento {report.change.join(", ")}.
                </p>
              )}
              {marine && (
                <p>
                  Il livello rispetto al mare medio include la marea e altri effetti. Stime costiere inadatte
                  alla navigazione.
                </p>
              )}
            </>
          )}
        </>
      )}
      <small>
        Stime indicative di{" "}
        <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
          Open-Meteo
        </a>
        . Verifica i bollettini ufficiali prima di partire.
      </small>
    </details>
  );
}
