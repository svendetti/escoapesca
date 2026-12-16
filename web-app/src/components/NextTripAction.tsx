import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { buildHomeDashboard, type HomeAction } from "../lib/homeDashboard";
import { loadMyTripFeedback } from "../lib/feedback";
import { loadMyTripParticipations } from "../lib/myTrips";
import { loadNotifications } from "../lib/notifications";
import { loadMyFishingTrips, loadTripParticipationRequestSummary } from "../lib/trips";
import { tripPreviewPath } from "../lib/tripPreview";
import { UiIcon } from "./UiIcon";

export function NextTripAction({ userId, onReady }: { userId: string; onReady?: () => void }) {
  const [action, setAction] = useState<HomeAction | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    void (async () => {
      const [organized, participating, feedback, notifications] = await Promise.all([
        loadMyFishingTrips(userId), loadMyTripParticipations(), loadMyTripFeedback(), loadNotifications(),
      ]);
      const entries = await Promise.all(organized.filter(t => t.status === "open" && new Date(t.endsAt).getTime() > Date.now())
        .map(async t => [t.id, await loadTripParticipationRequestSummary(t.id)] as const));
      const dashboard = buildHomeDashboard({ organized, participating, notifications,
        feedbackTripIds: new Set(feedback.map(f => f.tripId)), requestSummaries: new Map(entries) });
      const pending = participating.filter(t => t.participationStatus === "requested" && t.status === "open" && new Date(t.startsAt).getTime() > Date.now())
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
      if (active) setAction(dashboard.actions[0] ?? (pending ? {
        key: `pending-${pending.id}`, priority: 7, tripId: pending.id,
        title: "Richiesta inviata", description: `Attendi la risposta dell’organizzatore per “${pending.title}”.`,
        to: tripPreviewPath(pending.id),
      } : null));
    })().catch(() => { if (active) setFailed(true); }).finally(() => { if (active) onReady?.(); });
    return () => { active = false; };
  }, [userId, onReady]);
  if (failed) return <p className="field-help">Aggiornamento delle azioni non disponibile. <Link to="/attivita">Apri Attività</Link></p>;
  if (!action) return null;
  return <Link className="next-trip-action" to={action.to}>
    <UiIcon name="calendar-days" />
    <span><strong>{action.title}</strong><small>{action.description}</small></span>
    <span className="next-trip-action-link">Apri</span>
  </Link>;
}
