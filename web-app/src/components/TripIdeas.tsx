import { useEffect, useLayoutEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Forecast } from "./Forecast";
import { distanceLabel, ideaPeriod, type Preferences } from "../lib/locality";
import { loadFishingTechniques } from "../lib/trips";
import { loadAvailableTimes } from "../lib/profile";
import { availableDays, bestIdeas, IDEA_COUNT, ideasForArea, nearbyAreas, type TripIdea } from "../lib/tripIdeas";
import type { CatalogItem, TripDiscoveryFilters } from "../types/domain";
import { ideaCovers } from "../lib/ideaCovers";
import "./tripIdeas.css";

type Props = {
  userId: string;
  profile?: Preferences;
  home?: boolean;
  catalog?: CatalogItem[];
  filters: TripDiscoveryFilters;
  radius: number;
  favoritesOnly?: boolean;
  onCountChange?: (count: number) => void;
  remember?: () => void;
};

const dateFormat = new Intl.DateTimeFormat("it-IT", {
  weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Rome",
});
export function TripIdeas({ userId, profile, catalog, filters, radius, favoritesOnly, onCountChange, remember, home = false }: Props) {
  const [results, setResults] = useState<TripIdea[]>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [hidden, setHidden] = useState<string[]>([]);
  const [retry, setRetry] = useState(false);
  const [request, setRequest] = useState(0);
  const ready = Boolean(profile?.techniqueIds.length && profile.travelRadiusKm && profile.waterType);
  const search = () => setRequest(value => value + 1);
  useEffect(() => {
    if (!results.length) return;
    const until = Math.min(...results.map(row => row.seed.startsAt));
    const expire = () => {
      const now = Date.now();
      if (now < until) return;
      const remaining = results.filter(row => row.seed.startsAt > now);
      setResults(remaining);
      if (!remaining.length) {
        setRetry(true);
        setMessage("Aggiorna i suggerimenti per trovare nuove idee.");
      }
    };
    const timer = setTimeout(expire, Math.max(0, until - Date.now()));
    document.addEventListener("visibilitychange", expire);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", expire);
    };
  }, [results]);

  useEffect(() => {
    if (!ready || !profile) return;
    let active = true;
    void (async () => {
      setRetry(false);
      setResults([]);
      setHidden([]);
      setMessage("");
      setLoading(true);
      try {
        const techniques = catalog ?? await loadFishingTechniques();
        if (!active) return;
        if (favoritesOnly && filters.techniqueId && !profile.techniqueIds.includes(filters.techniqueId)) {
          setMessage("La tecnica selezionata non è tra le tue preferite. Disattiva «Le mie tecniche» per includerla.");
          return;
        }
        const nearby = nearbyAreas(profile, techniques, filters, radius, IDEA_COUNT);
        if (!nearby.length) {
          setMessage(home ? "Nessuna zona da riva compatibile con le tue tecniche nel raggio scelto." : "Nessuna zona da riva compatibile. Controlla i filtri, le tecniche preferite e il raggio nel profilo.");
          return;
        }
        const slots = await loadAvailableTimes(userId);
        if (!active) return;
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
        if (active) {
          setRetry(true);
          setMessage("Non riesco a caricare le idee. Riprova tra poco.");
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [request, ready, home, favoritesOnly, profile, catalog, filters, radius, userId]);

  const visible = bestIdeas(results.filter(i => !hidden.includes(i.area.basin)), IDEA_COUNT, true);
  useLayoutEffect(() => {
    onCountChange?.(visible.length);
    return () => onCountChange?.(0);
  }, [onCountChange, visible.length]);
  const photos = ideaCovers(visible);
  const note = <p className="ideas-note">Prima di partire consulta il regolamento della zona e le <a target="_blank" rel="noreferrer"
    href="https://www.regione.lazio.it/protezione-civile/bollettini-allertamenti">allerte del Lazio</a>.
    Le allerte non sono verificate automaticamente.</p>;
  return (
    <section className="outing-ideas home-section home-ideas" aria-labelledby="ideas-heading">
      <div className="home-section-heading">
        <div>
          <div className="eyebrow">Da riva · {ideaPeriod(filters)}</div>
          <h2 id="ideas-heading">Occasioni per te</h2>
        </div>
        {home && <Link to="/trova-uscita">Esplora</Link>}
      </div>
      <div role="status">
        {!ready && <p>Scegli tecniche, tipo di acqua e raggio nel <Link to="/profilo">profilo</Link> per ricevere idee vicino a te.</p>}
        {loading && <p>Cerco un’idea nella tua zona…</p>}
        {retry && <button className="link-button" type="button" onClick={search}>Riprova</button>}
        {message && <p>{message} {!retry && <Link to="/profilo">Vedi preferenze</Link>}</p>}
        {results.length > 0 && !visible.length && <p>Hai nascosto tutte le idee. <button className="link-button" type="button" onClick={() => setHidden([])}>Mostra di nuovo</button></p>}
      </div>
      {visible.length > 0 && <>
        <div className="ideas-list">
          {visible.map(({ area, seed, technique, km, startTime, endTime }, index) =>
            <article key={area.name + seed.startsAt} className="idea-card">
              <div className="trip-cover">
                <img alt="" src={photos[index]} loading="lazy" decoding="async" />
              </div>
              <div className="idea-info">
                <small>Idea · {area.water === "sea" ? "Mare" : "Acqua dolce"} · {distanceLabel(km)}</small>
                <h3>{technique.label} · {area.name.replace(/(\S+) · \1$/, "$1")} ({area.provinceCode})</h3>
                <strong>{dateFormat.format(seed.startsAt)} · {startTime}–{endTime}</strong>
                <Link onClick={remember} className="button button-primary" to="/crea-uscita" state={{ idea: seed, owner: userId }}>
                  Proponi questa uscita
                </Link>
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
                  <p>{filters.techniqueId ? "La tecnica che hai selezionato" : "Una delle tue tecniche preferite"}, entro il raggio scelto e nelle tue disponibilità.
                    Distanza indicativa in linea d’aria. Il meteo non influisce sulla scelta.</p>
                  {area.water === "freshwater" && <p>La zona è indicativa. Verifica le specie presenti e i periodi di pesca consentiti.</p>}
                </details>
                {!home && (
                  <button className="link-button" type="button" onClick={() => setHidden(old => [...old, area.basin])}>
                    Non mi interessa
                  </button>
                )}
              </div>
            </article>)}
        </div>
      </>}
      {visible.length > 0 && note}
      {visible.length > 0 && <p className="ideas-source">Solo aprendo il meteo invii a <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> le
        coordinate indicative della zona scelta. Località da <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a>.</p>}
    </section>
  );
}
