import { afterEach, expect, it, vi } from "vitest";
import { newPasswordIssue } from "./passwordCheck";

afterEach(() => vi.unstubAllGlobals());

// Public sample from the Pwned Passwords range protocol.
const suffix = "1E4C9B93F3F0682250B6CF8331B7EE68FD8";

it("blocks a leaked password locally and sends only the prefix", async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response(`${"0".repeat(35)}:0\r\n${suffix}:12\r\n`));
  vi.stubGlobal("fetch", fetcher);
  expect(await newPasswordIssue("password")).toContain("violazione");
  expect(fetcher).toHaveBeenCalledWith("https://api.pwnedpasswords.com/range/5BAA6", {
    headers: { "Add-Padding": "true" }, referrerPolicy: "no-referrer", credentials: "omit",
    cache: "no-store", redirect: "error", signal: expect.any(AbortSignal),
  });
});

it("ignores padding and unrelated suffixes", async () => {
  vi.stubGlobal("fetch", async () => new Response(`${suffix}:0\r\n${"0".repeat(35)}:123`));
  expect(await newPasswordIssue("password")).toBeNull();
});

it.each(["", "<html>error</html>", "invalid:1"])("rejects malformed ranges %j", async body => {
  vi.stubGlobal("fetch", async () => new Response(body));
  expect(await newPasswordIssue("password")).toContain("Riprova");
});

it("requires a successful check even during a service outage", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  expect(await newPasswordIssue("password")).toContain("Riprova");
  vi.stubGlobal("fetch", async () => new Response(null, {status: 503}));
  expect(await newPasswordIssue("password")).toContain("Riprova");
});
