import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { community } from "../lib/community";
import { requireSupabase } from "../lib/supabase";

export function ContentReport({ trip, message }: { trip: string; message?: number }) {
  const [reason, setReason] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  async function submit() {
    if (busy || reason.trim().length < 5) return;
    setBusy(true);
    setStatus("");
    try {
      const { data, error } = await requireSupabase().rpc("content_safety", {
        p_action: message == null ? "trip" : "message", p_trip: trip,
        p_message: message ?? null, p_reason: reason.trim(),
      });
      if (error) {
        if (error.code === "22023") {
          setStatus("Puoi inviare fino a 5 segnalazioni in 24 ore. Per urgenze scrivi a social@escoapesca.it.");
          return;
        }
        throw error;
      }
      setReason("");
      setSent(true);
      setStatus(data ? "Segnalazione inviata alla moderazione." : "Segnalazione già in esame.");
    } catch {
      setStatus("Invio non riuscito. Riprova o scrivi a social@escoapesca.it.");
    } finally {
      setBusy(false);
    }
  }
  return <details className="fisher-tools">
    <summary>{message == null ? "Segnala uscita" : "Segnala messaggio"}</summary>
    {!sent && <>
      <label>Motivo della segnalazione (almeno 5 caratteri)
        <textarea value={reason} disabled={busy} rows={2} maxLength={500}
          onChange={event => setReason(event.target.value)} />
      </label>
      <p>{message != null && "I moderatori vedranno questo messaggio. "}Evita dati privati e coordinate.</p>
      <button type="button" className="button button-secondary" disabled={busy || reason.trim().length < 5}
        onClick={() => void submit()}>{busy ? "Invio…" : "Invia segnalazione"}</button>
    </>}
    <small role="status">{status}</small>
  </details>;
}

type Stats = {
  level: "beginner" | "intermediate" | "expert" | null;
  blocked: boolean;
  techniques: string | null;
  joined: number;
  organized: number;
  reviews: number;
};
const levels = { beginner: "Principiante", intermediate: "Intermedio", expert: "Esperto" };

