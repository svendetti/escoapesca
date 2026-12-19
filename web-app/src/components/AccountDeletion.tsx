import { useEffect, useState } from "react";
import { requireSupabase } from "../lib/supabase";
import { useAuth } from "../contexts/AuthContext";

type Request = { id: string; requestedAt: string };
type Pending = Request & { userId: string; displayName: string; status: "active" | "disabled" };

async function deletion<T>(action: "request" | "withdraw" | "status" | "pending" | "disable", id?: string) {
  const { data, error } = await requireSupabase().rpc("account_deletion", {
    p_action: action, p_request: id ?? null,
  });
  if (error) throw error;
  return data as T;
}

function date(iso: string) {
  return new Date(iso).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });
}

export function AccountDeletion() {
  const { isAdmin } = useAuth();
  const [request, setRequest] = useState<Request | null>();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  async function update(action: "request" | "withdraw" | "status") {
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      const current = await deletion<Request | null>(action, request?.id);
      setRequest(current);
      if (action === "withdraw" && !current) setNotice("Richiesta ritirata. Il tuo account resta attivo.");
    } catch {
      setRequest(undefined);
      setNotice("Non riesco a verificare lo stato della richiesta. Riprova o contattaci via email.");
    } finally {
      setConfirm(false);
      setBusy(false);
    }
  }

  return (
    <details className="lake-panel account-deletion" onToggle={event => {
      if (!event.currentTarget.open) setConfirm(false);
      else if (!isAdmin) void update("status");
    }}>
      <summary>Elimina account</summary>
      {isAdmin ? <p>Per un account amministratore contatta l’assistenza.</p> : request ? <>
        <p role="status"><strong>Richiesta inviata il {date(request.requestedAt)}.</strong> Puoi ritirarla
          finché il tuo account è attivo. Per assistenza scrivi a social@escoapesca.it.</p>
        <button type="button" className="button button-secondary" disabled={busy}
          onClick={() => void update("withdraw")}>Ritira richiesta</button>
      </> : request === null ? <>
        <p>La cancellazione è definitiva. Perderai profilo, foto, messaggi, partecipazioni e uscite
          organizzate. Anche i partecipanti perderanno l’accesso alle tue uscite.</p>
        <p>L’amministratore esaminerà la richiesta e disattiverà l’account prima di eliminarlo.
          Puoi ritirare la richiesta finché l’account è attivo.</p>
        {confirm ? <div className="deletion-actions" role="group" aria-label="Conferma richiesta">
          <button type="button" className="button button-secondary" disabled={busy}
            onClick={() => setConfirm(false)}>Annulla</button>
          <button type="button" className="button button-danger" disabled={busy}
            onClick={() => void update("request")}>Conferma e invia richiesta</button>
        </div> : <button type="button" className="button button-danger" disabled={busy}
          onClick={() => { setNotice(""); setConfirm(true); }}>Richiedi cancellazione</button>}
      </> : !busy && notice ? <button type="button" className="link-button"
        onClick={() => void update("status")}>Riprova</button> : null}
      <small role="status">{busy ? "Attendi…" : notice}</small>
      <p>Riceverai risposta entro un mese dalla richiesta. Se occorre una proroga, ti informeremo entro lo stesso termine.</p>
      <a href="https://www.escoapesca.it/elimina-account.html">Dati eliminati, tempi e richiesta via email</a>
    </details>
  );
}

export function DeletionQueue({ revision, onRefresh, onDelete }: {
  revision: object;
  onRefresh: () => void;
  onDelete: (user: {id: string; displayName: string}) => void;
}) {
  const [rows, setRows] = useState<Pending[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setBusy(true);
    setError("");
    void deletion<Pending[]>("pending")
      .then(items => { if (active) setRows(items); })
      .catch(() => { if (active) setError("Richieste di cancellazione non disponibili. Aggiorna per riprovare."); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [revision]);

  async function disable(item: Pending) {
    if (!window.confirm("Disabilitare " + item.displayName + "? Non potrà più ritirare la richiesta dall’app.")) return;
    setBusy(true);
    try {
      await deletion("disable", item.id);
      setRows(current => current.map(r => r.id === item.id ? { ...r, status: "disabled" } : r));
      onRefresh();
    } catch {
      setError("Richiesta non più disponibile o errore di rete. Aggiorna prima di procedere.");
    } finally {
      setBusy(false);
    }
  }
  if (error) return <p role="alert">{error}</p>;
  if (!rows.length) return null;
  return <details className="lake-panel" open>
    <summary>Cancellazioni richieste <span>{rows.length}</span></summary>
    {rows.map(item => <div key={item.id} className="safety-row">
      <strong>{item.displayName}</strong>
      <small>{date(item.requestedAt)} · ID utente {item.userId}</small>
      {item.status === "active" ?
        <button type="button" className="button button-secondary" disabled={busy}
          onClick={() => void disable(item)}>Disabilita per cancellazione</button> :
        <button type="button" className="button button-danger" disabled={busy}
          onClick={() => onDelete({ id: item.userId, displayName: item.displayName })}>Elimina definitivamente</button>}
    </div>)}
  </details>;
}
