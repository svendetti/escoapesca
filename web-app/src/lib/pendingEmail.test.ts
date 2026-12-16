import { afterEach, expect, it, vi } from "vitest";
import { readPendingEmail, setPendingEmail } from "./pendingEmail";

afterEach(() => vi.unstubAllGlobals());

it("continues registration and login with storage disabled", () => {
  const denied = () => { throw new DOMException("Blocked", "SecurityError"); };
  vi.stubGlobal("sessionStorage", { getItem: denied, setItem: denied, removeItem: denied });
  expect(() => setPendingEmail("qa@example.invalid")).not.toThrow();
  expect(readPendingEmail()).toBe("");
  expect(() => setPendingEmail(null)).not.toThrow();
});
