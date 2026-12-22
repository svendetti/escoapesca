import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Forecast } from "./Forecast";
import { distanceLabel, type Preferences } from "../lib/locality";
import { loadAvailableTimes } from "../lib/profile";
import { availableDays, bestIdeas, ideasForArea, nearbyAreas, type TripIdea } from "../lib/tripIdeas";
import type { CatalogItem, TripDiscoveryFilters } from "../types/domain";
import { TripCover } from "./TripCover";
import "./tripIdeas.css";

type Props = {
  userId: string;
  profile?: Preferences;
  catalog: CatalogItem[];
  filters: TripDiscoveryFilters;
  radius: number;
  count: number;
  remember: () => void;
};

const dateFormat = new Intl.DateTimeFormat("it-IT", {
  weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Rome",
});
export function TripIdeas({ userId, profile, catalog, filters, radius, count, remember }: Props) {
  const [results, setResults] = useState<TripIdea[]>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [hidden, setHidden] = useState<string[]>([]);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    if (!results.length) return;
    const until = Math.min(...results.map(row => row.seed.startsAt));
    const expire = () => {
      const now = Date.now();
      if (now < until) return;
      const remaining = results.filter(row => row.seed.startsAt > now);
      setResults(remaining);
      if (!remaining.length) setMessage("Aggiorna i suggerimenti per trovare nuove idee.");
    };
    const timer = setTimeout(expire, Math.max(0, until - Date.now()));
    document.addEventListener("visibilitychange", expire);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", expire);
    };
  }, [results]);

  async function search() {
    if (!profile || loading) return;
    setResults([]);
    setHidden([]);
    setMessage("");
    setLoading(true);
    try {
      const nearby = nearbyAreas(profile, catalog, filters, radius);
      if (!nearby.length) {
        setMessage("Nessuna zona da riva compatibile. Controlla i filtri, le tecniche preferite e il raggio nel profilo.");
        return;
      }
      const slots = await loadAvailableTimes(userId);
      if (!mounted.current) return;
      if (!slots.some(slot => ["morning", "afternoon", "evening-night", "weekdays", "weekend"].includes(slot))) {
        setMessage("Scegli quando puoi pescare nel profilo.");
        return;
      }
      const now = Date.now();
      const days = availableDays(now, slots, filters);
      if (nearby.every(c => c.area.water === "freshwater") && slots.includes("evening-night") &&
        !slots.includes("morning") && !slots.includes("afternoon")) {
        setMessage("In acqua dolce suggeriamo solo uscite diurne. Nel profilo hai scelto la sera.");
        return;
      }
      if (!days.length) {
        setMessage("Nei prossimi 7 giorni non ci sono giorni compatibili con le tue disponibilità e i filtri.");
        return;
      }
      const suggestions = nearby.flatMap(candidate => ideasForArea(candidate, days, slots, now));
      if (!suggestions.length) {
        setMessage("Non ci sono più orari disponibili per queste date. Prova a cambiare i filtri.");
        return;
      }
      // TripForm uses device-local time, while forecasts use the Italian time zone.
      const local = suggestions.filter(s => Date.parse(s.date + "T" + s.startTime) === s.seed.startsAt);
      if (!local.length) setMessage("Per usare queste idee imposta il dispositivo sull’ora italiana.");
      setResults(local);
    } catch {
      setMessage("Non riesco a leggere le disponibilità. Riprova tra poco.");
    } finally {
      setLoading(false);
    }
  }

  const ready = profile?.techniqueIds.length && profile.travelRadiusKm && profile.waterType;
  const visible = bestIdeas(results.filter(i => !hidden.includes(i.area.basin)), count === 0 ? 3 : 2);
  return (
    <section className="outing-ideas" aria-labelledby="ideas-heading">
      <div className="ideas-intro">
        <div>
          <div className="eyebrow">Da riva · Prossimi 7 giorni</div>
          <h2 id="ideas-heading">Occasioni per te</h2>
          {!visible.length && <p>Hai voglia di andare a pesca? Cerca una zona vicina per una delle tue tecniche preferite.</p>}
        </div>
        {ready ? <button className="button button-secondary" type="button" disabled={loading} onClick={search}>
          {loading ? "Cerco idee…" : results.length ? "Aggiorna suggerimenti" : "Trova un’idea di pesca"}
        </button> : <Link className="button button-secondary" to="/profilo">Completa il profilo</Link>}
      </div>
      <div role="status">
        {message && <p>{message} <Link to="/profilo">Vedi preferenze</Link></p>}
        {results.length > 0 && !visible.length && <p>Hai nascosto tutte le idee. Puoi rivederle ripetendo la ricerca.</p>}
      </div>
      {visible.length > 0 && <>
        <p className="ideas-note">Prima di partire consulta il regolamento della zona e le <a target="_blank" rel="noreferrer"
          href="https://www.regione.lazio.it/protezione-civile/bollettini-allertamenti">allerte del Lazio</a>.
          Le allerte non sono verificate automaticamente.</p>
        <div className="ideas-list">
          {visible.map(({ area, seed, technique, km, startTime, endTime }) =>
            <article key={area.name + seed.startsAt} className="idea-card">
              {technique.slug === "stream-trout" ? (
                <div className="trip-cover">
                  <img alt="" src="/images/notturna/stream-trout-360.webp" loading="lazy" decoding="async" />
                </div>
              ) : <TripCover technique={technique.label} water={area.water}
                environment={technique.slug === "surfcasting" ? "beach" :
                  technique.slug === "spinning" && area.environment === "lake" ? "lake" :
                  technique.slug === "fly-fishing" && ["river", "stream"].includes(area.environment) ? "river" : undefined} />}
              <div className="idea-info">
                <small>Idea · {area.water === "sea" ? "Mare" : "Acqua dolce"} · {distanceLabel(km)}</small>
                <h3>{technique.label} · {area.name.replace(/(\S+) · \1$/, "$1")} ({area.provinceCode})</h3>
                <strong>{dateFormat.format(seed.startsAt)} · {startTime}–{endTime}</strong>
                {(area.environment === "river" || area.environment === "stream") && (
                  <p className="trend-note">Verifica livello, portata e accesso alle sponde prima di partire.</p>
                )}
                <Forecast compact trip={{
                  provinceCode: area.provinceCode, publicZone: area.name, waterType: area.water,
                  startsAt: new Date(seed.startsAt).toISOString(),
                  endsAt: new Date(seed.startsAt + 3 * 3600000).toISOString(), status: "idea",
                }} />
                <details>
                  <summary>Perché questa idea?</summary>
                  <p>Una delle tue tecniche preferite, entro il raggio scelto e nelle tue disponibilità.
                    Distanza indicativa in linea d’aria. Il meteo non influisce sulla scelta.</p>
                  {area.water === "freshwater" && <p>La zona è indicativa. Verifica le specie presenti e i periodi di pesca consentiti.</p>}
                </details>
                <Link className="button button-primary" to="/crea-uscita" state={{ idea: seed, owner: userId }} onClick={remember}>
                  Proponi questa uscita
                </Link>
                <button className="link-button" type="button" onClick={() => setHidden(old => [...old, area.basin])}>
                  Non mi interessa
                </button>
              </div>
            </article>)}
        </div>
      </>}
      <p className="ideas-source">Solo aprendo il meteo invii a <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> le
        coordinate indicative della zona scelta. Località da <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a>.</p>
    </section>
  );
}
