import { community } from "../lib/community";
import { rankedTrips, distanceLabel, type Preferences } from "../lib/locality";
import { TripCover } from "../components/TripCover";
import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { InstallAppPrompt } from "../components/InstallAppPrompt";
import { Notice } from "../components/Notice";
import { useAuth } from "../contexts/AuthContext";
import { loadMyTripFeedback } from "../lib/feedback";
import {
  buildHomeDashboard,
  homeDiscoveryPreview,
  homeTripDestination,
  type HomeDashboard,
  type HomeTrip,
} from "../lib/homeDashboard";
import { loadMyTripParticipations } from "../lib/myTrips";
import { loadNotifications } from "../lib/notifications";
import { readableError } from "../lib/errors";
import { tripPreviewPath } from "../lib/tripPreview";
import { formatTripSchedule } from "../lib/tripExperience";
import { loadDiscoverableTrips, loadMyFishingTrips, loadMyHiddenTripIds } from "../lib/trips";
import { EMPTY_TRIP_DISCOVERY_FILTERS, type FishingTripDiscovery } from "../types/domain";

type AuthenticatedHomeData = {
  dashboard: HomeDashboard;
  discoveries: FishingTripDiscovery[];
  name: string;
  distances: Map<string, number | undefined>;
};

function PublicWelcome() {
  return (
    <section className="welcome page-wide">
      <div className="welcome-scene">
        <img
          src="/images/alba.webp"
          srcSet="/images/alba-mobile.webp 800w, /images/alba.webp 1600w"
          sizes="(max-width: 1100px) 100vw, 1100px"
          alt=""
          width="1600"
          height="900"
          fetchPriority="high"
        />
        <div>
          <div className="eyebrow">Beta Lazio</div>
          <h1>
            A pesca, <br />
            <em>insieme.</em>
          </h1>
          <p>Trova chi pesca nella tua zona o proponi un’uscita. Decidi tu con chi condividere lo spot.</p>
          <div className="button-stack">
            <Link className="button button-primary" to="/registrati">
              Crea il tuo account
            </Link>
            <Link className="button button-secondary" to="/accedi">
              Accedi
            </Link>
          </div>
        </div>
      </div>
      <InstallAppPrompt placement="welcome" />
    </section>
  );
}

function nextTripLabel(trip: HomeTrip) {
  if (trip.role === "organizer") {
    return trip.status === "confirmed" ? "Confermata" : "Organizzata da te";
  }
  if (trip.participationStatus === "confirmed") return "Partecipazione confermata";
  return "Richiesta accettata";
}

