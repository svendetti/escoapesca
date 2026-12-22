import { localDay } from "../lib/locality";
import { useEffect, useId, useRef, type ChangeEvent, type FormEvent } from "react";
import { ZoneCombobox } from "./ZoneCombobox";
import { findFreshwaterZone } from "../lib/lazioFreshwaterZones";
import { FormError } from "./FormError";
import { Notice } from "./Notice";
import { shortTechniqueLabel } from "../lib/techniqueGroups";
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
  startAtFirst?: boolean;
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
  startAtFirst,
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
    if (name === "provinceCode" && values.waterType && value !== values.provinceCode) {
      const selectedZone = values.waterType === "sea" ? findCoastalZone(values.publicZone) : findFreshwaterZone(values.publicZone);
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

  function updateZone(publicZone: string, provinceCode?: string) {
    change({
      ...values,
      publicZone,
      ...(provinceCode ? { provinceCode } : {}),
    });
  }

  const provinceOptions = values.waterType === "sea" ? LAZIO_COASTAL_PROVINCES : LAZIO_PROVINCES;
  const ids = selectedTechniques(values);
  const allSelected = ids.length > 0 && ids.length === techniques.length;
  const toggle = (id: number) => change(toggleTechnique(values, id));
  function clearTechniques() {
    change({ ...values, techniqueId: "", extraTechniqueIds: [] });
    formRef.current?.querySelector<HTMLButtonElement>(".picture-choices button")?.focus();
  }
  const proposedTitle = values.title || titleFor(values);

  return (
    <form ref={formRef} className="profile-form trip-create-form" onSubmit={(event) => { pendingInvalidFocus.current = true; onSubmit(event); }} noValidate>
      <fieldset>
        <legend>Che uscita proponi</legend>
        <p className="technique-hint">Scegli una o più tecniche. La prima compare nel titolo automatico.</p>
        <div className="technique-choice">
          <TechniquePicker startAtFirst={startAtFirst} techniques={techniques} favorites={favorites} selected={values.techniqueId}
            extras={values.extraTechniqueIds} onSelect={toggle} />
          {ids.length > 0 && (
            <div className="technique-selections" role="group" aria-label="Tecniche selezionate">
              {ids.map(id => {
                const item = techniques.find(technique => technique.id === id);
                const label = item ? shortTechniqueLabel(item) : "Tecnica non disponibile";
                return (
                  <button type="button" key={id} aria-label={`Rimuovi ${label}`} onClick={() => toggle(id)}>
                    {label} <span aria-hidden="true">×</span>
                  </button>
                );
              })}
              {ids.length > 1 && (
                <button type="button" className="clear-techniques" onClick={clearTechniques}>
                  Deseleziona tutte
                </button>
              )}
            </div>
          )}
          <select name="techniqueId" aria-label="Scegli dall’elenco" {...fieldErrorProps("techniqueId")}
            value="" disabled={allSelected}
            onChange={event => { if (event.target.value) toggle(Number(event.target.value)); }}>
            <option value="">{allSelected ? "Tutte selezionate" : "Scegli dall’elenco"}</option>
            <TechniqueOptions techniques={techniques.filter(item => !ids.includes(item.id))} />
          </select>
          <FormError id={errorId("techniqueId")} message={errors.techniqueId} />
        </div>
        <div className="choice-group" role="radiogroup" aria-labelledby={`${formId}-water`}>
          <span className="group-label" id={`${formId}-water`}>Tipo di acqua</span>
          <div className="trip-water-options">
            {["sea", "freshwater"].map(type => (
              <label className="choice-chip" key={type}>
                <input type="radio" name="waterType" {...fieldErrorProps("waterType")}
                  value={type} checked={values.waterType === type} onChange={updateText} />
                <span>{type === "sea" ? "Mare" : "Acqua dolce"}</span>
              </label>
            ))}
          </div>
          <FormError id={errorId("waterType")} message={errors.waterType} />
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
            {values.waterType ? (
              <ZoneCombobox
                key={values.waterType}
                water={values.waterType}
                error={errors.publicZone}
                errorId={errorId("publicZone")}
                value={values.publicZone}
                provinceCode={values.provinceCode}
                onChange={updateZone}
              />
            ) : (
              <input
                name="publicZone" {...fieldErrorProps("publicZone")}
                maxLength={160}
                value={values.publicZone}
                onChange={updateText}
                placeholder="Scegli prima il tipo di acqua"
              />
            )}
            <FormError id={errorId("publicZone")} message={errors.publicZone} />
          </label>
          <label>
            <span className="field-label-line">
              <span>Provincia</span>
              {values.waterType && <span className="field-help">automatica dalla zona</span>}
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
