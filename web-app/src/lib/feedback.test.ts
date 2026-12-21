import { describe, expect, it, vi } from "vitest";

vi.mock("./supabase", () => ({ requireSupabase: vi.fn() }));
import { requireSupabase } from "./supabase";
import { submitTripFeedback, validateTripFeedback, type TripFeedbackValues } from "./feedback";

const validValues: TripFeedbackValues = {
  tripHappened: true,
  metNewFisher: true,
  wouldRepeat: true,
  rating: 5,
  comment: "Bella uscita",
};

describe("validateTripFeedback", () => {
  it("accetta un feedback completo", () => {
    expect(validateTripFeedback(validValues)).toBeNull();
  });

  it("richiede una risposta esplicita sull’uscita", () => {
    expect(validateTripFeedback({ ...validValues, tripHappened: null })).toMatch(/realmente svolta/i);
  });

  it("richiede le risposte di validazione quando l’uscita si è svolta", () => {
    expect(validateTripFeedback({ ...validValues, metNewFisher: null })).toMatch(/conosciuto/i);
    expect(validateTripFeedback({ ...validValues, wouldRepeat: null })).toMatch(/nuovamente/i);
  });

  it("non richiede le domande sul gruppo se l’uscita non si è svolta", () => {
    expect(validateTripFeedback({
      ...validValues,
      tripHappened: false,
      rating: 0,
      comment: "",
      metNewFisher: null,
      wouldRepeat: null,
    })).toBeNull();
  });

  it("scarta voto e consenso residui quando si passa a No", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [{ trip_happened: false, rating: null }] });
    vi.mocked(requireSupabase).mockReturnValue({ rpc } as unknown as ReturnType<typeof requireSupabase>);
    const saved = await submitTripFeedback("trip", { ...validValues, tripHappened: false, shareRating: true });
    expect(rpc).toHaveBeenCalledWith("submit_trip_feedback", expect.objectContaining({
      p_rating: null, p_met_new_fisher: false, p_would_repeat: false,
    }));
    expect(saved.rating).toBeNull();
  });

  it("valida stelle e lunghezza del commento", () => {
    expect(validateTripFeedback({ ...validValues, rating: 0 })).toMatch(/1 a 5/i);
    expect(validateTripFeedback({ ...validValues, comment: "x".repeat(1001) })).toMatch(/1000/i);
  });
});