export function FisherActions({ trip, target, name }: { trip: string; target: string; name: string }) {
  const { user } = useAuth();
  const [stats, setStats] = useState<Stats>();
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  if (!user || target === user.id) return null;
  async function act(action: "profile" | "unblock" | "block" | "report") {
    if (busy) return;
    if (
      action === "block" &&
      !window.confirm(
        "Bloccare " +
          name +
          "? Non riceverete nuove richieste, inviti o messaggi reciproci. Le partecipazioni già accettate restano valide.",
      )
    )
      return;
    setBusy(true);
    setNote("");
    try {
      if (action === "profile") setStats(await community<Stats>(action, trip, target));
      else {
        await community(action, trip, target, reason.trim());
        if (action === "report") {
          setReason("");
          setNote("Segnalazione inviata alla moderazione.");
        } else {
          setStats((current) => current && { ...current, blocked: action === "block" });
          setNote(action === "block" ? "Pescatore bloccato." : "Blocco rimosso.");
          window.dispatchEvent(new Event("community-change"));
        }
      }
    } catch {
      setNote("Operazione non riuscita. Riprova più tardi.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <details
      className="fisher-tools"
      onToggle={(e) => {
        if (e.currentTarget.open) void act("profile");
      }}
    >
      <summary aria-label={"Profilo e sicurezza di " + name}>Profilo e sicurezza</summary>
      {stats && (
        <>
          <p>{[stats.level && levels[stats.level], stats.techniques].filter(Boolean).join(" · ")}</p>
          <p>
            Uscite concluse · Organizzate {stats.organized} · Come partecipante {stats.joined}
          </p>
          <p>Conferme dai partecipanti a fine uscita · {stats.reviews}</p>
          <button
            className="link-button"
            type="button"
            disabled={busy}
            onClick={() => void act(stats.blocked ? "unblock" : "block")}
          >
            {stats.blocked ? "Sblocca" : "Blocca pescatore"}
          </button>
        </>
      )}
      <details>
        <summary>Segnala pescatore</summary>
        <label>
          Cosa è successo? Evita dati privati.
          <textarea rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        <button
          type="button"
          className="button button-secondary"
          disabled={busy || reason.trim().length < 5}
          onClick={() => void act("report")}
        >
          Invia segnalazione
        </button>
      </details>
      <small role="status">{busy ? "Attendi…" : note}</small>
    </details>
  );
}

type Entry = {
  id: string;
  name: string;
  reason?: string;
  target_id?: string;
  trip_id?: string;
  created_at?: string;
  kind?: "message" | "trip" | "user";
  title?: string;
  body?: string | null;
  hidden?: boolean;
};
export function SafetyList({ admin = false, memberLink, revision, onResolved, onHide }: {
  admin?: boolean;
  memberLink?: (id: string, name: string) => ReactNode;
  revision?: object;
  onResolved?: () => void;
  onHide?: (trip: {id: string; title: string}) => void;
}) {
  const [items, setItems] = useState<Entry[]>([]);
  const [status, setStatus] = useState("");
  const failure = "Servizio non disponibile. Riapri per riprovare.";
  const request = useRef(0);
  const refresh = useCallback(async (id?: string, remove = false) => {
    const current = ++request.current;
    setStatus("Caricamento…");
    try {
      let result: Entry[];
      if (admin) {
        if (id && !remove) await community("resolve", undefined, id);
        const { data, error } = await requireSupabase().rpc("content_safety", {
          p_action: remove ? "remove" : "list", p_report: remove ? id : null,
        });
        if (error) throw error;
        result = data;
      } else {
        if (id) await community("unblock", undefined, id);
        result = await community<Entry[]>("blocks");
      }
      if (current !== request.current) return;
      setItems(result);
      setStatus("");
      return true;
    } catch {
      if (current === request.current) setStatus(failure);
    }
  }, [admin]);
  useEffect(() => {
    if (admin) void refresh();
    return () => { request.current++; };
  }, [admin, refresh, revision]);
  return (
    <details open={admin || undefined}
      className="lake-panel"
      onToggle={(e) => {
        if (e.currentTarget.open && (!admin || status === failure)) void refresh();
      }}
    >
      <summary>{admin ? <>Segnalazioni aperte <span>{status === failure ? "Da verificare" : status ? "…" : items.length}</span></> : "Pescatori bloccati"}</summary>
      {status ||
        (!items.length && <p>{admin ? "Nessuna segnalazione aperta." : "Non hai bloccato nessuno."}</p>)}
      {items.map((item) => (
        <div key={item.id} className="safety-row">
          {admin && item.target_id && memberLink ? memberLink(item.target_id, item.name) : <strong>{item.name}</strong>}
          {admin && (
            <>
              <small>
                {item.kind === "message" ? "Messaggio" : item.kind === "trip" ? "Uscita" : "Pescatore"}
                {" · "}{new Date(item.created_at!).toLocaleDateString("it-IT")} · {item.title}
              </small>
              {item.kind === "message" && <blockquote>{item.body ?? "Messaggio rimosso o scaduto."}</blockquote>}
              <p>{item.reason}</p>
              <Link to={"/uscite/" + item.trip_id}>Apri uscita</Link>
              {item.kind === "trip" && !item.hidden && onHide && <button type="button"
                className="button button-danger" disabled={!!status}
                onClick={() => onHide({ id: item.trip_id!, title: item.title! })}>Oscura uscita</button>}
              {item.kind === "message" && item.body && <button type="button"
                className="button button-danger" disabled={!!status} onClick={() => {
                  if (window.confirm("Rimuovere il messaggio per tutto il gruppo e chiudere la segnalazione?"))
                    void refresh(item.id, true).then(ok => { if (ok) onResolved?.(); });
                }}>Rimuovi messaggio</button>}
            </>
          )}
          <button
            disabled={!!status}
            className="button button-secondary"
            type="button"
            onClick={() => void refresh(item.id).then(ok => { if (admin && ok) onResolved?.(); })}
          >
            {admin ? "Chiudi segnalazione" : "Sblocca"}
          </button>
        </div>
      ))}
    </details>
  );
}

export function MatchAlerts() {
  const [enabled, setEnabled] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function update(next?: boolean) {
    setBusy(true);
    setFailed(false);
    try {
      setEnabled(
        await community<boolean>(
          "alerts",
          undefined,
          undefined,
          next === undefined ? undefined : next ? "on" : "off",
        ),
      );
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void update();
  }, []);
  return (
    <section className="lake-panel">
      <label className="match-toggle">
        <input
          type="checkbox"
          checked={enabled ?? false}
          disabled={busy || enabled === undefined}
          onChange={(e) => void update(e.target.checked)}
        />{" "}
        Nuove uscite per te
      </label>
      <p>
        Al massimo un avviso ogni 24 ore per provincia, acqua e tecniche del{" "}
        <Link to="/profilo">tuo profilo</Link>. Anche sul telefono se hai attivato le notifiche push.
      </p>
      {failed && (
        <button className="link-button" onClick={() => void update()}>
          Preferenza non disponibile · Riprova
        </button>
      )}
    </section>
  );
}

type Message = { id: number; mine: boolean; name: string; sent_at: string; body: string };
export function GroupChat({ trip, end }: { trip: string; end: string }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const serial = useRef(0);
  const sending = useRef(false);
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    let reading = false;
    async function read() {
      if (document.hidden || sending.current || reading) return;
      if (Date.now() >= Date.parse(end)) {
        setMessages([]);
        setStatus("Chat chiusa.");
        return;
      }
      reading = true;
      const request = ++serial.current;
      try {
        const rows = await community<Message[]>("chat", trip);
        if (request === serial.current) {
          setMessages(rows);
          setStatus("");
        }
      } catch {
        if (request === serial.current) {
          setMessages([]);
          setStatus("Chat non disponibile.");
        }
      } finally {
        reading = false;
      }
    }
    void read();
    const timer = window.setInterval(read, 10000);
    window.addEventListener("community-change", read);
    document.addEventListener("visibilitychange", read);
    return () => {
      serial.current++;
      clearInterval(timer);
      window.removeEventListener("community-change", read);
      document.removeEventListener("visibilitychange", read);
    };
  }, [open, trip, end]);
  const last = messages.at(-1)?.id;
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [last]);
  async function send() {
    if (sending.current || !input.trim()) return;
    const request = ++serial.current;
    sending.current = true;
    setBusy(true);
    try {
      const rows = await community<Message[]>("send", trip, undefined, input.trim());
      if (request === serial.current) {
        setMessages(rows);
        setStatus("");
      }
      setInput("");
    } catch {
      setStatus("Invio non riuscito. Controlla la connessione o riprova tra un minuto.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  return (
    <details
      className="lake-panel"
      onToggle={(e) => {
        setOpen(e.currentTarget.open);
        if (!e.currentTarget.open) setMessages([]);
      }}
    >
      <summary>Chat del gruppo</summary>
      {open && (
        <>
          <p>
            Solo per il gruppo confermato, fino al termine dell’uscita. Ultimi 50 messaggi. Usa i dettagli
            privati per lo spot.
          </p>
          <div role="log" aria-label="Messaggi" ref={log} className="lake-log">
            {messages.map((m) => (
              <div key={m.id} className={m.mine ? "mine" : ""}>
                <small>
                  {m.mine ? "Tu" : m.name} ·{" "}
                  {new Date(m.sent_at).toLocaleString("it-IT", {
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </small>
                <div>{m.body}</div>
                {!m.mine && <ContentReport trip={trip} message={m.id} />}
              </div>
            ))}
          </div>
          <form
            className="lake-send"
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <input
              aria-label="Messaggio al gruppo"
              placeholder="Scrivi al gruppo"
              disabled={busy}
              value={input}
              maxLength={500}
              onChange={(e) => setInput(e.target.value)}
            />
            <button className="button button-primary" disabled={busy || !input.trim()}>
              Invia
            </button>
          </form>
          <small role="status">{status}</small>
        </>
      )}
    </details>
  );
}
