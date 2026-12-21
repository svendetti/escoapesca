import { Forecast } from "../components/Forecast";
import { FisherActions } from "../components/Community";
import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { TripCover } from "../components/TripCover";
import { cancelTripParticipation, loadTripOrganizerSummary, type TripOrganizerSummary } from "../lib/trips";
import { PublicTripAction } from "../../app/u/[tripId]/PublicTripAction";
import { Notice } from "../components/Notice";
import { readableError } from "../lib/errors";
import { canRequestPublicTrip, publicTripPhase, type PublicFishingTrip } from "../lib/publicTrip";
import { requireSupabase } from "../lib/supabase";
import { formatTripSchedule } from "../lib/tripExperience";
import { loadTripPreview, tripPreviewPath } from "../lib/tripPreview";

const PHASE_LABELS = { open: "Uscita aperta", closed: "Iscrizioni chiuse", full: "Posti esauriti", confirmed: "Uscita confermata", cancelled: "Uscita annullata", completed: "Uscita conclusa" };
const LEVEL_LABELS = { any: "Qualsiasi livello", beginner: "Principiante", intermediate: "Intermedio", expert: "Esperto" };

export function TripPreviewPage() {
  const { tripId = "" } = useParams();
  const location = useLocation();
  const fromDiscovery = Boolean((location.state as { fromDiscovery?: boolean } | null)?.fromDiscovery);
  const [organizer, setOrganizer] = useState<TripOrganizerSummary | null>(null);
  const [trip, setTrip] = useState<PublicFishingTrip | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    void loadTripOrganizerSummary(tripId).then(value => { if (active) setOrganizer(value); }).catch(() => {});
    void loadTripPreview(tripId)
      .then((loaded) => { if (active) setTrip(loaded); })
      .catch((caught) => { if (active) setError(readableError(caught)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [tripId]);

  if (loading) return <div className="page-status">Caricamento dell’uscita…</div>;
  return (
    <section className="page-wide trip-detail-page">
      {location.state?.fromHome ? <Link className="back-link" to="/attivita">← Torna alla Home</Link> :
        <Link className="back-link" to={fromDiscovery ? "/trova-uscita" : "/mie-uscite"} state={fromDiscovery ? { restoreDiscovery: true } : undefined}>← {fromDiscovery ? "Torna alle uscite" : "Le mie uscite"}</Link>}
      {!trip ? <>
        <h1>Uscita non disponibile</h1>
        <Notice kind={error ? "error" : "info"}>{error ?? "L’uscita non è più disponibile nella ricerca."}</Notice>
        <Link className="button button-secondary" to="/trova-uscita">Trova un’uscita</Link>
      </> : <>
        <TripCover technique={trip.techniqueName} water={trip.waterType} priority />
        <div className="trip-detail-hero">
          <div>
            <div className="trip-card-heading">
              <span className={`trip-status status-${trip.status}`}>{PHASE_LABELS[publicTripPhase(trip)]}</span>
              <span className="trip-privacy">{trip.tripType === "protected" ? "Spot protetto" : "Uscita libera"}</span>
            </div>
            <span className="trip-code">{trip.publicCode}</span>
            <h1>{trip.title}</h1>
            <p>{formatTripSchedule(trip.startsAt, trip.endsAt, trip.endPrecision)}</p>
            <dl className="trip-data-list trip-hero-facts" aria-label="Informazioni pubbliche dell’uscita">
              <div><dt>Tecniche</dt><dd>{trip.techniqueName}</dd></div>
              <div><dt>Acqua</dt><dd>{trip.waterType === "sea" ? "Mare" : "Acqua dolce"}</dd></div>
              <div><dt>Zona</dt><dd>{trip.publicZone} · {trip.provinceCode}</dd></div>
              <div><dt>Livello</dt><dd>{LEVEL_LABELS[trip.recommendedLevel]}</dd></div>
              <div><dt>Partecipanti totali</dt><dd>{trip.maxParticipants}, organizzatore incluso</dd></div>
              {trip.availablePlaces !== null && <div><dt>Posti disponibili</dt><dd>{trip.availablePlaces}</dd></div>}
            </dl>
          </div>
        </div>
        {trip.tripType === "protected" && <Notice kind="info">Spot preciso visibile soltanto dopo la conferma dell’uscita.</Notice>}
        <section className="trip-detail-card trip-primary-action">
          <h2>La tua partecipazione</h2>
          <PublicTripAction tripId={trip.id} clientOverride={requireSupabase()}
            onCancelRequest={async () => { await cancelTripParticipation(trip.id); }}
            returnPath={tripPreviewPath(trip.id)} canRequest={canRequestPublicTrip(trip)} />
        </section>
        <Forecast key={trip.id+trip.startsAt} trip={trip} />
        {organizer && <section className="trip-detail-card organizer-identity-card">
          {organizer.photoUrl ? <img src={organizer.photoUrl} alt="" /> : <span className="organizer-avatar-fallback" aria-hidden="true">{organizer.displayName.charAt(0)}</span>}
          <div><small>Organizzatore</small><strong>{organizer.displayName}</strong>
            <FisherActions key={organizer.userId} trip={trip.id} target={organizer.userId} name={organizer.displayName} /></div>
        </section>}
        {trip.description && <section className="trip-detail-card trip-useful-info">
          <h2>Informazioni utili</h2><p className="preserve-lines">{trip.description}</p>
        </section>}
        {trip.tripType !== "protected" && trip.publicMeetingPoint && <section className="trip-detail-card trip-useful-info">
          <h2>Indicazioni pubbliche</h2><p className="preserve-lines">{trip.publicMeetingPoint}</p>
        </section>}
      </>}
    </section>
  );
}
