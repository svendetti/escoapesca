import type { ReactNode } from "react";
import { shareMetadata } from "../src/lib/shareMetadata";
import "../src/styles.css";
import "../src/label-alignment.css";
import "../src/notturna.css";
import "../src/giorno.css";

export const metadata = {
  ...shareMetadata("EscoAPesca Beta", "Trova pescatori compatibili nel Lazio.", "https://app.escoapesca.it/"),
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="it">
      <head>
        <meta name="theme-color" content="#06121C" />
        <meta name="color-scheme" content="dark" />
        <link rel="preload" href="/fonts/outfit.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="manifest" href="/manifest.json" />
        <link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48" />
        <link rel="icon" type="image/svg+xml" sizes="any" href="/favicon.svg?v=3" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="EscoAPesca" />
      </head>
      <body>{children}</body>
    </html>
  );
}
