import { useLocation, useSearchParams } from "react-router-dom";
import { ideaDraft, type IdeaSeed } from "../lib/tripIdeas";
import { readDraft, storeDraft, draftKey } from "../lib/tripDraft";
import { automaticTripTitle, formatTripSchedule, selectedTechniques } from "../lib/tripExperience";
import { findCoastalZone, isLazioCoastalProvince } from "../lib/lazioCoastalZones";
import { TripCover } from "../components/TripCover";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import { Notice } from "../components/Notice";
import { TripForm } from "../components/TripForm";
import { useAuth } from "../contexts/AuthContext";
import { readableError } from "../lib/errors";
import { loadProfile } from "../lib/profile";
import { createFishingTrip, loadFishingTechniques, loadFishingTrip, tripToValues } from "../lib/trips";
import { hasErrors, validateTrip, tripDateTimes } from "../lib/validation";
import { EMPTY_TRIP } from "../types/domain";
import type { CatalogItem, FieldErrors, TripValues } from "../types/domain";

export function CreateTripPage() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const source = params.get("duplica");
  const state = useLocation().state;
  const idea: IdeaSeed | undefined = !source && state?.owner === user?.id ? state?.idea : undefined;
  const key = draftKey(user?.id ?? "", idea ? `idea:${idea.zone}:${idea.techniqueId}:${idea.startsAt}` : source);
  const [favorites, setFavorites] = useState<number[]>([]);
  const [defaults, setDefaults] = useState<TripValues>(EMPTY_TRIP);
  const [draft, setDraft] = useState("");
  const [preview, setPreview] = useState(false);
  const [values, setValues] = useState<TripValues>(EMPTY_TRIP);
  const [techniques, setTechniques] = useState<CatalogItem[]>([]);
  const [errors, setErrors] = useState<FieldErrors<TripValues>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [createdTrip, setCreatedTrip] = useState<{ id: string; publicCode: string } | null>(null);
  const [notice, setNotice] = useState<{ kind: "error" | "success" | "info"; text: string } | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;

    setLoading(true);
    setPreview(false);
    setCreatedTrip(null);
    setDraft("");
    setNotice(null);
    void Promise.all([
      loadFishingTechniques(),
      loadProfile(user.id),
      source ? loadFishingTrip(user.id, source).catch(() => null) : null,
    ])
      .then(([catalog, profile, copy]) => {
        if (!active) return;
        setTechniques(catalog);
        setProfileReady(Boolean(profile.completedAt));
        setFavorites(profile.values.techniqueIds);
        const technique = catalog.find((item) => profile.values.techniqueIds.includes(item.id));
        const water = profile.values.waterType === "both" ? "" : profile.values.waterType;
        const zone = water === "sea" ? (findCoastalZone(profile.values.municipalityName)?.value ?? "") : "";
        const base: TripValues = {
          ...EMPTY_TRIP,
          techniqueId: technique?.id ?? "",
          waterType: water,
          provinceCode:
            water === "sea" && !isLazioCoastalProvince(profile.values.provinceCode)
              ? "RM"
              : profile.values.provinceCode || "RM",
          publicZone: zone,
          title: automaticTripTitle(technique?.label ?? "", zone),
        };
        setDefaults(base);
        const saved = readDraft(key);
        if (saved) {
          setValues(saved);
          setDraft("Bozza ripristinata · Controlla le indicazioni pubbliche");
        } else if (idea) {
          const suggestion = ideaDraft(idea, catalog, Date.now());
          setValues(suggestion ?? base);
          setNotice({
            kind: "info",
            text: suggestion
              ? "Personalizza la tua uscita. Prima di pubblicare verifica il regolamento della zona per la data, la tecnica e il gruppo scelti."
              : "Idea scaduta. Torna in Esplora per trovare altre idee o compila una nuova uscita.",
          });
        } else if (copy && !copy.hiddenByAdminAt) {
          setValues({ ...tripToValues(copy), date: "", endDate: "", publicMeetingPoint: "" });
          setNotice({
            kind: "info",
            text: "Copia pronta. Scegli la nuova data e ricontrolla i dettagli. Il punto d’incontro e gli inviti restano esclusi.",
          });
        } else {
          setValues(base);
          if (source)
            setNotice({ kind: "error", text: "Copia non disponibile. Puoi creare una nuova uscita." });
        }
      })
      .catch((caught) => active && setNotice({ kind: "error", text: readableError(caught) }))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [user?.id, key, source, idea]);

  function changeValues(nextValues: TripValues) {
    setValues(nextValues);
    setDraft(storeDraft(key, nextValues) ? "Bozza nella scheda · Incontro escluso" : "Bozza non salvata");
    setErrors((current) => {
      const nextErrors = { ...current };
      for (const key of Object.keys(nextErrors) as Array<keyof TripValues>) {
        if (nextValues[key] !== values[key]) nextErrors[key] = undefined;
      }
      return nextErrors;
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !profileReady) return;

    const nextErrors = validateTrip(values);
    setErrors(nextErrors);
    if (hasErrors(nextErrors)) {
      setPreview(false);
      setNotice({ kind: "error", text: "Controlla i campi evidenziati." });
      return;
    }

    if (!preview) {
      setNotice(null);
      setPreview(true);
      window.scrollTo(0, 0);
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      const created = await createFishingTrip(user.id, values);
      storeDraft(key, null);
      setDraft("");
      setPreview(false);
      setCreatedTrip(created);
      setNotice({
        kind: "success",
        text: "Uscita pubblicata. Condividila per trovare i primi compagni di pesca.",
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (caught) {
      setNotice({ kind: "error", text: readableError(caught) });
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="page-status">Preparazione del modulo…</div>;

  if (!profileReady) {
    return (
      <section className="page-narrow auth-card center-card">
        <div className="eyebrow">Prima il profilo</div>
        <h1>Completa il profilo pescatore</h1>
        <p>Per proporre un’uscita servono almeno tecnica, livello e disponibilità.</p>
        {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}
        <Link className="button button-primary" to="/profilo">
          Completa il profilo
        </Link>
      </section>
    );
  }

  if (createdTrip) {
    return (
      <section className="page-narrow auth-card center-card">
        <div className="success-mark" aria-hidden="true">
          ✓
        </div>
        <h1>Uscita creata</h1>
        {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}
        <p>I dettagli precisi di un’uscita protetta non sono salvati nella parte pubblica.</p>
        <div className="button-stack">
          <Link className="button button-primary" to={`/uscite/${createdTrip.id}`}>
            Gestisci l’uscita
          </Link>
          <Link className="button button-secondary" to={`/uscite/${createdTrip.id}/inviti`}>
            Invita e condividi
          </Link>
          <Link className="button button-secondary" to="/mie-uscite">
            Le mie uscite
          </Link>
          <button
            className="button button-secondary"
            type="button"
            onClick={() => {
              setValues(defaults);
              setCreatedTrip(null);
              setNotice(null);
            }}
          >
            Crea un’altra uscita
          </button>
        </div>
      </section>
    );
  }

  const times = tripDateTimes(values);
  if (preview && times) {
    const technique = techniques.find((t) => t.id === values.techniqueId)?.label ?? "";
    return (
      <section className="page-narrow">
        <h1>Anteprima pubblica</h1>
        <article className="lake-panel preview-card">
          <TripCover technique={technique} water={values.waterType} priority />
          <p>
            {selectedTechniques(values).map(id => techniques.find(t => t.id === id)?.label).join(", ")} · {values.waterType === "sea" ? "Mare" : "Acqua dolce"} ·{" "}
            {values.tripType === "protected" ? "Spot protetto" : "Uscita libera"}
          </p>
          <h2>{values.title}</h2>
          <strong>
            {formatTripSchedule(times.startsAt.toISOString(), times.endsAt.toISOString(), times.endPrecision)}
          </strong>
          <p>
            {values.publicZone} · {values.provinceCode} · {Number(values.maxParticipants) - 1}{" "}
            {Number(values.maxParticipants) === 2 ? "posto" : "posti"} oltre a te
          </p>
          <p>
            {
              {
                any: "Tutti i livelli",
                beginner: "Principiante",
                intermediate: "Intermedio",
                expert: "Esperto",
              }[values.recommendedLevel]
            }
          </p>
          <p className="preserve-lines">{values.description}</p>
          {values.tripType === "free" && <p>{values.publicMeetingPoint}</p>}
        </article>
        {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}
        <form className="button-stack" onSubmit={(event) => void submit(event)}>
          <button type="submit" className="button button-primary" disabled={saving}>
            {saving ? "Pubblicazione…" : "Pubblica l’uscita"}
          </button>
          <button
            type="button"
            className="button button-secondary"
            disabled={saving}
            onClick={() => setPreview(false)}
          >
            Modifica
          </button>
        </form>
      </section>
    );
  }
  return (
    <section className="page-wide">
      <div className="profile-heading">
        <div>
          <div className="eyebrow">Proponi un’uscita</div>
          <h1>Andiamo a pesca?</h1>
          <p>Scegli tecnica, data e zona. Prima di pubblicare vedrai l’anteprima.</p>
        </div>
        {draft && (
          <div className="draft-tools">
            <small>{draft}</small>
            <button
              type="button"
              className="link-button"
              onClick={() => {
                if (!window.confirm("Eliminare la bozza e ricominciare?")) return;
                storeDraft(key, null);
                setDraft("");
                setValues(defaults);
                setNotice(null);
                setErrors({});
              }}
            >
              Elimina bozza
            </button>
          </div>
        )}
      </div>

      {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}

      <TripForm
        values={values}
        techniques={techniques}
        errors={errors}
        saving={saving}
        favorites={favorites}
        startAtFirst={values === defaults}
        submitLabel="Vedi anteprima"
        savingLabel="Pubblicazione…"
        onChange={changeValues}
        onSubmit={(event) => void submit(event)}
      />
    </section>
  );
}
