import { AdminOverview } from "../components/AdminOverview";
import { SafetyList } from "../components/Community";
import { DeletionQueue } from "../components/AccountDeletion";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Notice } from "../components/Notice";
import { useAuth } from "../contexts/AuthContext";
import {
  ADMIN_DELETE_USER_CONFIRMATION,
  ADMIN_RESET_CONFIRMATION,
  cancelTripAsAdmin,
  deleteDisabledAdminUser,
  loadAdminDashboard,
  resetAdminOperationalData,
  setAdminUserStatus,
  setTripVisibilityAsAdmin,
} from "../lib/admin";
import type { AdminDashboard, AdminTrip, AdminUser } from "../lib/admin";
import { readableError } from "../lib/errors";
import "./admin.css";

const dateFormatter = new Intl.DateTimeFormat("it-IT", {
  day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
});

const statusLabels: Record<string, string> = {
  active: "Attivo", disabled: "Disabilitato", draft: "Bozza", open: "Aperta",
  confirmed: "Confermata", completed: "Conclusa", cancelled: "Annullata",
  requested: "In attesa", accepted: "Accettata", rejected: "Rifiutata",
  no_show: "Assente",
};

const actionLabels: Record<string, string> = {
  user_disabled: "Utente disabilitato",
  user_reenabled: "Utente riattivato",
  user_deleted: "Utente eliminato definitivamente",
  trip_moderated_cancelled: "Uscita annullata dall’Admin",
  trip_hidden: "Uscita oscurata dall’Admin",
  trip_restored: "Uscita ripristinata dall’Admin",
};

type PendingAction =
  | { kind: "user"; user: AdminUser; nextStatus: "active" | "disabled" }
  | { kind: "delete-user"; user: Pick<AdminUser, "id" | "displayName"> }
  | { kind: "cancel-trip"; trip: AdminTrip }
  | { kind: "trip-visibility"; trip: Pick<AdminTrip, "id" | "title">; hidden: boolean };

function formatDate(value: string | null) {
  return value ? dateFormatter.format(new Date(value)) : "—";
}

function yesNo(value: boolean) {
  return value ? "Sì" : "No";
}

function userInitials(displayName: string) {
  return displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "U";
}

type Panel = "users" | "trips" | "requests" | "feedback" | "reports";
type UserFilter = "weekly" | "members" | "incomplete" | "disabled" | "test";
const dashboardLimit = 200;