function AuthenticatedHome({ userId }: { userId: string }) {
  const [data, setData] = useState<AuthenticatedHomeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    void (async () => {
      try {
        const [organized, participating, feedback, notifications, discoverable, profile, summaries, hidden] =
          await Promise.all([
            loadMyFishingTrips(userId),
            loadMyTripParticipations(),
            loadMyTripFeedback(),
            loadNotifications(),
            loadDiscoverableTrips(EMPTY_TRIP_DISCOVERY_FILTERS),
            community<Preferences>("preferences").catch(() => null),
            community<{ id: string; pending: number; accepted: number }[]>("summaries"),
            loadMyHiddenTripIds(),
          ]);

        const requestSummaries = new Map(
          summaries.map((row) => [row.id, { requested: row.pending, accepted: row.accepted }]),
        );
        const ranked = rankedTrips(discoverable, profile ?? undefined);
        const dashboard = buildHomeDashboard({
          organized: organized.filter(t => !hidden.has(t.id)),
          participating: participating.filter(t => !hidden.has(t.id)),
          feedbackTripIds: new Set(feedback.map((item) => item.tripId)),
          requestSummaries,
          notifications: notifications.filter(n => !n.tripId || !hidden.has(n.tripId)),
        });

        if (!active) return;
        dashboard.actions = dashboard.actions.filter((action) =>
          action.priority !== 7 && (action.tripId !== dashboard.nextTrip?.id || ![4, 6].includes(action.priority))
        );
        setData({
          dashboard,
          discoveries: homeDiscoveryPreview(
            ranked.map((row) => row.trip),
            userId,
          ),
          name: profile?.displayName.trim().split(" ")[0] ?? "",
          distances: new Map(ranked.map((row) => [row.trip.id, row.km])),
        });
      } catch (caught) {
        if (active) setError(readableError(caught));
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [userId]);

  if (loading) return <div className="page-status">Carico le tue uscite…</div>;

  const nextTrip = data?.dashboard.nextTrip ?? null;

  return (
    <section className="page-wide home-dashboard">
      <header className="home-hero">
        <div>
          <div className="eyebrow">EscoAPesca · Lazio</div>
          <h1>Ciao{data?.name ? ", " + data.name : ""}!</h1>
          <p>Dove andiamo a pesca?</p>
        </div>
        <div className="home-primary-actions" aria-label="Azioni principali">
          <Link className="button button-primary" to="/trova-uscita">
            Trova un’uscita
          </Link>
          <Link className="button button-secondary" to="/crea-uscita">
            Proponi un’uscita
          </Link>
        </div>
      </header>

      {error && (
        <Notice kind="error">
          {error}{" "}
          <button type="button" className="link-button" onClick={() => window.location.reload()}>
            Riprova
          </button>
        </Notice>
      )}

      {!error && data && data.dashboard.actions.length > 0 && (
        <section className="home-section" aria-labelledby="home-actions-title">
          <div className="home-section-heading">
            <div>
              <div className="eyebrow">Priorità</div>
              <h2 id="home-actions-title">Azioni richieste</h2>
            </div>
            <Link to="/mie-uscite">Le mie uscite</Link>
          </div>
          <div className="home-action-list">
            {data.dashboard.actions.map((action, index) => (
              <Link
                className={`home-action-card${index === 0 ? " primary" : ""}`}
                key={action.key}
                to={action.to}
                state={{ fromHome: true }}
              >
                <span className="home-action-index">{index === 0 ? "Ora" : index + 1}</span>
                <span>
                  <strong>{action.title}</strong>
                  <small>{action.description}</small>
                </span>
                <span aria-hidden="true">→</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {!error && nextTrip && (
        <section className="home-section" aria-labelledby="next-trip-title">
          <div className="home-section-heading">
            <div>
              <div className="eyebrow">In calendario</div>
              <h2 id="next-trip-title">Prossima uscita</h2>
            </div>
          </div>
          <article className="home-next-trip">
            <div>
              <span className="trip-status">{nextTripLabel(nextTrip)}</span>
              <span className="trip-code">{nextTrip.publicCode}</span>
              <h3>{nextTrip.title}</h3>
              <p className="home-trip-date">
                {formatTripSchedule(nextTrip.startsAt, nextTrip.endsAt, nextTrip.endPrecision)}
              </p>
              <p>
                {nextTrip.publicZone} · {nextTrip.provinceCode}
              </p>
            </div>
            <Link
              className="button button-primary"
              to={homeTripDestination(nextTrip)}
              state={{ fromHome: true }}
            >
              {nextTrip.role === "organizer"
                ? "Gestisci l’uscita"
                : nextTrip.status === "confirmed"
                  ? "Apri i dettagli"
                  : "Vedi lo stato"}
            </Link>
          </article>
        </section>
      )}

      {!error && data && (
        <section className="home-section" aria-labelledby="discover-home-title">
          <div className="home-section-heading">
            <div>
              <div className="eyebrow">Zona e preferenze</div>
              <h2 id="discover-home-title">Scelte per te</h2>
            </div>
            <Link to="/trova-uscita">Vedi tutte</Link>
          </div>
          {data.discoveries.length > 0 ? (
            <div className="home-discovery-grid">
              {data.discoveries.map((trip) => (
                <Link
                  className="home-discovery-card"
                  key={trip.id}
                  to={tripPreviewPath(trip.id)}
                  state={{ fromHome: true }}
                >
                  <TripCover technique={trip.techniqueName} water={trip.waterType} />
                  <span>{trip.techniqueName}</span>
                  <span className="trip-code">{distanceLabel(data.distances.get(trip.id))}</span>
                  <h3>{trip.title}</h3>
                  <p>{formatTripSchedule(trip.startsAt, trip.endsAt, trip.endPrecision)}</p>
                  <small>
                    {trip.publicZone} · {trip.provinceCode} · {trip.availablePlaces}{" "}
                    {trip.availablePlaces === 1 ? "posto" : "posti"}
                  </small>
                </Link>
              ))}
            </div>
          ) : (
            <div className="home-discovery-empty">
              <p>Nessuna nuova uscita disponibile in questo momento.</p>
              <Link className="button button-secondary" to="/trova-uscita">
                Apri la ricerca
              </Link>
            </div>
          )}
        </section>
      )}
      <InstallAppPrompt />
    </section>
  );
}

export function WelcomePage() {
  const { user } = useAuth();
  return user ? <Navigate to="/attivita" replace /> : <PublicWelcome />;
}

export function ActivityPage() {
  const { user } = useAuth();
  return user ? <AuthenticatedHome userId={user.id} /> : null;
}
