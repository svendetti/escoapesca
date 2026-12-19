import { Component, type ReactNode, Suspense, useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Brand } from "./Brand";
import { useAuth } from "../contexts/AuthContext";
import { loadUnreadNotificationCount } from "../lib/notifications";
import { syncAppBadge } from "../lib/appBadge";
import { APP_RELEASE_LABEL } from "../lib/release";
import { signOutLocally } from "../lib/signOut";
import { readableError } from "../lib/errors";
import { Notice } from "./Notice";
import { MobileNavigation } from "./MobileNavigation";

class RouteBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="page-narrow">
        <Notice kind="error">Non è stato possibile aprire questa pagina.</Notice>
        <button className="button button-secondary" onClick={() => window.location.reload()}>Ricarica pagina</button>
      </div>
    );
  }
}

export function AppLayout() {
  const { user, configured, accountStatus, isAdmin, loading } = useAuth();
  const navigate = useNavigate();
  const { pathname, hash } = useLocation();
  const accountMenu = useRef<HTMLDetailsElement>(null);
  const showNavigation = Boolean(user && !loading && accountStatus !== "disabled");
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    if ("serviceWorker" in navigator && window.isSecureContext) {
      void navigator.serviceWorker.register("/push-sw.js", { scope: "/" }).catch(() => {});
    }
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  useEffect(() => {
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    return () => { window.history.scrollRestoration = previous; };
  }, []);

  useEffect(() => {
    if (accountMenu.current) accountMenu.current.open = false;
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);

  useEffect(() => {
    const menu = accountMenu.current;
    if (!showNavigation || !menu) return;
    const dismissOutside = (event: Event) => {
      if (menu.open && event.target instanceof Node && !menu.contains(event.target)) {
        menu.open = false;
      }
    };
    const desktop = window.matchMedia("(min-width: 900px)");
    const close = () => { menu.open = false; };
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("focusin", dismissOutside);
    desktop.addEventListener("change", close);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("focusin", dismissOutside);
      desktop.removeEventListener("change", close);
    };
  }, [showNavigation]);

  useEffect(() => {
    if (loading) return;
    if (!user || accountStatus !== "active") {
      setUnreadNotifications(0);
      if (!user || accountStatus === "disabled") void syncAppBadge(0);
      return;
    }

    setUnreadNotifications(0);
    let active = true;
    let revision = 0;
    const refresh = () => {
      const request = ++revision;
      void loadUnreadNotificationCount()
        .then((count) => {
          if (!active || request !== revision) return;
          setUnreadNotifications(count);
          void syncAppBadge(count);
        })
        .catch(() => undefined); // Keep the last known count when offline.
    };

    const resume = () => { if (!document.hidden) refresh(); };
    refresh();
    window.addEventListener("escoapesca:notifications-updated", refresh);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", resume);
    return () => {
      active = false;
      window.removeEventListener("escoapesca:notifications-updated", refresh);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [user?.id, accountStatus, loading]);

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    setSignOutError(null);
    try {
      await signOutLocally();
      navigate("/", { replace: true });
    } catch (caught) {
      setSignOutError(readableError(caught));
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className={`app-shell${showNavigation ? " has-mobile-navigation" : ""}`}>
      <a className="skip-link" href="#app-main">Vai al contenuto</a>
      <div className="app-ambient" aria-hidden="true">
        <span className="ambient-current ambient-current-one" />
        <span className="ambient-current ambient-current-two" />
        <span className="ambient-sonar" />
      </div>
      <header className={`topbar${user ? " authenticated" : ""}`}>
        <Link className="brand" to="/" aria-label="EscoAPesca home">
          <Brand />
        </Link>
        {showNavigation && (
          <nav className="desktop-navigation" aria-label="Navigazione principale">
            <NavLink className="nav-home" to="/attivita" end>Home</NavLink>
            <NavLink to="/trova-uscita">Esplora</NavLink>
            <NavLink to="/mie-uscite">
              <span className="nav-label-wide">Le mie uscite</span>
              <span className="nav-label-short">Le mie</span>
            </NavLink>
            <NavLink to="/crea-uscita">
              <span className="nav-label-wide">Proponi</span>
              <span className="nav-label-short">Crea</span>
            </NavLink>
            <NavLink
              className="notification-nav-link"
              to="/notifiche"
              aria-label={`Notifiche${unreadNotifications ? `, ${unreadNotifications} non lette` : ""}`}
            >
              Avvisi
              {unreadNotifications > 0 && <span>{Math.min(unreadNotifications, 99)}</span>}
            </NavLink>
            <NavLink to="/profilo">
              <span className="nav-label-wide">Profilo</span>
              <span className="nav-label-short">Io</span>
            </NavLink>
            {isAdmin && <NavLink to="/admin">Admin</NavLink>}
            <button className="link-button" disabled={signingOut} type="button" onClick={() => void signOut()}>
              {signingOut ? "…" : "Esci"}
            </button>
          </nav>
        )}
        {showNavigation && (
          <div className="mobile-header-actions">
            <Link className="mobile-create-link" to="/crea-uscita">
              <img src="/icons/lucide/plus.svg" width="18" height="18" alt="" aria-hidden="true" />
              Proponi
            </Link>
            <details className="mobile-account-menu" ref={accountMenu} onKeyDown={(event) => {
              if (event.key === "Escape" && accountMenu.current) {
                accountMenu.current.open = false;
                accountMenu.current.querySelector("summary")?.focus();
              }
            }}>
              <summary aria-label="Menu account">
                <img src="/icons/lucide/ellipsis.svg" width="24" height="24" alt="" aria-hidden="true" />
              </summary>
              <div onClick={() => { if (accountMenu.current) accountMenu.current.open = false; }}>
                <Link to="/profilo">Il mio profilo</Link>
                <Link to="/attivita">La mia attività</Link>
                {isAdmin && <Link to="/admin">Amministrazione</Link>}
                <button disabled={signingOut} type="button" onClick={() => void signOut()}>
                  {signingOut ? "Uscita…" : "Esci dall’account"}
                </button>
              </div>
            </details>
          </div>
        )}
      </header>

      {!configured && (
        <div className="config-warning" role="alert">
          Il servizio è temporaneamente indisponibile. Riprova tra poco.
        </div>
      )}

      <main id="app-main" tabIndex={-1}>
        {offline && <div role="status"><Notice kind="error">Sei offline. Prima di salvare o inviare, attendi il ritorno della connessione.</Notice></div>}
        {signOutError && <Notice kind="error">{signOutError}</Notice>}
        <RouteBoundary key={pathname}>
          <Suspense fallback={<div className="page-status" role="status">Caricamento…</div>}>
            <Outlet />
          </Suspense>
        </RouteBoundary>
      </main>
      <footer>
        <span data-build={__APP_COMMIT__}>{APP_RELEASE_LABEL}</span>
        <span>Località da <a href="https://www.geonames.org/">GeoNames</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></span>
        <span><a href="https://www.escoapesca.it/privacy-beta.html">Privacy</a> · <a href="https://www.escoapesca.it/privacy-beta.html#cookie">Cookie</a> · <a href="https://www.escoapesca.it/termini.html">Termini</a> · <a href="https://www.escoapesca.it/elimina-account.html">Elimina account</a></span>
      </footer>
      {showNavigation && <MobileNavigation unreadCount={unreadNotifications} />}
    </div>
  );
}
