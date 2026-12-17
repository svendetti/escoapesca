import { MatchAlerts } from "../components/Community";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Notice } from "../components/Notice";
import { PushNotificationPanel } from "../components/PushNotificationPanel";
import { readableError } from "../lib/errors";
import {
  deleteNotifications,
  loadNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  notificationCopy,
} from "../lib/notifications";
import type { AppNotification } from "../types/domain";

const dateFormatter = new Intl.DateTimeFormat("it-IT", {
  day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
});

export function NotificationsPage() {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [removing, setRemoving] = useState<string[]>([]);
  const [bulk, setBulk] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [preferences, setPreferences] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let revision = 0;
    const load = () => {
      const current = ++revision;
      void loadNotifications()
        .then((loaded) => { if (active && current === revision) setNotifications(loaded); })
        .catch((caught) => { if (active && current === revision) setError(readableError(caught)); })
        .finally(() => { if (active) setLoading(false); });
    };
    load();
    window.addEventListener("escoapesca:notifications-updated", load);
    return () => {
      active = false;
      window.removeEventListener("escoapesca:notifications-updated", load);
    };
  }, []);

  async function readOne(notificationId: string) {
    if (notifications.find(item => item.id === notificationId)?.readAt) return;
    const readAt = new Date().toISOString();
    setNotifications((current) => current.map((notification) => (
      notification.id === notificationId && !notification.readAt
        ? { ...notification, readAt }
        : notification
    )));
    try { await markNotificationRead(notificationId); }
    catch (caught) { setError(readableError(caught)); }
  }

  async function readAll() {
    setMarkingAll(true);
    setError(null);
    try {
      const readAt = await markAllNotificationsRead();
      setNotifications((current) => current.map((notification) => (
        notification.readAt ? notification : { ...notification, readAt }
      )));
    } catch (caught) {
      setError(readableError(caught));
    } finally {
      setMarkingAll(false);
    }
  }

  async function remove() {
    setDeleting(true);
    setError(null);
    try {
      await deleteNotifications(removing);
      setNotifications(current => current.filter(item => !removing.includes(item.id)));
      setRemoving([]);
    } catch (caught) {
      setError(readableError(caught));
    } finally {
      setDeleting(false);
    }
  }

  if (loading) return <div className="page-status">Caricamento notifiche…</div>;
  const readIds = notifications.filter(item => item.readAt).map(item => item.id);
  const unread = notifications.length - readIds.length;
  const busy = deleting || markingAll;
  const confirmRemoval = (
    <div className="inbox-confirm" role="group" aria-label="Conferma eliminazione">
      <strong>{removing.length === 1 ? "Eliminare questa notifica?" : "Eliminare le " + removing.length + " notifiche lette?"}</strong>
      <button type="button" className="button button-secondary" disabled={busy} onClick={() => setRemoving([])}>Annulla</button>
      <button type="button" className="button button-danger" disabled={busy} onClick={() => void remove()}>
        {deleting ? "Elimino…" : "Elimina"}
      </button>
    </div>
  );

  return (
    <section className="page-narrow notifications-page">
      <div className="notifications-heading">
        <h1>Notifiche</h1>
        <button className="link-button" type="button" aria-expanded={preferences}
          onClick={() => setPreferences(value => !value)}>Impostazioni {preferences ? "−" : "+"}</button>
      </div>
      {preferences && <><PushNotificationPanel /><MatchAlerts /></>}
      {!!notifications.length && <div className="inbox-actions">
        {unread > 0 && <button className="link-button" type="button" disabled={busy} onClick={() => void readAll()}>
          {markingAll ? "Aggiornamento…" : "Segna tutte come lette"}
        </button>}
        {readIds.length > 0 && <button type="button" className="link-button" disabled={busy}
          onClick={() => { setBulk(true); setRemoving(readIds); }}>Elimina lette ({readIds.length})</button>}
      </div>}
      {error && <Notice kind="error">{error}</Notice>}
      {bulk && removing.length > 0 && confirmRemoval}
      {!error && !notifications.length && <div className="empty-state"><h2>Nessuna notifica</h2></div>}
      <div className="notification-list" aria-live="polite">
        {notifications.map(item => {
          const copy = notificationCopy(item);
          const content = <>
            <div className="notification-card-heading">
              <strong>{copy.title}</strong>
              {!item.readAt && <span>Nuova</span>}
            </div>
            <p>{copy.message}</p>
            <time dateTime={item.createdAt}>{dateFormatter.format(new Date(item.createdAt))}</time>
          </>;
          return (
            <article key={item.id} className={`notification-card${item.readAt ? "" : " unread"}`}>
              {copy.target ? (
                <Link className="inbox-item" to={copy.target} onClick={() => void readOne(item.id)}>{content}</Link>
              ) : (
                <button className="inbox-item" type="button" onClick={() => void readOne(item.id)}>{content}</button>
              )}
              <button className="inbox-remove" aria-label={`Elimina notifica ${copy.title}`}
                title="Elimina notifica" type="button" disabled={busy} onClick={() => { setBulk(false); setRemoving([item.id]); }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                  strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 6h18M9 6V3h6v3m4 0-1 14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L5 6m5 4v7m4-7v7" />
                </svg>
              </button>
              {!bulk && removing[0] === item.id && confirmRemoval}
            </article>
          );
        })}
      </div>
    </section>
  );
}
