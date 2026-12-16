import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AuthGuard } from "./AuthGuard";
import { useAuth } from "../contexts/AuthContext";

vi.mock("../contexts/AuthContext", () => ({ useAuth: vi.fn() }));

describe("protected routes", () => {
  function render(accountStatus: "active" | "disabled" | null, loading = false) {
    vi.mocked(useAuth).mockReturnValue({ user: { id: "local" }, accountStatus, loading } as never);
    return renderToStaticMarkup(
      <MemoryRouter><AuthGuard>Private details</AuthGuard></MemoryRouter>,
    );
  }

  it("only renders private content after the active account check", () => {
    expect(render("active", true)).not.toContain("Private details");
    expect(render(null)).not.toContain("Private details");
    expect(render(null)).toContain("Riprova");
    expect(render("disabled")).not.toContain("Private details");
    expect(render("active")).toContain("Private details");
  });
});
