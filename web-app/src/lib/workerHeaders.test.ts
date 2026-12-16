import { expect, it, vi } from "vitest";
import worker from "../../worker";

vi.mock("vinext/server/app-router-entry", () => ({
  default: {
    fetch: async (req: Request) => new Response("ok", {
      headers: {
        "Content-Type": req.url.endsWith(".js") ? "application/javascript" : "text/html",
        "Cache-Control": "public, max-age=600",
        "Content-Security-Policy": "script-src 'self'",
      },
    }),
  },
}));

it("keeps the existing policy, protects documents and preserves asset caching", async () => {
  const page = await worker.fetch(new Request("https://example.invalid/"));
  expect(page.headers.get("content-security-policy")).toContain("script-src 'self'");
  expect(page.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
  expect(page.headers.get("referrer-policy")).toBe("no-referrer");
  expect(page.headers.get("cache-control")).toContain("no-store");
  expect(await page.text()).toBe("ok");
  const asset = await worker.fetch(new Request("https://example.invalid/app.js"));
  expect(asset.headers.get("cache-control")).toBe("public, max-age=600");
  expect(asset.headers.get("x-content-type-options")).toBe("nosniff");
});
