import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { MobileNavigation } from "./MobileNavigation";

function render(path: string, unreadCount = 0, state?: object) {
  return renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [{ pathname: path, state }] },
    createElement(MobileNavigation, { unreadCount })));
}

describe("mobile app navigation", () => {
  it("preserves Explore context when opening an outing from discovery", () => {
    const html = render("/uscite/test/scheda", 0, { fromDiscovery: true });
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toMatch(/aria-current="page"[^>]*href="\/trova-uscita"/);
  });
  it.each(["/mie-uscite", "/crea-uscita", "/uscite/test", "/uscite/test/inviti", "/uscite/test/modifica", "/uscite/test/scheda"])(
    "keeps the Uscite tab active at %s, including deep links", (path) => {
      const html = render(path);
      expect(html.match(/aria-current="page"/g)).toHaveLength(1);
      expect(html).toMatch(/<a[^>]*aria-current="page"[^>]*href="\/mie-uscite"/);
    },
  );

  it("offers five labeled destinations and marks Explore exactly", () => {
    const html = render("/trova-uscita");
    expect(html.match(/<a /g)).toHaveLength(5);
    expect(html).toMatch(/aria-current="page"[^>]*href="\/trova-uscita"/);
    for (const label of ["Home", "Esplora", "Uscite", "Avvisi", "Profilo"]) {
      expect(html).toContain(`aria-label="${label}"`);
    }
    expect(html).not.toContain("mobile-nav-badge");
  });

  it("caps only the visual badge and preserves the full unread count for assistive technology", () => {
    const html = render("/notifiche", 120);
    expect(html).toContain('aria-label="Avvisi, 120 non letti"');
    expect(html).toContain('aria-hidden="true">99+</span>');
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
  });
});

it("preserva la provenienza dalla Home",()=>{
  const html=render("/uscite/test/scheda",0,{fromHome:true});
  expect(html.match(/aria-current="page"/g)).toHaveLength(1);
  expect(html).toMatch(/aria-current="page"[^>]*href="\/attivita"/);
});
