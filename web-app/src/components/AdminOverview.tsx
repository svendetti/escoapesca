import { useState } from "react";
import type { ControlData, DeliveryHealth, WeeklyActivity } from "../lib/admin";

const date = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "short", timeZone: "Europe/Rome" });
const shortDate = new Intl.DateTimeFormat("it-IT", { day: "2-digit", month: "2-digit", timeZone: "Europe/Rome" });
const number = new Intl.NumberFormat("it-IT");

function GrowthChart({ weekly }: { weekly: WeeklyActivity[] }) {
  const [picked, setPicked] = useState<number | null>(null);
  const index = picked ?? weekly.length - 1;
  const point = weekly[index];
  if (!point) return <p>Serie storica non disponibile.</p>;
  const peak = Math.max(4, ...weekly.map(w => Math.max(w.registered, w.active)));
  const unit = 10 ** Math.floor(Math.log10(peak / 4));
  const step = Math.max(1, Math.ceil(peak / 4 / Math.max(1, unit / 2)) * Math.max(1, unit / 2));
  const pos = (i: number) => i * 100 / Math.max(weekly.length - 1, 1);
  const y = (value: number) => 100 - value * 100 / (step * 4);
  const series = ["registered", "active"] as const;
  const points = (key: typeof series[number]) => weekly.map((w, i) => pos(i) + "," + y(w[key])).join(" ");
  return (
    <section className="control-panel growth-panel">
      <h2>Crescita della community</h2>
      <div className="growth-readout" aria-live="polite">
        <time dateTime={point.until}>Al {date.format(new Date(point.until))}</time>
        <span className="registered">{number.format(point.registered)} iscritti</span>
        <span className="active">{number.format(point.active)} attivi</span>
      </div>
      <div className="growth-chart">
        {[0, 1, 2, 3, 4].map(tick => (
          <span key={tick} className="growth-gridline" style={{ bottom: tick * 25 + "%" }}>
            <small>{number.format(step * tick)}</small>
          </span>
        ))}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id="growth-fill" x2="0" y2="1">
            <stop stopColor="#5d9fff" stopOpacity=".23" />
            <stop offset="1" stopColor="#5d9fff" stopOpacity="0" />
          </linearGradient></defs>
          <polygon fill="url(#growth-fill)" points={"0,100 " + points("registered") + " 100,100"} />
          {series.map(key => <polyline key={key} className={key} points={points(key)} fill="none"
            stroke="currentColor" strokeLinejoin="round" strokeWidth="2.4" vectorEffect="non-scaling-stroke" />)}
        </svg>
        {weekly.map((w, i) => (
          <button type="button" className="growth-week" key={i} style={{ left: pos(i) + "%" }}
            aria-pressed={i === index} aria-label={date.format(new Date(w.until)) + ", " + w.registered + " iscritti e " + w.active + " attivi"}
            onClick={() => setPicked(i)} onFocus={() => setPicked(i)} onPointerEnter={() => setPicked(i)}>
            {series.map(key => <span key={key} className={key} style={{ top: y(w[key]) + "%" }} />)}
            <small>{shortDate.format(new Date(w.until))}</small>
          </button>
        ))}
      </div>
      <details className="growth-info">
        <summary>Come calcoliamo gli attivi</summary>
        <p>Ogni punto conta gli iscritti fino a quella data e chi nei 7 giorni precedenti si è registrato, ha gestito un’uscita, inviato una richiesta, scritto in chat o lasciato un feedback. Le sole visite non contano.</p>
      </details>
    </section>
  );
}

function delivery(data?: DeliveryHealth) {
  if (!data) return ["unknown", "Non verificato"];
  if (!data.enabled) return ["warning", "Automazione sospesa"];
  if (data.late || data.failed) return ["warning", [
    data.late ? data.late + " in ritardo" : "",
    data.failed ? data.failed + " errori" : "",
  ].filter(Boolean).join(" · ")];
  return data.sent ? ["ok", data.sent + " invii riusciti"] : ["unknown", "Nessun invio"];
}

export function AdminOverview({ data }: { data: ControlData }) {
  const services = [
    ["Applicazione web", "ok", "Caricata"],
    ["Database Supabase", "ok", "Risponde"],
    ["Worker notifiche", ...delivery(data.health?.push)],
    ["Servizio email", ...delivery(data.health?.email)],
    ["Autenticazione", "ok", "Sessione valida"],
  ];
  return (
    <div className="control-panels">
      <GrowthChart weekly={data.weekly} />
      <section className="control-panel service-panel">
        <h2>Monitoraggio infrastruttura</h2>
        <dl>{services.map(([name, status, detail]) => (
          <div key={name}><dt>{name}</dt><dd className={status}>{detail}</dd></div>
        ))}</dl>
        <small>Invii ed errori nelle ultime 24 ore. Ritardo oltre 10 minuti.</small>
      </section>
    </div>
  );
}
