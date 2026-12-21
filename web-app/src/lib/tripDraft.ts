import { EMPTY_TRIP, type TripValues } from "../types/domain";

export function draftKey(user: string, source: string | null) {
  return "escoapesca:trip:v1:" + user + ":" + (source || "new");
}
export function storeDraft(key: string, values: TripValues | null) {
  try {
    if (!values) sessionStorage.removeItem(key);
    else {
      const row = Object.fromEntries(
        Object.keys(EMPTY_TRIP).map((field) => [field, values[field as keyof TripValues]]),
      );
      sessionStorage.setItem(key, JSON.stringify({ ...row, publicMeetingPoint: "", gearNotes: "" }));
    }
    return true;
  } catch {
    return false;
  }
}
export function readDraft(key: string): TripValues | null {
  try {
    const row = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (
      !row ||
      Object.entries(EMPTY_TRIP).some(([field, example]) => {
        if (field === "extraTechniqueIds") {
          const ids = row[field] ?? [];
          return !Array.isArray(ids) || !ids.every(id => Number.isSafeInteger(id) && id > 0)
            || new Set(ids).size !== ids.length || ids.includes(row.techniqueId) || (ids.length > 0 && !row.techniqueId);
        }
        if (field === "techniqueId" || field === "maxParticipants")
          return row[field] !== "" && !Number.isInteger(row[field]);
        return typeof row[field] !== typeof example;
      })
    )
      return null;
    return { ...row, publicMeetingPoint: "", gearNotes: "" };
  } catch {
    return null;
  }
}

export function clearTripDrafts() {
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const key = sessionStorage.key(i);
      if (key?.startsWith("escoapesca:trip:v1:")) sessionStorage.removeItem(key);
    }
  } catch {
    /* Storage is optional */
  }
}
