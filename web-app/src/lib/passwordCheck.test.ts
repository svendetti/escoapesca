import { beforeEach, expect, it, vi } from "vitest";
import { submitPassword } from "./passwordCheck";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("./supabase", () => ({ requireSupabase: () => ({ functions: { invoke } }) }));
beforeEach(() => { invoke.mockReset(); });

const change = { action: "update", password: "synthetic-only" } as const;

it("routes registration and changes through the server", async () => {
  invoke.mockResolvedValue({ data: { code: "ok" } });
  for (const body of [change, { ...change, action: "signup" as const, email: "qa@example.invalid", returnTo: null, data: {} }]) {
    expect(await submitPassword(body)).toEqual({ confirmed: false, issue: null });
    expect(invoke).toHaveBeenLastCalledWith("password-guard", { body });
  }
});

it.each([["leaked", "violazione"], ["session", "sessione"], ["rate", "tentativi"], ["same", "diversa"]])(
  "shows a safe message for %s", async (code, message) => {
    invoke.mockResolvedValue({ error: { context: Response.json({ code }, { status: 422 }) } });
    expect((await submitPassword(change)).issue).toContain(message);
  },
);

it("fails closed for outages and malformed responses", async () => {
  invoke.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ data: {} });
  expect((await submitPassword(change)).issue).toContain("Riprova");
  expect((await submitPassword(change)).issue).toContain("Riprova");
});
