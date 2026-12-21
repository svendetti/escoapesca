# EscoAPesca Beta web app

La Beta Lazio comprende una SPA React Router e una pagina pubblica server `/u/:tripId`, ospitate tramite vinext/Cloudflare Sites. Il sito pubblico nella root resta indipendente.

Le funzioni disponibili e il commit distribuito sono descritti nello [stato della Beta](../docs/README.md). La versione mostrata nel footer proviene da `package.json`. L’attributo `data-build` riporta il commit incluso tramite `vite.config.ts`.

## Tecniche e copertine

[TripForm](src/components/TripForm.tsx) usa lo stesso [TechniquePicker](src/components/TechniquePicker.tsx) per creazione e modifica. Il catalogo fornisce ID, slug e nome. Il carosello e il menu usano `techniqueId` per la prima scelta e `extraTechniqueIds` per le successive. Il [raggruppamento](src/lib/techniqueGroups.ts) è condiviso con Esplora e Profilo. Il menu conserva le categorie. Il carosello apre con Surfcasting, Spinning, Bolognese, Pesca a fondo, Carpfishing e Feeder. Seguono le altre preferite in creazione e il resto del catalogo, con «Altro» in fondo. «Deseleziona tutte» rimuove le tecniche in blocco e rigenera il titolo solo se automatico. Con una bozza o una modifica il componente porta in vista la scelta salvata.

Le miniature WebP sono in [public/images/notturna](public/images/notturna). Per aggiungere una tecnica, verificare il catalogo, associare lo slug alla categoria e al file nel selettore e aggiornare [il test](src/components/TechniquePicker.test.tsx). Le voci senza una foto dedicata usano l’immagine neutra di «Altro». [TripCover](src/components/TripCover.tsx) sceglie separatamente la copertina dell’uscita dai campi strutturati e la mostra senza didascalia.

## Configurazione locale

Dalla radice del repository installare prima le dipendenze con Node.js 22.13 o successivo.

```powershell
npm.cmd --prefix web-app ci
```

Per le prove con Docker seguire la [guida al collaudo locale](../tools/functional-test/README.md). Dopo aver preparato il backend, eseguire `python tools/functional-test/serve.py` dalla radice. Il server usa la porta 3000 e imposta le variabili pubbliche nel processo senza cambiare `.env.local`.

Per usare un progetto di sviluppo separato, preparare il database e le funzioni secondo le [istruzioni Supabase](../database/OPERATIONS.md). In `web-app/`, copiare `.env.example` in `.env.local` e compilare URL e chiave pubblicabile. Verificare che gli URL di reindirizzamento Auth corrispondano all’origine scelta. Avviare con `npm.cmd run dev` e usare la porta riportata da vinext. Non esporre credenziali server nel browser.

## Verifica

Dalla directory `web-app/` eseguire i test del client e la build.

```powershell
npm.cmd test
npm.cmd run build
```

Le pagine React della SPA risiedono in `src/views/`: `src/pages/` attiverebbe involontariamente il Pages Router di vinext. `app/[[...path]]` monta la SPA; `app/u/[tripId]` rende la pagina pubblica e i metadata sul server. Il passaggio da React Router a `/u/:tripId` richiede una navigazione del documento, gestita da `PublicTripRedirect` anche al ritorno da login/profilo.

La pubblicazione richiede il worker server e la configurazione runtime `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY`; copiare solo asset statici o applicare un rewrite universale a `index.html` non basta. `public/_redirects` e `index.html` sono residui del precedente hosting SPA, non la configurazione del runtime corrente. Non usare chiavi server nel client.

`npm.cmd start` avvia la build su porta 3000. `build:release` richiede modifiche tracciate già committate; durante lo sviluppo usare `build`. Il commit mostrato nell'interfaccia non attesta da solo che il working tree sia pulito.

Per lo smoke test locale della build con configurazione runtime esplicita:

```powershell
node --env-file=.env.local scripts/start.mjs start --port 3001
```

Dalla radice del repository eseguire anche i controlli del database e dei worker.

```powershell
python tools/validate_database_schema.py
python tools/validate_step3.py
node --test supabase/functions/process-email-outbox/email-content.test.mjs supabase/functions/process-push-outbox/push-content.test.mjs supabase/functions/process-push-outbox/push-delivery.test.mjs
```

Gli script Python sono statici; i test Node non inviano notifiche. I contratti SQL vanno eseguiti su un database Supabase isolato secondo `database/OPERATIONS.md`, non sui dati della Beta attiva.

La CI `Verify application` esegue installazione da lockfile, test frontend, build e controlli Python/Node su Node 22/Linux. Un job Windows separato verifica installazione e regressione degli asset statici con percorsi nativi. Il replay SQL e il ciclo Auth/API sono separati, documentati nel tooling locale. La CI non pubblica l'app; GitHub Pages pubblica automaticamente la landing dalla root di `main`.

### Server Node su Windows

Usare `npm.cmd start` o il tooling isolato, che passano da `scripts/start.mjs`.
vinext 0.0.50 registra nella cache statica percorsi con backslash su Windows:
gli URL `/assets/...` non vengono trovati e il catch-all restituisce HTML invece
di JavaScript/CSS, lasciando la pagina su «Caricamento EscoAPesca…».
Il launcher normalizza le sole chiavi della cache, senza modificare `node_modules`
o il worker Cloudflare. Su altri sistemi non interviene. È una compatibilità
temporanea da rivalutare all'aggiornamento di vinext; il test Node incluso in
`npm test` verifica MIME, contenuto degli asset e protezione del manifest.

## Navigazione e gestione uscite

Su mobile la barra inferiore contiene Home (`/attivita`), Esplora (`/trova-uscita`), Uscite (`/mie-uscite`), Avvisi (`/notifiche`) e Profilo (`/profilo`). Proponi resta nell’intestazione. Il menu account contiene anche La mia attività, l’uscita dall’account e Amministrazione per chi ha il ruolo.

Esplora aggiorna le schede ogni 15 secondi mentre la pagina è visibile. I filtri rapidi lavorano sui primi 50 risultati restituiti dal database. La crescita di un gruppo porta temporaneamente in alto la scheda, nel rispetto dei filtri. L’ordinamento predefinito privilegia gli iscritti e poi le stelle condivise. Restano disponibili data, stelle e, con un profilo, affinità.

La conferma dell’uscita e l’apertura delle iscrizioni sono indipendenti. L’organizzatore può gestire i posti, chiudere o riaprire le iscrizioni dal pannello «Il tuo gruppo». Per i vincoli vedere la [guida al database](../database/OPERATIONS.md).

Il dettaglio mantiene riepilogo, richieste, conferma, gruppo e punto d'incontro.
Ricerca utenti e condivisione sono nella route `/uscite/:tripId/inviti`, protetta
da AuthGuard e query sul proprietario. Modifica resta in `/uscite/:tripId/modifica`.
Dopo creazione si può scegliere Gestisci l'uscita oppure Invita e condividi.

Vitest usa il plugin React senza le trasformazioni RSC di vinext per verificare
componenti e router reale. La build applicativa continua a usare vinext/Cloudflare.
I test statici non sostituiscono il collaudo visivo o touch.

La route `/uscite/:tripId/scheda` mostra informazioni pubbliche e stato della
partecipazione senza uscire dall'app; è usata per richieste in attesa, accettazioni
e inviti. Usa la RPC pubblica, non i dettagli privati. I link di condivisione
esterna restano `/u/:tripId`; il dettaglio completo resta `/uscite/:tripId` con
le autorizzazioni esistenti. Anche il ritorno dal profilo conserva la route
interna quando si parte dalla scheda autenticata.
