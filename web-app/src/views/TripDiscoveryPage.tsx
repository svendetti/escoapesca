import { TechniqueOptions } from "../components/TechniqueOptions";
import { TripIdeas } from "../components/TripIdeas";
import { type FormEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { TripCover } from "../components/TripCover";
import { UiIcon } from "../components/UiIcon";
import { community } from "../lib/community";
import { centre, distanceLabel, quickDays, rankedTrips, sortDiscovery } from "../lib/locality";
import type { DiscoverySort, Preferences } from "../lib/locality";

import { tripPreviewPath } from "../lib/tripPreview";
import { readDiscoveryMemory, writeDiscoveryMemory } from "../lib/discoveryMemory";
import { Notice } from "../components/Notice";
import { useAuth } from "../contexts/AuthContext";
import { readableError } from "../lib/errors";
import { formatTripSchedule } from "../lib/tripExperience";
import { groupGrowth, loadDiscoverableTrips, loadFishingTechniques } from "../lib/trips";
import {
  EMPTY_TRIP_DISCOVERY_FILTERS,
  LAZIO_PROVINCES,
  type CatalogItem,
  type FishingTripDiscovery,
  type RecommendedLevel,
  type TripDiscoveryFilters,
  type TripParticipationStatus,
} from "../types/domain";

const defaults = { radius: 0, beginner: false, favorites: false, sort: "popular" as DiscoverySort };
function restoreOptions(key: string) {
  try {
    const row = JSON.parse(sessionStorage.getItem(key) ?? "{}");
    return {
      radius: [10, 25, 50].includes(row.radius) ? Number(row.radius) : 0,
      beginner: row.beginner === true,
      favorites: row.favorites === true,
      sort: (["smart", "stars", "date", "popular"].includes(row.sort) ? row.sort : row.smart === false ? "date" : "popular") as DiscoverySort,
    };
  } catch {
    return defaults;
  }
}

const LEVEL_LABELS: Record<RecommendedLevel, string> = {
  any: "Tutti i livelli",
  beginner: "Principiante",
  intermediate: "Intermedio",
  expert: "Esperto",
};

const PARTICIPATION_LABELS: Record<TripParticipationStatus, string> = {
  requested: "Richiesta inviata",
  accepted: "Richiesta accettata",
  rejected: "Richiesta rifiutata",
  cancelled: "Richiesta annullata",
  confirmed: "Partecipazione confermata",
  completed: "Uscita completata",
  no_show: "Assenza registrata",
};

function localDateValue(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function DiscoveryCard({
  trip,
  currentUserId,
  remember,
  wide,
  added,
  km,
}: {
  trip: FishingTripDiscovery;
  currentUserId: string;
  remember: () => void;
  wide: boolean;
  added: number;
  km?: number;
}) {
  const ownTrip = trip.organizerUserId === currentUserId;
  const to =
    ownTrip || trip.participationStatus === "confirmed" || trip.participationStatus === "completed"
      ? `/uscite/${trip.id}`
      : tripPreviewPath(trip.id);
  return (
    <article data-trip={trip.id} className={`discovery-card notturna-trip-card${added ? " just-joined" : ""}`}>
      <TripCover technique={trip.techniqueName} water={trip.waterType} wide={wide} />
      <div className="trip-card-body">
        <div className="trip-card-heading">
          <span className="trip-status">{trip.techniqueName}</span>
          <span className="trip-privacy">
            {trip.tripType === "protected" ? "Spot protetto" : "Uscita libera"}
          </span>
        </div>
        <h2>{trip.title}</h2>
        <p className="discovery-date">
          <UiIcon name="calendar-days" />
          {formatTripSchedule(trip.startsAt, trip.endsAt, trip.endPrecision)}
        </p>
        <p className="discovery-zone">
          {trip.publicZone} · {trip.provinceName}
          {km !== undefined && " · " + distanceLabel(km)}
        </p>
        <div className="trip-card-meta">
          <span>{LEVEL_LABELS[trip.recommendedLevel]}</span>
          {trip.status === "confirmed" && <span>✓ Confermata</span>}
        </div>
        <div className={`group-progress${trip.availablePlaces === 1 ? " last-place" : ""}`}>
          <div className="group-numbers">
            <strong>{trip.participantCount} su {trip.maxParticipants} nel gruppo</strong>
            <span>{trip.availablePlaces === 1 ? "Ultimo posto" : trip.availablePlaces + " posti liberi"}</span>
          </div>
          <div className="group-slots" aria-hidden="true">
            {Array.from({ length: trip.maxParticipants }, (_, i) => (
              <span key={i} className={i < trip.participantCount ? "occupied" : ""} />
            ))}
          </div>
          {added > 0 && <strong className="group-added">{added === 1 ? "Una persona si è unita al gruppo" : added + " persone si sono unite al gruppo"}</strong>}
        </div>
        {trip.participationStatus && (
          <p className={`participation-state state-${trip.participationStatus}`}>
            {PARTICIPATION_LABELS[trip.participationStatus]}
          </p>
        )}
        <div className="trip-card-footer">
          <div className="trip-host">
            <span className="trip-organizer-name">{ownTrip ? "Organizzata da te" : trip.organizerName}</span>
            {trip.organizerStars != null ? (
              <span className="host-rating" aria-label={`Organizzatore, ${trip.organizerStars} stelle su 5, ${trip.organizerVotes} voti`}>
                <span className="host-stars" aria-hidden="true">★★★★★<span style={{ width: trip.organizerStars * 20 + "%" }}>★★★★★</span></span>
                {trip.organizerStars.toLocaleString("it-IT", { minimumFractionDigits: 1 })} ({trip.organizerVotes})
              </span>
            ) : <small>Ancora senza voti</small>}
          </div>
          <Link
            className="button button-primary"
            to={to}
            state={{ fromDiscovery: true }}
            onClick={remember}
            aria-label={`${ownTrip ? "Gestisci" : "Vedi uscita"}: ${trip.title}`}
          >
            {ownTrip ? "Gestisci" : "Vedi uscita"}
          </Link>
        </div>
      </div>
    </article>
  );
}

export function TripDiscoveryPage() {
  const { user } = useAuth();
  const userId = user?.id;
  const [techniques, setTechniques] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Preferences>();
  const origin = profile && centre(profile.provinceCode, profile.municipalityName);
  const optionKey = "escoapesca:quick:" + userId;
  const [options, setOptions] = useState(() => restoreOptions(optionKey));
  function adjust(changes: Partial<typeof defaults>) {
    const next = { ...options, ...changes };
    setOptions(next);
    try {
      sessionStorage.setItem(optionKey, JSON.stringify(next));
    } catch {
      /* Optional storage */
    }
  }
  const location = useLocation();
  const [initial] = useState(() => readDiscoveryMemory(user?.id ?? ""));
  const appliedFilters = useRef(initial.filters);
  const [filters, setFilters] = useState<TripDiscoveryFilters>(() => ({
    ...initial.draft,
    waterType: initial.filters.waterType,
  }));
  const [filtersOpen, setFiltersOpen] = useState(initial.filtersOpen);
  const filtersOpenRef = useRef(filtersOpen);
  filtersOpenRef.current = filtersOpen;
  const restoreScroll = useRef(
    Boolean((location.state as { restoreDiscovery?: boolean } | null)?.restoreDiscovery || initial.scroll),
  );
  const filtersRef = useRef(filters);
  filtersRef.current = filters;
  const lastScroll = useRef(initial.scroll);
  function saveMemory() {
    if (user)
      writeDiscoveryMemory(user.id, {
        filters: appliedFilters.current,
        draft: filtersRef.current,
        scroll: lastScroll.current,
        filtersOpen: filtersOpenRef.current,
      });
  }
  function remember() {
    lastScroll.current = window.scrollY;
    saveMemory();
  }
  useEffect(() => {
    const trackScroll = () => {
      if (!restoreScroll.current) lastScroll.current = window.scrollY;
    };
    const save = () => saveMemory();
    window.addEventListener("scroll", trackScroll, { passive: true });
    window.addEventListener("pagehide", save);
    return () => {
      window.removeEventListener("scroll", trackScroll);
      window.removeEventListener("pagehide", save);
      // Do not reread window.scrollY here: the layout may already have reset the next route.
      save();
    };
  }, [user?.id]);
  useEffect(() => {
    if (loading || !restoreScroll.current) return;
    const frame = requestAnimationFrame(() => {
      window.scrollTo(0, initial.scroll);
      lastScroll.current = window.scrollY;
      restoreScroll.current = false;
    });
    return () => cancelAnimationFrame(frame);
  }, [loading]);
  const [results, setResults] = useState<FishingTripDiscovery[]>([]);
  const latest = useRef<FishingTripDiscovery[]>([]);
  const [growth, setGrowth] = useState(new Map<string, number>());
  const [updated, setUpdated] = useState<Date>();
  const [stale, setStale] = useState(false);
  const grid = useRef<HTMLDivElement>(null);
  const positions = useRef(new Map<string, DOMRect>());
  useLayoutEffect(() => {
    if (!positions.current.size || !grid.current) return;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      for (const card of grid.current.querySelectorAll<HTMLElement>("[data-trip]")) {
        const previous = positions.current.get(card.dataset.trip!);
        if (!previous || !card.animate) continue;
        const next = card.getBoundingClientRect();
        const x = previous.left - next.left;
        const y = previous.top - next.top;
        if (x || y) card.animate([
          { transform: Math.abs(y) > window.innerHeight ? "translateY(60px)" : `translate(${x}px,${y}px)` },
          { transform: "translate(0,0)" },
        ], { duration: 540, easing: "cubic-bezier(.2,.8,.2,1)" });
      }
    }
    positions.current.clear();
  }, [growth]);
  function setTrips(rows: FishingTripDiscovery[], refresh = false) {
    const changes = refresh ? groupGrowth(latest.current, rows) : new Map<string, number>();
    if (refresh && ([...changes.values()].some(Boolean) || grid.current?.querySelector(".just-joined"))) {
      grid.current?.querySelectorAll<HTMLElement>("[data-trip]").forEach(card => {
        positions.current.set(card.dataset.trip!, card.getBoundingClientRect());
      });
    }
    setGrowth(changes);
    latest.current = rows;
    setResults(rows);
    setUpdated(new Date());
    setStale(false);
  }
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void Promise.all([
      loadFishingTechniques(),
      community<Preferences>("preferences").catch(() => null),
      loadDiscoverableTrips(appliedFilters.current),
    ])
      .then(([loadedTechniques, loadedProfile, loadedTrips]) => {
        if (!active) return;
        setTechniques(loadedTechniques);
        setProfile(loadedProfile ?? undefined);
        setTrips(loadedTrips);
      })
      .catch((caught) => {
        if (active) setError(readableError(caught));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [userId]);

  // One authenticated query per refresh. Keep results and scroll position
  // while fetching, and discard responses for superseded searches.
  useEffect(() => {
    if (!userId || loading || searching || error) return;
    let active = true;
    let pending = false;
    async function refresh() {
      if (document.hidden || pending) return;
      if (!navigator.onLine) { setStale(true); return; }
      const snapshot = appliedFilters.current;
      pending = true;
      try {
        const rows = await loadDiscoverableTrips(snapshot);
        if (active && snapshot === appliedFilters.current) setTrips(rows, true);
      } catch {
        if (active) setStale(true);
      } finally {
        pending = false;
      }
    }
    const offline = () => setStale(true);
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener("online", refresh);
    window.addEventListener("offline", offline);
    window.addEventListener("escoapesca:notifications-updated", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", offline);
      window.removeEventListener("escoapesca:notifications-updated", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [userId, loading, searching, error]);

  async function search(nextFilters: TripDiscoveryFilters, mode: "form" | "quick" | "date" | "reset" = "form") {
    if (!user || searching || loading) return;
    const quick = mode === "quick" || mode === "date";
    setSearching(true);
    setError(null);
    try {
      const loaded = await loadDiscoverableTrips(nextFilters);
      appliedFilters.current = { ...nextFilters };
      const draft =
        mode === "reset"
          ? nextFilters
          : {
              ...filtersRef.current,
              waterType: nextFilters.waterType,
              ...(mode === "date" ? { date: nextFilters.date, weekend: nextFilters.weekend } : {}),
            };
      setFilters(draft);
      lastScroll.current = 0;
      restoreScroll.current = false;
      const keepOpen = quick && filtersOpenRef.current;
      setFiltersOpen(keepOpen);
      writeDiscoveryMemory(user.id, { filters: nextFilters, draft, scroll: 0, filtersOpen: keepOpen });
      setTrips(loaded);
      if (!quick && window.matchMedia("(max-width: 699px)").matches) {
        requestAnimationFrame(() => {
          const toggle = document.getElementById("discovery-filter-toggle");
          toggle?.focus({ preventScroll: true });
          if (toggle && toggle.getBoundingClientRect().top < 0) toggle.scrollIntoView({ block: "center" });
        });
      }
    } catch (caught) {
      setError(readableError(caught));
    } finally {
      setSearching(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void search({ ...filters, zone: filters.zone.trim() });
  }

  function resetFilters() {
    adjust(defaults);
    const empty = { ...EMPTY_TRIP_DISCOVERY_FILTERS };
    void search(empty, "reset");
  }

  function chooseWater(waterType: TripDiscoveryFilters["waterType"]) {
    if (appliedFilters.current.waterType === waterType && !error) return;
    const next = { ...appliedFilters.current, waterType };
    void search(next, "quick");
  }
  const applied = appliedFilters.current;
  const filterSummary = [
    applied.zone,
    techniques.find((t) => t.id === applied.techniqueId)?.label,
    applied.weekend ? "Weekend" : applied.date && applied.date.split("-").reverse().join("/"),
  ]
    .filter(Boolean)
    .join(" · ");
  const radius = origin ? options.radius : 0;
  const trips = sortDiscovery(rankedTrips(results, profile, options.sort === "smart", techniques).filter(
    (row) =>
      (!radius || (row.km !== undefined && row.km <= radius)) &&
      (!options.favorites || !profile || row.favorite) &&
      (!options.beginner || row.beginner),
  ), options.sort, growth);
  const activeFilterCount =
    Object.values(applied).filter((value) => typeof value !== "boolean" && !!value).length +
    Number(!!radius) +
    Number(options.favorites) +
    Number(options.beginner);

  return (
    <section className="page-wide discovery-page">
      <div className="discovery-heading">
        <div>
          <div className={`explore-freshness${stale || error ? " stale" : ""}`}>
            <span aria-hidden="true" />
            {stale || error ? "Aggiornamento sospeso" : updated
              ? "Aggiornato alle " + updated.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
              : "Lazio"}
          </div>
          <h1>Esplora le uscite</h1>
          <p>Scegli dove, quando e con chi andare a pesca.</p>
        </div>
        <span className="result-count" role="status">
          {loading || searching
            ? "Cerco…"
            : error
              ? "Errore"
              : trips.length + (trips.length === 1 ? " uscita" : " uscite")}
        </span>
      </div>

      <div className="water-options" role="group" aria-label="Filtra per tipo d’acqua">
        {(
          [
            ["", "Tutte"],
            ["sea", "Mare"],
            ["freshwater", "Acqua dolce"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            disabled={loading || searching}
            aria-pressed={applied.waterType === value}
            onClick={() => chooseWater(value)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="quick-picks discovery-picks" role="group" aria-label="Filtri rapidi">
        {quickDays().map((day) => {
          const active = applied.date === day.date && Boolean(applied.weekend) === day.weekend;
          return (
            <button
              key={day.label}
              aria-pressed={active}
              disabled={loading || searching}
              onClick={() =>
                void search(
                  { ...applied, date: active ? "" : day.date, weekend: !active && day.weekend },
                  "date",
                )
              }
            >
              {day.label}
            </button>
          );
        })}
        <button aria-pressed={options.beginner} onClick={() => adjust({ beginner: !options.beginner })}>
          Per principianti
        </button>
        {profile && (
          <button aria-pressed={options.favorites} onClick={() => adjust({ favorites: !options.favorites })}>
            Le mie tecniche
          </button>
        )}
        {origin && (
          <select
            aria-label={"Distanza da " + origin.name}
            value={radius}
            onChange={(e) => adjust({ radius: Number(e.target.value) })}
          >
            <option value="0">Distanza</option>
            {[10, 25, 50].map((n) => (
              <option key={n} value={n}>
                Entro {n} km
              </option>
            ))}
          </select>
        )}
        <select
          aria-label="Ordina uscite"
          value={options.sort}
          onChange={(e) => adjust({ sort: e.target.value as DiscoverySort })}
        >
          <option value="popular">Più iscritti</option>
          <option value="stars">Più stelle</option>
          {profile && <option value="smart">Per affinità</option>}
          <option value="date">Per data</option>
        </select>
        {activeFilterCount > 0 && (
          <button className="reset-quick" disabled={loading || searching} onClick={resetFilters}>
            Azzera
          </button>
        )}
      </div>
      <div className="discovery-filter-bar">
        <span>
          <strong>
            {LAZIO_PROVINCES.find((p) => p.code === appliedFilters.current.provinceCode)?.name ??
              "Tutto il Lazio"}
          </strong>
          <small>
            {filterSummary ||
              (activeFilterCount === 0
                ? "Nessun filtro attivo"
                : `${activeFilterCount} ${activeFilterCount === 1 ? "filtro attivo" : "filtri attivi"}`)}
          </small>
        </span>
        <button
          id="discovery-filter-toggle"
          className="button button-secondary"
          type="button"
          aria-expanded={filtersOpen}
          aria-controls="discovery-filter-form"
          onClick={() => setFiltersOpen((open) => !open)}
        >
          <UiIcon name="search" />
          {filtersOpen ? "Chiudi filtri" : "Filtri"}
        </button>
      </div>
      <form
        id="discovery-filter-form"
        className={`discovery-filters${filtersOpen ? " is-open" : ""}`}
        onSubmit={submit}
      >
        <label>
          Provincia
          <select
            value={filters.provinceCode}
            onChange={(event) => setFilters((current) => ({ ...current, provinceCode: event.target.value }))}
          >
            <option value="">Tutto il Lazio</option>
            {LAZIO_PROVINCES.map((province) => (
              <option key={province.code} value={province.code}>
                {province.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Zona
          <input
            maxLength={80}
            placeholder="Es. Ostia, Bracciano"
            type="search"
            value={filters.zone}
            onChange={(event) => setFilters((current) => ({ ...current, zone: event.target.value }))}
          />
        </label>
        <label>
          Tecnica
          <select
            value={filters.techniqueId}
            onChange={(event) =>
              setFilters((current) => ({
                ...current,
                techniqueId: event.target.value ? Number(event.target.value) : "",
              }))
            }
          >
            <option value="">Tutte le tecniche</option>
            <TechniqueOptions techniques={techniques} />
          </select>
        </label>
        <label>
          Data
          <input
            min={localDateValue()}
            type="date"
            value={filters.date}
            onChange={(event) =>
              setFilters((current) => ({ ...current, date: event.target.value, weekend: false }))
            }
          />
        </label>
        <div className="filter-actions">
          <button className="button button-primary" disabled={loading || searching} type="submit">
            {searching ? "Ricerca…" : "Applica filtri"}
          </button>
          <button
            className="button button-secondary"
            disabled={loading || searching}
            type="button"
            onClick={resetFilters}
          >
            Azzera
          </button>
        </div>
      </form>

      <p className="discovery-privacy">
        Solo uscite con posti liberi.{" "}
        {origin ? (
          "Distanze stimate in linea d’aria da " + origin.name + " alla zona pubblica."
        ) : (
          <Link to="/profilo">Imposta un comune del Lazio per le distanze.</Link>
        )}
        {!!radius && " Le zone non riconosciute sono escluse."}{" "}
        {results.length === 50 && " Filtri rapidi sulle prime 50 uscite. Restringi per data o provincia."}
      </p>
      {error && (
        <Notice kind="error">
          {error}{" "}
          <button type="button" className="link-button" onClick={() => window.location.reload()}>
            Riprova
          </button>
        </Notice>
      )}

      {loading ? (
        <div className="page-status" role="status">
          Cerco le uscite nel Lazio…
        </div>
      ) : !error && trips.length === 0 ? (
        <div className="empty-state">
          <UiIcon name="search" />
          <h2>
            {activeFilterCount ? "Nessuna uscita con questi filtri" : "Non ci sono ancora uscite disponibili"}
          </h2>
          <div className="empty-state-actions">
            <Link className="button button-primary" to="/crea-uscita">
              Proponi un’uscita
            </Link>
            {activeFilterCount > 0 && (
              <button
                className="button button-secondary"
                type="button"
                disabled={searching}
                onClick={resetFilters}
              >
                Azzera tutti i filtri
              </button>
            )}
          </div>
        </div>
      ) : (
        <div ref={grid} className={`discovery-grid${searching ? " is-searching" : ""}`} aria-live="polite">
          {trips.map(({ trip, km }) => (
            <DiscoveryCard
              key={trip.id}
              trip={trip}
              km={km}
              added={growth.get(trip.id) ?? 0}
              currentUserId={user?.id ?? ""}
              wide={trips.length === 1}
              remember={remember}
            />
          ))}
        </div>
      )}
      {!loading && !error && !searching && userId && (
        <TripIdeas key={JSON.stringify([userId, applied, radius])}
          userId={userId} profile={profile} filters={applied} radius={radius}
          catalog={techniques} count={trips.length} remember={remember} />
      )}
    </section>
  );
}
