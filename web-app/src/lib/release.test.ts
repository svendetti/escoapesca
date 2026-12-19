import { describe, expect, it, vi } from "vitest";

vi.stubGlobal("__APP_VERSION__", "0.1.1");

import { formatReleaseLabel } from "./release";

describe("formatReleaseLabel", () => {
  it("mostra la versione del prodotto senza codici interni", () => {
    expect(formatReleaseLabel("0.1.1")).toBe("Beta Lazio v0.1.1");
  });
});
