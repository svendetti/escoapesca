import { afterEach, describe, expect, it, vi } from "vitest";
import {
  decodeStoredReturnPath,
  encodeStoredReturnPath,
  normalizeAppReturnUrl,
  normalizeInternalReturnPath,
  postAuthPath,
  rememberReturnPath,
  peekReturnPath,
  consumeReturnPath,
  withReturnPath,
} from "./returnPath";

describe("return path", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("non interrompe onboarding quando lo storage rifiuta le operazioni", () => {
    const blocked = () => { throw new DOMException("Storage blocked", "SecurityError"); };
    vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked, removeItem: blocked });
    expect(() => rememberReturnPath("/u/trip-1")).not.toThrow();
    expect(peekReturnPath()).toBeNull();
    expect(consumeReturnPath()).toBeNull();
  });

  it("gestisce quota esaurita e rimozione negata senza errori di render", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => null,
      setItem: () => { throw new DOMException("Full", "QuotaExceededError"); },
      removeItem: () => { throw new DOMException("Blocked", "SecurityError"); },
    });
    expect(() => rememberReturnPath("/u/trip-1")).not.toThrow();
    expect(peekReturnPath()).toBeNull();
    expect(consumeReturnPath()).toBeNull();
  });
  it("accetta soltanto path interni", () => {
    expect(normalizeInternalReturnPath("/u/123?source=share#details")).toBe(
      "/u/123?source=share#details",
    );
    expect(normalizeInternalReturnPath("https://evil.example/path")).toBeNull();
    expect(normalizeInternalReturnPath("//evil.example/path")).toBeNull();
    expect(normalizeInternalReturnPath("/\\evil.example/path")).toBeNull();
    expect(normalizeInternalReturnPath("javascript:alert(1)")).toBeNull();
  });

  it("ricontrolla il percorso dopo la normalizzazione URL", () => {
    expect(normalizeInternalReturnPath("/a/..//other.example")).toBeNull();
    expect(normalizeInternalReturnPath("/%2e%2e//other.example")).toBeNull();
    expect(normalizeInternalReturnPath("/a/../profilo")).toBe("/profilo");
  });

  it("scarta valori scaduti o alterati", () => {
    const encoded = encodeStoredReturnPath("/u/abc", 1_000);
    expect(decodeStoredReturnPath(encoded, 1_001)).toBe("/u/abc");
    expect(decodeStoredReturnPath(encoded, 8 * 24 * 60 * 60 * 1000)).toBeNull();
    expect(decodeStoredReturnPath("{not-json")).toBeNull();
  });

  it("converte soltanto URL di ritorno appartenenti all'app", () => {
    expect(normalizeAppReturnUrl(
      "https://app.escoapesca.it/profilo?returnTo=%2Fu%2Ftrip-1",
    )).toBe("/profilo?returnTo=%2Fu%2Ftrip-1");
    expect(normalizeAppReturnUrl("/profilo")).toBe("/profilo");
    expect(normalizeAppReturnUrl("https://evil.example/profilo")).toBeNull();
  });

  it("propaga il returnTo codificato sulle route auth", () => {
    expect(withReturnPath("/accedi", "/u/a?x=1")).toBe(
      "/accedi?returnTo=%2Fu%2Fa%3Fx%3D1",
    );
    expect(withReturnPath("/registrati", null)).toBe("/registrati");
  });

  it("torna al deep-link dopo il login se il profilo è completo", () => {
    expect(postAuthPath("/uscite/trip-1", true)).toBe("/uscite/trip-1");
  });

  it("preserva il deep-link durante il completamento obbligatorio del profilo", () => {
    expect(postAuthPath("/uscite/trip-1", false)).toBe(
      "/profilo?returnTo=%2Fuscite%2Ftrip-1",
    );
  });

  it("non produce redirect esterni dopo il login", () => {
    expect(postAuthPath("https://evil.example/path", true)).toBe("/");
    expect(postAuthPath(null, true)).toBe("/");
    expect(postAuthPath(null, false)).toBe("/profilo");
  });
});
