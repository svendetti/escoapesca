"use client";

import { useEffect, useState } from "react";
import type { ComponentType } from "react";
import { initializeClientStartup } from "../../src/lib/clientStartup";
import { configureSupabase } from "../../src/lib/supabase";

initializeClientStartup();

export type PublicRuntimeConfig = {
  supabaseUrl: string;
  supabasePublishableKey: string;
};

export function SpaClient({ config }: { config: PublicRuntimeConfig }) {
  const [AppComponent, setAppComponent] = useState<ComponentType | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    async function loadApp() {
      configureSupabase(config);
      return import("../../src/App");
    }
    void loadApp()
      .then((module) => setAppComponent(() => module.App))
      .catch(() => setFailed(true));
  }, [config.supabasePublishableKey, config.supabaseUrl]);

  if (failed) {
    return (
      <div className="page-status">
        Impossibile avviare EscoAPesca. Aggiorna la pagina e riprova.
      </div>
    );
  }

  if (!AppComponent) return <div className="page-status">Caricamento EscoAPesca…</div>;
  return <AppComponent />;
}
