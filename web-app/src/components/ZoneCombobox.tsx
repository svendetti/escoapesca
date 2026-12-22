import { useEffect, useId, useMemo, useState } from "react";
import type { KeyboardEvent } from "react";
import { searchCoastalZones } from "../lib/lazioCoastalZones";
import { findFreshwaterZone, searchFreshwaterZones } from "../lib/lazioFreshwaterZones";
import type { TripWaterType } from "../types/domain";

type ZoneComboboxProps = {
  water: TripWaterType;
  value: string;
  provinceCode: string;
  error?: string;
  errorId?: string;
  onChange: (value: string, provinceCode?: string) => void;
};

export function ZoneCombobox({ water, value, provinceCode, onChange, error, errorId }: ZoneComboboxProps) {
  const listboxId = useId();
  const fresh = water === "freshwater";
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const suggestions = useMemo(
    () => fresh ? searchFreshwaterZones(value, provinceCode)
      : searchCoastalZones(value, value.trim() ? "" : provinceCode),
    [fresh, provinceCode, value],
  );

  useEffect(() => setActiveIndex(-1), [suggestions, open]);
  useEffect(() => {
    if (open && activeIndex >= 0) {
      document.getElementById(`${listboxId}-option-${activeIndex}`)?.scrollIntoView({ block: "nearest" });
    }
  }, [open, activeIndex, listboxId]);

  function choose(zone: (typeof suggestions)[number]) {
    onChange(zone.value, zone.provinceCode);
    setOpen(false);
    setActiveIndex(-1);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" && suggestions.length) {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((current) => current < suggestions.length - 1 ? current + 1 : 0);
    } else if (event.key === "ArrowUp" && suggestions.length) {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((current) => current > 0 ? current - 1 : suggestions.length - 1);
    } else if (event.key === "Enter" && open && suggestions.length) {
      event.preventDefault();
      choose(suggestions[activeIndex] ?? suggestions[0]);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  }

  const showOptions = open && suggestions.length > 0;
  return (
    <div
      className="zone-combobox"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <input
        name="publicZone"
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        aria-activedescendant={showOptions && activeIndex >= 0 ? `${listboxId}-option-${activeIndex}` : undefined}
        aria-autocomplete="list"
        aria-controls={listboxId}
        aria-expanded={showOptions}
        autoComplete="off"
        maxLength={160}
        placeholder={fresh ? "Cerca lago, fiume o comune" : "Scrivi, es. Ostia o Fregene"}
        role="combobox"
        type="search"
        value={value}
        onChange={(event) => {
          const text = event.target.value;
          onChange(text, fresh ? findFreshwaterZone(text)?.provinceCode : undefined);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onKeyDown={handleKeyDown}
      />
      {showOptions && (
        <div className="zone-combobox-options" id={listboxId} role="listbox">
          {suggestions.map((zone, index) => (
            <button
              className={`zone-combobox-option ${index === activeIndex ? "is-active" : ""}`}
              id={`${listboxId}-option-${index}`}
              key={`${zone.provinceCode}-${zone.value}`}
              role="option"
              tabIndex={-1}
              aria-selected={index === activeIndex}
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={(event) => {
                // The wrapping field label would otherwise re-activate the input after a tap.
                event.preventDefault();
                choose(zone);
              }}
            >
              <strong>{"name" in zone ? zone.name : zone.value}</strong>
              <span>{zone.municipality} · {zone.provinceCode}</span>
            </button>
          ))}
        </div>
      )}
      <span className="field-help" style={{ visibility: showOptions ? "hidden" : "visible" }}>
        Se non trovi la località, scrivila e controlla la provincia.
      </span>
    </div>
  );
}
