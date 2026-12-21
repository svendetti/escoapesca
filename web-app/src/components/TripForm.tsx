import { localDay } from "../lib/locality";
import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { CoastalZoneCombobox } from "./CoastalZoneCombobox";
import { FormError } from "./FormError";
import { Notice } from "./Notice";
import { techniqueGroups } from "../lib/techniqueGroups";
import { TechniqueOptions } from "./TechniqueOptions";
import { TechniquePicker } from "./TechniquePicker";
import { LAZIO_PROVINCES } from "../types/domain";
import type { CatalogItem, FieldErrors, TripValues } from "../types/domain";
import {
  LAZIO_COASTAL_PROVINCES,
  findCoastalZone,
  isLazioCoastalProvince,
} from "../lib/lazioCoastalZones";
import { automaticTripTitle, zoneFieldLabel, selectedTechniques, toggleTechnique } from "../lib/tripExperience";

type TripFormProps = {
  favorites?: number[];
  values: TripValues;
  techniques: CatalogItem[];
  errors: FieldErrors<TripValues>;
  saving: boolean;
  submitLabel: string;
  savingLabel: string;
  onChange: (values: TripValues) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

function followingDate(value: string) {
  if (!value) return "";
  const date = new Date(value + "T12:00:00");
  if (Number.isNaN(date.getTime())) return "";
  date.setDate(date.getDate() + 1);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

export function TripForm({
  favorites,
  values,
  techniques,
  errors,
  saving,
  submitLabel,
  savingLabel,
  onChange,
  onSubmit,
}: TripFormProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const pendingInvalidFocus = useRef(false);
  const formId = useId();
  const errorId = (field: keyof TripValues) => `${formId}-${field}-error`;
  function fieldErrorProps(field: keyof TripValues) {
    return { "aria-invalid": Boolean(errors[field]), "aria-describedby": errors[field] ? errorId(field) : undefined };
  }
  useEffect(() => {
    if (!pendingInvalidFocus.current) return;
    pendingInvalidFocus.current = false;
    const first = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (first) {
      const disclosure = first.closest("details");
      if (disclosure) disclosure.open = true;
      first.focus({ preventScroll: true });
      first.scrollIntoView({ block: "center", behavior: "instant" });
    }
  }, [errors]);

  function titleFor(next: TripValues) {
    const technique = techniques.find((item) => item.id === next.techniqueId)?.label ?? "";
    return automaticTripTitle(technique, next.publicZone);
  }

  function change(next: TripValues) {
    onChange(next.titleIsCustom ? next : { ...next, title: titleFor(next) });
  }

  function updateText(event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) {
    const { name, value } = event.target;
    const nextValue = name === "maxParticipants"
      ? value === "" ? "" : Number(value)
      : value;
    let next = { ...values, [name]: nextValue } as TripValues;

    if (name === "tripType" && value === "protected") next.publicMeetingPoint = "";
    if (name === "waterType" && value !== values.waterType) {
      next.publicZone = "";
      if (value === "sea" && !isLazioCoastalProvince(values.provinceCode)) next.provinceCode = "RM";
    }
    if (name === "provinceCode" && values.waterType === "sea" && value !== values.provinceCode) {
      const selectedZone = findCoastalZone(values.publicZone);
      if (selectedZone && selectedZone.provinceCode !== value) next.publicZone = "";
    }
    if (name === "endMode" && value !== values.endMode) {
      if (value === "flexible") {
        next.endDate = "";
        next.endTime = "";
      } else if (value === "same_day") {
        next.endDate = "";
        next.endTime = values.endTime || "12:00";
      } else {
        next.endDate = values.endDate || followingDate(values.date);
        next.endTime = "";
      }
    }
    change(next);
  }

  function updateCoastalZone(publicZone: string, provinceCode?: string) {
    change({
      ...values,
      publicZone,
      ...(provinceCode ? { provinceCode } : {}),
    });
  }

  const provinceOptions = values.waterType === "sea" ? LAZIO_COASTAL_PROVINCES : LAZIO_PROVINCES;
  const ids = selectedTechniques(values);
  const [photoGroup, setPhotoGroup] = useState("Tutte");
  const groups = techniqueGroups(techniques);
  const visible = groups.find(group => group.label === photoGroup)?.items ?? techniques;
  const toggle = (id: number) => change(toggleTechnique(values, id));
  const proposedTitle = values.title || titleFor(values);

  return (
    <form ref={formRef} className="profile-form trip-create-form" onSubmit={(event) => { pendingInvalidFocus.current = true; onSubmit(event); }} noValidate>
      <fieldset>
        <legend>Che uscita proponi</legend>
        <p>Puoi scegliere più tecniche. La prima compare nel titolo automatico.</p>
        {groups.length > 1 && (
          <div className="technique-filters" role="group" aria-label="Filtra le immagini per categoria">
            {["Tutte", ...groups.map(group => group.label)].map(label => (
              <button type="button" key={label} aria-pressed={photoGroup === label}
                onClick={() => setPhotoGroup(label)}>{label}</button>
            ))}
          </div>
        )}
        <TechniquePicker key={photoGroup} techniques={visible} favorites={favorites} selected={values.techniqueId}
          extras={values.extraTechniqueIds} onSelect={toggle} />
        {ids.length > 0 && (
          <div className="technique-selections" role="group" aria-label="Tecniche selezionate">
            {ids.map(id => {
              const label = techniques.find(item => item.id === id)?.label;
              return <button type="button" key={id}
                aria-label={`Rimuovi ${label}`} onClick={() => toggle(id)}>{label} ×</button>;
            })}
          </div>
        )}
        <div className="form-grid">
          <label>
            {ids.length ? "Aggiungi tecnica" : "Tecnica"}
            <select name="techniqueId" {...fieldErrorProps("techniqueId")} value=""
              disabled={ids.length === techniques.length && ids.length > 0}
              onChange={event => {
                if (!event.target.value) return;
                const id = Number(event.target.value);
                if (!visible.some(item => item.id === id)) setPhotoGroup("Tutte");
                toggle(id);
              }}>
              <option value="">{ids.length === techniques.length && ids.length ? "Tutte selezionate" : "Seleziona"}</option>
              <TechniqueOptions techniques={techniques.filter(item => !ids.includes(item.id))} />
            </select>
            <FormError id={errorId("techniqueId")} message={errors.techniqueId} />
          </label>
          <label>
            Tipo di acqua
            <select name="waterType" {...fieldErrorProps("waterType")} value={values.waterType} onChange={updateText}>
              <option value="">Seleziona</option>
              <option value="sea">Mare</option>
              <option value="freshwater">Acqua dolce</option>
            </select>
            <FormError id={errorId("waterType")} message={errors.waterType} />
          </label>
        </div>
        <div className="choice-group">
          <span className="group-label">Visibilità della località</span>
          <div className="trip-type-grid">
            <label className={"trip-type-card " + (values.tripType === "protected" ? "selected" : "")}>
              <input type="radio" name="tripType" {...fieldErrorProps("tripType")} value="protected" checked={values.tripType === "protected"} onChange={updateText} />
              <span><strong>Uscita protetta</strong><small>Pubblica solo la zona. Scelta consigliata.</small></span>
            </label>
            <label className={"trip-type-card " + (values.tripType === "free" ? "selected" : "")}>
              <input type="radio" name="tripType" {...fieldErrorProps("tripType")} value="free" checked={values.tripType === "free"} onChange={updateText} />
              <span><strong>Uscita libera</strong><small>Puoi aggiungere indicazioni pubbliche.</small></span>
            </label>
          </div>
        </div>
      </fieldset>

      <fieldset>
        <legend>Quando</legend>
        {favorites && <>
          <div className="quick-picks">
            {["Oggi","Domani","Dopodomani"].map((label,i)=><button type="button" key={label} aria-pressed={values.date===localDay(i)}
              onClick={()=>change({...values,date:localDay(i)})}>{label}</button>)}
          </div>
          <div className="quick-picks">
            {[["Alba","06:00"],["Mattina","09:00"],["Pomeriggio","15:00"],["Tramonto","18:00"]].map(([label,time])=>
              <button type="button" key={time} aria-pressed={values.startTime===time} onClick={()=>change({...values,startTime:time})}>{label} · {time}</button>)}
          </div>
        </>}
        <div className="trip-schedule-grid">
          <label>
            Data di inizio
            <input type="date" name="date" {...fieldErrorProps("date")} value={values.date} onChange={updateText} />
            <FormError id={errorId("date")} message={errors.date} />
          </label>
          <label>
            Ora di inizio
            <input type="time" name="startTime" {...fieldErrorProps("startTime")} value={values.startTime} onChange={updateText} />
            <FormError id={errorId("startTime")} message={errors.startTime} />
          </label>
          <label>
            Quando finisce?
            <select name="endMode" {...fieldErrorProps("endMode")} value={values.endMode} onChange={updateText}>
              <option value="flexible">In giornata, senza orario</option>
              <option value="same_day">Lo stesso giorno, a un’ora precisa</option>
              <option value="another_day">Un altro giorno</option>
            </select>
          </label>
          {values.endMode === "same_day" && (
            <label>
              Ora di fine
              <input type="time" name="endTime" {...fieldErrorProps("endTime")} value={values.endTime} onChange={updateText} />
              <FormError id={errorId("endTime")} message={errors.endTime} />
            </label>
          )}
          {values.endMode === "another_day" && (
            <>
              <label>
                Giorno di fine
                <input min={values.date || undefined} type="date" name="endDate" {...fieldErrorProps("endDate")} value={values.endDate} onChange={updateText} />
                <FormError id={errorId("endDate")} message={errors.endDate} />
              </label>
              <label>
                Ora di fine <span className="optional">opzionale</span>
                <input type="time" name="endTime" {...fieldErrorProps("endTime")} value={values.endTime} onChange={updateText} />
                <span className="field-help">Se la lasci vuota, non mostreremo un orario preciso.</span>
                <FormError id={errorId("endTime")} message={errors.endTime} />
              </label>
            </>
          )}
        </div>
        {values.endMode === "flexible" && <p className="field-help schedule-friendly-copy">Finché ne abbiamo voglia.</p>}
      </fieldset>

      <fieldset>
        <legend>Dove</legend>
        <div className="form-grid">
          <label>
            {zoneFieldLabel(values.waterType)}
            {values.waterType === "sea" ? (
              <CoastalZoneCombobox
                error={errors.publicZone}
                errorId={errorId("publicZone")}
                value={values.publicZone}
                provinceCode={values.provinceCode}
                onChange={updateCoastalZone}
              />
            ) : (
              <input
                name="publicZone" {...fieldErrorProps("publicZone")}
                maxLength={160}
                value={values.publicZone}
                onChange={updateText}
                placeholder={values.waterType === "freshwater" ? "Es. Lago di Bracciano o Tevere nord" : "Scegli prima il tipo di acqua"}
              />
            )}
            <FormError id={errorId("publicZone")} message={errors.publicZone} />
          </label>
          <label>
            <span className="field-label-line">
              <span>Provincia</span>
              {values.waterType === "sea" && <span className="field-help">automatica dalla zona</span>}
            </span>
            <select name="provinceCode" {...fieldErrorProps("provinceCode")} value={values.provinceCode} onChange={updateText}>
              {provinceOptions.map((province) => <option key={province.code} value={province.code}>{province.name}</option>)}
            </select>
            <FormError id={errorId("provinceCode")} message={errors.provinceCode} />
          </label>
        </div>

        <div className="generated-title-card">
          <div>
            <span>Titolo dell’uscita</span>
            <strong>{proposedTitle}</strong>
          </div>
          {!values.titleIsCustom ? (
            <button
              className="text-button"
              type="button"
              onClick={() => onChange({ ...values, title: proposedTitle, titleIsCustom: true })}
            >
              Personalizza
            </button>
          ) : (
            <button
              className="text-button"
              type="button"
              onClick={() => onChange({ ...values, title: titleFor(values), titleIsCustom: false })}
            >
              Usa automatico
            </button>
          )}
        </div>
        {values.titleIsCustom && (
          <label>
            Titolo personalizzato
            <input name="title" {...fieldErrorProps("title")} maxLength={120} value={values.title} onChange={updateText} placeholder="Scrivi un titolo breve" />
            <FormError id={errorId("title")} message={errors.title} />
          </label>
        )}

        {values.tripType === "protected" ? (
          <Notice kind="info">Non inserire spot o coordinate precise. Il punto d’incontro sarà condiviso solo dopo la conferma.</Notice>
        ) : (
          <label>
            Indicazioni pubbliche <span className="optional">opzionali</span>
            <textarea name="publicMeetingPoint" {...fieldErrorProps("publicMeetingPoint")} rows={3} maxLength={240} value={values.publicMeetingPoint} onChange={updateText} placeholder="Solo se vuoi renderle visibili a tutti" />
            <FormError id={errorId("publicMeetingPoint")} message={errors.publicMeetingPoint} />
          </label>
        )}
      </fieldset>

      <fieldset>
        <legend>Partecipanti</legend>
        <div className="form-grid">
          <label>
            <span className="field-label-line">
              <span>Partecipanti totali</span>
              <span className="field-help">tu incluso</span>
            </span>
            <input type="number" min={2} max={20} name="maxParticipants" {...fieldErrorProps("maxParticipants")} value={values.maxParticipants} onChange={updateText} />
            <FormError id={errorId("maxParticipants")} message={errors.maxParticipants} />
          </label>
          <label>
            Livello consigliato
            <select name="recommendedLevel" {...fieldErrorProps("recommendedLevel")} value={values.recommendedLevel} onChange={updateText}>
              <option value="any">Qualsiasi livello</option>
              <option value="beginner">Principiante</option>
              <option value="intermediate">Intermedio</option>
              <option value="expert">Esperto</option>
            </select>
          </label>
        </div>

        <details className="optional-details" open={Boolean(values.description || errors.description) || undefined}>
          <summary>Aggiungi informazioni utili <span>opzionale</span></summary>
          <label>
            Informazioni utili
            <textarea
              name="description" {...fieldErrorProps("description")}
              rows={4}
              maxLength={3000}
              value={values.description}
              onChange={updateText}
              placeholder="Es. Pesca da riva, partenza all’alba. Portare waders e lampada frontale."
            />
            <span className="field-help">Scrivi solo ciò che aiuta davvero gli altri a prepararsi.</span>
            <FormError id={errorId("description")} message={errors.description} />
          </label>
        </details>
      </fieldset>

      <div className="sticky-save">
        <button className="button button-primary" disabled={saving} type="submit">
          {saving ? savingLabel : submitLabel}
        </button>
      </div>
    </form>
  );
}