export function AdminPage() {
  const [panel, setPanel] = useState<Panel>("users");
  const [query, setQuery] = useState("");
  const [userFilter, setUserFilter] = useState<UserFilter>("members");
  const [tripFilter, setTripFilter] = useState("all");
  const [requestFilter, setRequestFilter] = useState("waiting");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const panelRef = useRef<HTMLElement>(null);
  const { user } = useAuth();
  const [dashboard, setDashboard] = useState<AdminDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [reason, setReason] = useState("");
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [resetOpen, setResetOpen] = useState(false);
  const [resetConfirmation, setResetConfirmation] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const refresh = useCallback(async () => {
    setError(null);
    const loaded = await loadAdminDashboard(dashboardLimit);
    setDashboard(loaded);
  }, []);

  useEffect(() => {
    let active = true;
    void loadAdminDashboard(dashboardLimit)
      .then((loaded) => { if (active) setDashboard(loaded); })
      .catch((caught) => { if (active) setError(readableError(caught)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  function startAction(action: PendingAction) {
    setResetOpen(false);
    setPendingAction(action);
    setReason("");
    setDeleteConfirmation("");
    setError(null);
    setSuccess(null);
  }

  function startReset() {
    setPendingAction(null);
    setDeleteConfirmation("");
    setResetOpen(true);
    setResetConfirmation("");
    setError(null);
    setSuccess(null);
  }

  async function confirmReset() {
    if (
      submitting
      || resetConfirmation.trim().toUpperCase() !== ADMIN_RESET_CONFIRMATION
    ) return;

    setSubmitting(true);
    setError(null);
    try {
      const result = await resetAdminOperationalData(resetConfirmation);
      setSuccess(
        `Reset completato: ${result.tripsDeleted} uscite e ${result.operationalRowsDeleted} record operativi eliminati. ${result.usersPreserved} utenti preservati.`,
      );
      setResetOpen(false);
      setResetConfirmation("");
      await refresh();
    } catch (caught) {
      setError(readableError(caught));
    } finally {
      setSubmitting(false);
    }
  }

  async function confirmAction() {
    if (!pendingAction || submitting) return;
    if (reason.trim().length < 3) {
      setError("Inserisci una motivazione di almeno 3 caratteri.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      if (pendingAction.kind === "user") {
        await setAdminUserStatus(pendingAction.user.id, pendingAction.nextStatus, reason);
        setSuccess(pendingAction.nextStatus === "disabled" ? "Utente disabilitato." : "Utente riattivato.");
      } else if (pendingAction.kind === "delete-user") {
        if (deleteConfirmation.trim().toUpperCase() !== ADMIN_DELETE_USER_CONFIRMATION) {
          setError(`Scrivi ${ADMIN_DELETE_USER_CONFIRMATION} per continuare.`);
          return;
        }
        const result = await deleteDisabledAdminUser(
          pendingAction.user.id,
          reason,
          deleteConfirmation,
        );
        setSuccess(
          `Utente eliminato definitivamente. Eliminate anche ${result.deletedTrips} uscite organizzate.`,
        );
      } else if (pendingAction.kind === "cancel-trip") {
        await cancelTripAsAdmin(pendingAction.trip.id, reason);
        setSuccess("Uscita annullata e partecipanti notificati.");
      } else {
        await setTripVisibilityAsAdmin(
          pendingAction.trip.id,
          pendingAction.hidden,
          reason,
        );
        setSuccess(pendingAction.hidden
          ? "Uscita oscurata dalle pagine pubbliche. L’organizzatore è stato avvisato."
          : "Uscita ripristinata nelle pagine pubbliche. L’organizzatore è stato avvisato.");
      }
      setPendingAction(null);
      setReason("");
      setDeleteConfirmation("");
      await refresh();
    } catch (caught) {
      setError(readableError(caught));
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <div className="page-status">Caricamento amministrazione…</div>;
  if (!dashboard) {
    return <section className="page-narrow"><Notice kind="error">{error ?? "Dashboard non disponibile."}</Notice></section>;
  }

  const { metrics, control } = dashboard;
  const latest = control?.weekly.at(-1);
  const weeklyActive = new Set(control?.active_ids);
  const percent = latest && latest.registered
    ? (latest.active / latest.registered).toLocaleString("it-IT", { style: "percent", maximumFractionDigits: 1 })
    : "0%";
  const cards = [
    ["users", "Utenti registrati", metrics.registeredUsers, "+" + metrics.newUsers7Days + " in 7 giorni", "members"],
    ["users", "Utenti attivi settimanali", latest?.active, percent + " degli iscritti", "weekly"],
    ["trips", "Uscite pubblicate", control?.published, "Ultimi 7 giorni", "published"],
    ["trips", "Uscite completate", control?.completed, "Ultimi 7 giorni", "completed"],
    ["requests", "Richieste di partecipazione", control?.requests, "Ultimi 7 giorni", "week"],
    ["reports", "Segnalazioni aperte", control?.reports, control?.reports ? "Da verificare" : "Nessuna in attesa", "reports"],
  ] as const;
  const search = query.trim().toLocaleLowerCase("it");
  const userById = new Map(dashboard.users.map(member => [member.id, member]));
  const now = control ? Date.parse(control.as_of) : Date.now();
  const cutoff = now - 7 * 86400000;
  const users = dashboard.users.filter(member => {
    if (member.isTest !== (userFilter === "test")) return false;
    if (userFilter === "weekly" && !weeklyActive.has(member.id)) return false;
    if (userFilter === "incomplete" && member.profileCompletedAt) return false;
    if (userFilter === "disabled" && member.status !== "disabled") return false;
    return [member.displayName, member.email, member.municipalityName, member.provinceCode]
      .some(value => value?.toLocaleLowerCase("it").includes(search));
  });
  const trips = dashboard.trips.filter(trip => {
    if (tripFilter === "all") return true;
    if (tripFilter === "hidden") return Boolean(trip.hiddenByAdminAt);
    if (trip.isTest) return false;
    if (tripFilter === "published") return trip.status !== "draft" && Date.parse(trip.createdAt) > cutoff;
    if (tripFilter === "completed") return trip.status === "completed" && Date.parse(trip.completedAt ?? "") > cutoff;
    if (!["open", "confirmed"].includes(trip.status)) return false;
    return tripFilter === "active" ? Date.parse(trip.endsAt) > now : Date.parse(trip.endsAt) <= now;
  });
  const requests = dashboard.participations.filter(item => requestFilter === "all" || (
    !item.isTest && (requestFilter === "week" ? Date.parse(item.requestedAt) > cutoff : item.status === "requested")
  ));

  function selectPanel(next: Panel, member?: AdminUser, filter?: string) {
    setPanel(next);
    setUserFilter(member?.isTest ? "test" : filter === "weekly" ? "weekly" : "members");
    setQuery("");
    setSelectedId(member?.id ?? null);
    setTripFilter(next === "trips" && filter ? filter : "active");
    setRequestFilter(filter === "week" ? "week" : "waiting");
    requestAnimationFrame(() => {
      const target = member ? document.getElementById("member-" + member.id) : panelRef.current;
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "start" });
    });
  }

  function memberLink(id: string, name: string) {
    const member = userById.get(id);
    return member
      ? <button className="admin-person" type="button" onClick={() => selectPanel("users", member)}>{name}</button>
      : <strong>{name}</strong>;
  }

  async function reload() {
    setRefreshing(true);
    setSuccess(null);
    try { await refresh(); }
    catch (caught) { setError(readableError(caught)); }
    finally { setRefreshing(false); }
  }

  return (
    <section className="admin-page">
      <header className="admin-heading">
        <div><div className="eyebrow">EscoAPesca · Amministrazione</div>
          <h1>Control Center</h1></div>
        <button className="button button-secondary" type="button" disabled={refreshing || submitting} onClick={() => void reload()}>
          {refreshing ? "Aggiorno…" : "Aggiorna"}
        </button>
      </header>
      {error && !pendingAction && !resetOpen && <Notice kind="error">{error}</Notice>}
      {success && <Notice kind="success">{success}</Notice>}
      <DeletionQueue revision={dashboard} onRefresh={() => void reload()} onDelete={member => {
        startAction({ kind: "delete-user", user: member });
        setReason("Cancellazione richiesta dal titolare");
      }} />

      <div className="admin-overview" role="group" aria-label="Riepilogo e sezioni">
        {cards.map(([key, label, value, note, filter]) => (
          <button type="button" key={filter} aria-controls="admin-results"
            className={key === "reports" && value ? "requires-review" : ""}
            onClick={() => selectPanel(key, undefined, filter)}>
            <span>{label}</span>
            <strong>{value == null ? "—" : value.toLocaleString("it-IT")}</strong>
            <small>{note}</small>
          </button>
        ))}
      </div>
      <p className="admin-caption">Statistiche senza account di prova · Segnalazioni di tutti gli utenti
        {control && " · " + new Date(control.as_of).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}</p>
      {control && <AdminOverview data={control} />}
      <div className="control-nav" role="group" aria-label="Gestione">
        {([["users", "Iscritti"], ["trips", "Uscite"], ["requests", "Richieste"], ["feedback", "Feedback"], ["reports", "Segnalazioni"]] as const)
          .map(([key, label]) => <button key={key} type="button" aria-pressed={panel === key}
            onClick={() => selectPanel(key)}>{label}</button>)}
      </div>
      <section className="admin-section admin-results" id="admin-results" ref={panelRef} tabIndex={-1}
        aria-labelledby="admin-results-title">
      {((panel === "trips" && dashboard.trips.length >= dashboardLimit) ||
        (panel === "requests" && dashboard.participations.length >= dashboardLimit)) &&
        <p className="admin-limit">Filtri applicati agli ultimi {dashboardLimit} elementi disponibili.</p>}
      {panel === "reports" && <>
        <h2 className="admin-tools" id="admin-results-title">Segnalazioni</h2>
        <SafetyList admin memberLink={memberLink} revision={dashboard} onResolved={() => void reload()}
          onHide={trip => startAction({ kind: "trip-visibility", trip, hidden: true })} />
      </>}
      {panel === "users" && <>
        <div className="admin-tools">
          <h2 id="admin-results-title">Iscritti <span>{users.length}</span></h2>
          <input type="search" aria-label="Cerca iscritti" placeholder="Nome, email o comune" value={query}
            onChange={event => { setQuery(event.target.value); setSelectedId(null); }} />
          <select aria-label="Filtra iscritti" value={userFilter} onChange={event => {
            setUserFilter(event.target.value as UserFilter); setSelectedId(null);
          }}>
            <option value="members">Tutti gli iscritti</option>
            <option value="weekly">Attivi in 7 giorni</option>
            <option value="incomplete">Profilo incompleto</option>
            <option value="disabled">Disabilitati</option>
            <option value="test">Account di prova</option>
          </select>
        </div>
        {dashboard.users.length >= dashboardLimit && <p className="admin-limit">Ricerca limitata agli ultimi {dashboardLimit} account, inclusi quelli di prova.</p>}
        <div className="admin-user-list">
          {!users.length && <p className="admin-empty">Nessun iscritto corrispondente.</p>}
          {users.map((appUser) => (
            <details className="admin-user-item" key={appUser.id} open={selectedId === appUser.id}>
              <summary id={"member-" + appUser.id} onClick={event => {
                event.preventDefault();
                setSelectedId(selectedId === appUser.id ? null : appUser.id);
              }}>
                <span className="admin-user-avatar" aria-hidden="true">{userInitials(appUser.displayName)}</span>
                <span className="admin-user-identity">
                  <strong>{appUser.displayName}</strong>
                  <small>
                    {[appUser.municipalityName, appUser.provinceCode].filter(Boolean).join(" · ") || "Zona non indicata"}
                  </small>
                </span>
                <span className={`admin-status ${appUser.status === "disabled" ? "disabled" : !appUser.emailVerifiedAt || !appUser.profileCompletedAt ? "requested" : "active"}`}>
                  {appUser.status === "disabled" ? "Disabilitato" : !appUser.emailVerifiedAt ? "Email da verificare" : !appUser.profileCompletedAt ? "Da completare" : "Attivo"}
                </span>
                <span className="admin-user-chevron" aria-hidden="true">⌄</span>
              </summary>
              <div className="admin-user-details">
                <dl>
                  <div><dt>Email</dt><dd>{appUser.email}</dd></div>
                  <div><dt>Profilo</dt><dd>{appUser.profileCompletedAt ? "Completo" : "Incompleto"}</dd></div>
                  <div><dt>Verifica email</dt><dd>{appUser.emailVerifiedAt ? "Confermata" : "Non confermata"}</dd></div>
                  <div><dt>Registrazione</dt><dd>{formatDate(appUser.createdAt)}</dd></div>
                  {appUser.disabledAt && <div><dt>Disattivato il</dt><dd>{formatDate(appUser.disabledAt)}</dd></div>}
                </dl>
                {appUser.id !== user?.id && (
                  <div className="admin-user-actions">
                    <button
                      className={`button ${appUser.status === "active" ? "button-danger" : "button-secondary"}`}
                      type="button"
                      onClick={() => startAction({ kind: "user", user: appUser, nextStatus: appUser.status === "active" ? "disabled" : "active" })}
                    >
                      {appUser.status === "active" ? "Disabilita utente" : "Riattiva utente"}
                    </button>
                    {appUser.status === "disabled" && (
                      <button
                        className="button button-danger"
                        type="button"
                        onClick={() => startAction({ kind: "delete-user", user: appUser })}
                      >
                        Elimina definitivamente
                      </button>
                    )}
                  </div>
                )}
              </div>
            </details>
          ))}
        </div>
      </>}
      {panel === "trips" && <>
        <div className="admin-tools">
          <h2 id="admin-results-title">Uscite <span>{trips.length}</span></h2>
          <select aria-label="Filtra uscite" value={tripFilter} onChange={e => setTripFilter(e.target.value)}>
            <option value="all">Tutte le uscite</option>
            <option value="published">Pubblicate in 7 giorni</option>
            <option value="completed">Concluse in 7 giorni</option>
            <option value="active">Attive</option>
            <option value="overdue">Da chiudere</option>
            <option value="hidden">Oscurate</option>
          </select>
        </div>
        <div className="admin-list">
          {!trips.length && <p className="admin-empty">Nessuna uscita in questa sezione.</p>}
          {trips.map((trip) => (
            <article className="admin-card" key={trip.id}>
              <div className="admin-card-title">
                <div><Link to={`/uscite/${trip.id}`}><strong>{trip.title}</strong></Link><small>{memberLink(trip.organizerUserId, trip.organizerName)} · {trip.techniqueName}</small></div>
                <span className={`admin-status ${trip.hiddenByAdminAt ? "hidden" : trip.status}`}>
                  {trip.hiddenByAdminAt ? "Oscurata" : statusLabels[trip.status] ?? trip.status}
                </span>
              </div>
              <dl>
                <div><dt>Quando</dt><dd>{formatDate(trip.startsAt)}</dd></div>
                <div><dt>Zona pubblica</dt><dd>{trip.publicZone} · {trip.provinceCode}</dd></div>
                <div><dt>Partecipazioni</dt><dd>{trip.participantCount} totali · {trip.pendingCount} in attesa</dd></div>
                <div><dt>Tipo</dt><dd>{trip.tripType === "protected" ? "Protetta" : "Libera"}</dd></div>
              </dl>
              {trip.hiddenByAdminReason && (
                <p className="admin-comment">Motivo oscuramento: {trip.hiddenByAdminReason}</p>
              )}
              <div className="admin-trip-actions">
                {!(["completed", "cancelled"].includes(trip.status)) && (
                  <button
                    className="button button-danger"
                    type="button"
                    onClick={() => startAction({ kind: "cancel-trip", trip })}
                  >
                    Annulla come Admin
                  </button>
                )}
                <button
                  className={`button ${trip.hiddenByAdminAt ? "button-secondary" : "button-danger"}`}
                  type="button"
                  onClick={() => startAction({
                    kind: "trip-visibility",
                    trip,
                    hidden: !trip.hiddenByAdminAt,
                  })}
                >
                  {trip.hiddenByAdminAt ? "Ripristina uscita" : "Oscura uscita"}
                </button>
              </div>
            </article>
          ))}
        </div>
      </>}
      {panel === "requests" && <>
        <div className="admin-tools">
          <h2 id="admin-results-title">Richieste <span>{requests.length}</span></h2>
          <select aria-label="Filtra richieste" value={requestFilter} onChange={e => setRequestFilter(e.target.value)}>
            <option value="all">Tutte le richieste</option>
            <option value="waiting">In attesa</option>
            <option value="week">Ultimi 7 giorni</option>
          </select>
        </div>
        <div className="admin-list compact">
          {!requests.length && <p className="admin-empty">Nessuna richiesta in questa sezione.</p>}
          {requests.map((participation) => (
            <article className="admin-card" key={participation.id}>
              <div className="admin-card-title"><div>{memberLink(participation.userId, participation.userName)}<small>{participation.tripTitle}</small></div><span className={`admin-status ${participation.status}`}>{statusLabels[participation.status] ?? participation.status}</span></div>
              <small>Richiesta il {formatDate(participation.requestedAt)}</small>
            </article>
          ))}
        </div>
      </>}
      {panel === "feedback" && <>
        <div className="admin-tools">
          <h2 id="admin-results-title">Feedback privati <span>{dashboard.feedback.length}</span></h2>
          <span>{metrics.realTrips} uscite validate</span>
        </div>
        <div className="admin-list compact">
          {dashboard.feedback.length === 0 && <p className="admin-empty">Nessun feedback raccolto.</p>}
          {dashboard.feedback.map((feedback) => (
            <article className="admin-card" key={feedback.id}>
              <div className="admin-card-title"><div>{memberLink(feedback.authorUserId, feedback.authorName)}<small>{feedback.tripTitle}</small></div>{feedback.rating !== null && <span className="admin-rating">{feedback.rating}/5 ★</span>}</div>
              <dl>
                <div><dt>Svolta</dt><dd>{yesNo(feedback.tripHappened)}</dd></div>
                {feedback.tripHappened && <>
                  <div><dt>Nuovo pescatore</dt><dd>{yesNo(feedback.metNewFisher)}</dd></div>
                  <div><dt>Ripeterebbe</dt><dd>{yesNo(feedback.wouldRepeat)}</dd></div>
                </>}
              </dl>
              {feedback.comment && <p className="admin-comment">{feedback.comment}</p>}
            </article>
          ))}
        </div>
      </>}
      </section>

      <details className="admin-section">
        <summary>Registro moderazione <span>{dashboard.actions.length}</span></summary>
        <div className="admin-list compact">
          {dashboard.actions.length === 0 && <p className="admin-empty">Nessuna azione amministrativa.</p>}
          {dashboard.actions.map((action) => (
            <article className="admin-card" key={action.id}>
              <strong>{actionLabels[action.actionType] ?? action.actionType}</strong>
              <small>{memberLink(action.actorUserId, action.actorName)} · {formatDate(action.createdAt)}</small>
              <p>{action.targetUserId && action.targetUserName ? memberLink(action.targetUserId, action.targetUserName) : action.targetUserName ?? action.targetTripTitle ?? "Elemento non più disponibile"}</p>
              <p className="admin-comment">Motivo: {action.reason}</p>
            </article>
          ))}
        </div>
      </details>

      <details className="admin-section">
        <summary>Strumenti avanzati</summary>
      <section className="admin-danger-zone" aria-labelledby="admin-reset-title">
        <div>
          <div className="eyebrow">Strumenti di test · solo Admin</div>
          <h2 id="admin-reset-title">Azzera i dati operativi</h2>
          <p>
            Elimina uscite, richieste, partecipazioni, dettagli privati, feedback,
            notifiche, eventi, email in coda e registro moderazione.
            Account, profili, preferenze, consensi e ruoli restano invariati.
          </p>
        </div>
        <button className="button button-danger" type="button" onClick={startReset}>
          Elimina tutti i dati operativi
        </button>
      </section>
      </details>

      {pendingAction && (
        <div className="admin-modal-backdrop" role="presentation">
          <section className={`admin-modal ${pendingAction.kind === "delete-user" ? "admin-delete-user-modal" : ""}`} role="dialog" aria-modal="true" aria-labelledby="admin-action-title">
            <div className="eyebrow">{pendingAction.kind === "delete-user" ? "Operazione irreversibile" : "Conferma moderazione"}</div>
            <h2 id="admin-action-title">
              {pendingAction.kind === "cancel-trip"
                ? `Annulla “${pendingAction.trip.title}”`
                : pendingAction.kind === "trip-visibility"
                  ? `${pendingAction.hidden ? "Oscura" : "Ripristina"} “${pendingAction.trip.title}”`
                  : pendingAction.kind === "delete-user"
                    ? `Elimina ${pendingAction.user.displayName}`
                    : `${pendingAction.nextStatus === "disabled" ? "Disabilita" : "Riattiva"} ${pendingAction.user.displayName}`}
            </h2>
            <p>
              {pendingAction.kind === "delete-user"
                ? "Account, profilo, foto, consensi, partecipazioni, feedback e uscite organizzate verranno eliminati definitivamente. L’azione sarà registrata senza conservare i dati identificativi dell’utente."
                : pendingAction.kind === "trip-visibility"
                  ? pendingAction.hidden
                    ? "L’uscita non comparirà più in Trova né nella pagina pubblica. Storico, feedback e audit resteranno integri e l’organizzatore verrà avvisato."
                    : "L’uscita tornerà visibile dove il suo stato e la data lo consentono. L’organizzatore verrà avvisato."
                  : "La motivazione verrà conservata nel registro amministrativo."}
            </p>
            <label>Motivazione
              <textarea maxLength={1000} rows={4} value={reason} onChange={(event) => setReason(event.target.value)} autoFocus />
            </label>
            {pendingAction.kind === "delete-user" && (
              <label>
                Scrivi <strong className="admin-confirmation-token">{ADMIN_DELETE_USER_CONFIRMATION}</strong> per continuare
                <input
                  autoComplete="off"
                  spellCheck={false}
                  value={deleteConfirmation}
                  onChange={(event) => setDeleteConfirmation(event.target.value)}
                />
              </label>
            )}
            <div className="admin-modal-actions">
              <button className="button button-secondary" disabled={submitting} type="button" onClick={() => {
                setPendingAction(null);
                setDeleteConfirmation("");
              }}>Indietro</button>
              <button
                className={`button ${pendingAction.kind === "trip-visibility" && !pendingAction.hidden ? "button-primary" : "button-danger"}`}
                disabled={
                  submitting
                  || reason.trim().length < 3
                  || (
                    pendingAction.kind === "delete-user"
                    && deleteConfirmation.trim().toUpperCase() !== ADMIN_DELETE_USER_CONFIRMATION
                  )
                }
                type="button"
                onClick={() => void confirmAction()}
              >
                {submitting
                  ? "Salvataggio…"
                  : pendingAction.kind === "delete-user"
                    ? "Elimina definitivamente"
                    : "Conferma"}
              </button>
            </div>
          </section>
        </div>
      )}


      {resetOpen && (
        <div className="admin-modal-backdrop" role="presentation">
          <section
            className="admin-modal admin-reset-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-reset-dialog-title"
            aria-describedby="admin-reset-warning"
          >
            <div className="eyebrow">Operazione irreversibile</div>
            <h2 id="admin-reset-dialog-title">Elimina tutti i dati operativi</h2>
            <p id="admin-reset-warning">
              Le uscite e ogni dato collegato verranno eliminati definitivamente.
              Gli utenti registrati e i loro profili saranno conservati.
            </p>
            {error && <Notice kind="error">{error}</Notice>}
            <label>
              Scrivi <strong className="admin-confirmation-token">{ADMIN_RESET_CONFIRMATION}</strong> per continuare
              <input
                autoComplete="off"
                autoFocus
                spellCheck={false}
                value={resetConfirmation}
                onChange={(event) => setResetConfirmation(event.target.value)}
              />
            </label>
            <div className="admin-modal-actions">
              <button
                className="button button-secondary"
                disabled={submitting}
                type="button"
                onClick={() => {
                  setResetOpen(false);
                  setResetConfirmation("");
                }}
              >
                Annulla
              </button>
              <button
                className="button button-danger"
                disabled={
                  submitting
                  || resetConfirmation.trim().toUpperCase() !== ADMIN_RESET_CONFIRMATION
                }
                type="button"
                onClick={() => void confirmReset()}
              >
                {submitting ? "Eliminazione…" : "Elimina definitivamente"}
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
