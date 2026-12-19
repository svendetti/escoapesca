import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, it, vi } from "vitest";

const origin = "https://app.escoapesca.it";
const source = readFileSync(new URL("../../public/push-sw.js", import.meta.url), "utf8");

function worker(fetch: typeof globalThis.fetch) {
  const handlers = new Map<string, (event: object) => void>();
  const self = {
    location: { origin },
    addEventListener: (key: string, handler: (event: object) => void) => handlers.set(key, handler),
  };
  runInNewContext(source, { self, URL, Response, fetch });
  const respondWith = vi.fn<(response: Promise<Response>) => void>();
  function visit(overrides = {}) {
    const request = { mode: "navigate", method: "GET", url: origin + "/profilo", ...overrides };
    handlers.get("fetch")!({ request, respondWith });
  }
  return { visit, respondWith };
}

it("non intercetta API, form o navigazioni esterne", () => {
  const fetch = vi.fn();
  const { visit, respondWith } = worker(fetch);
  visit({ mode: "cors" });
  visit({ method: "POST" });
  visit({ url: "https://www.escoapesca.it/elimina-account.html" });
  expect(fetch).not.toHaveBeenCalled();
  expect(respondWith).not.toHaveBeenCalled();
});

it("mantiene la risposta del server anche quando restituisce un errore", async () => {
  const expected = new Response(null, { status: 403 });
  const { visit, respondWith } = worker(async () => expected);
  visit();
  expect(await respondWith.mock.calls[0][0]).toBe(expected);
});

it("in assenza di rete mostra una pagina senza dati della navigazione", async () => {
  const { visit, respondWith } = worker(async () => { throw new TypeError("offline"); });
  visit({ url: origin + "/profilo?code=private-value" });
  const response = await respondWith.mock.calls[0][0];
  expect(response.status).toBe(503);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  const html = await response.text();
  expect(html).toContain("Riprova");
  expect(html).not.toContain("private-value");
});
