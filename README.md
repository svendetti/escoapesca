# EscoAPesca — landing pubblica e Beta

## Stato del repository

Il [collaudo locale di dicembre](docs/COLLAUDO_2026-12-15.md) copre la nuova pagina iniziale, i flussi principali e i controlli di sicurezza. Per il contesto storico e i limiti di rilascio vedi il [consolidamento di novembre](docs/RELEASE_STATUS_2026-11-15.md).

Questo repository contiene la landing pubblica e l’applicazione web della Beta Lazio.

- La landing statica resta pubblicata su `www.escoapesca.it` tramite GitHub Pages.
- I materiali in `social-launch-kit` e `social-calendar` supportano l'acquisizione dei primi utenti.
- `web-app/` contiene autenticazione, profilo pescatore, uscite con ricerca/richieste/conferma, dettagli privati, storico, feedback, notifiche, inviti e amministrazione. Non tutte queste funzioni sono collaudate dall'inizio alla fine.
- L’app è collegata al progetto Supabase dedicato `EscoAPesca Beta` ed è pubblicata su `app.escoapesca.it`; la landing indirizza registrazione, accesso, ricerca e creazione verso l’app.
- Le dipendenze locali in `.tools` servono esclusivamente alla generazione dei contenuti media e non fanno parte dello stack applicativo.
- Il modello dati Supabase/PostgreSQL e l'ordine delle migrazioni sono documentati in `database/OPERATIONS.md`.

La metrica primaria della Beta è il numero di uscite reali organizzate tra pescatori che non si conoscevano prima tramite EscoAPesca.

Stato verificato, problemi, interventi e priorità: [rapporto tecnico del 14 novembre 2026](docs/PROJECT_REVIEW_2026-11-14.md). La documentazione storica di deploy non costituisce una verifica corrente di produzione. Per avviare l'app consultare [web-app/README.md](web-app/README.md).

## Interfaccia e prestazioni

La pagina iniziale è statica e funziona senza JavaScript. Le due azioni principali portano direttamente alla ricerca o alla creazione di un’uscita. I collegamenti conservano i parametri UTM del sito. La spiegazione dello spot protetto usa elementi nativi apribili anche da tastiera.

Il sito e l’app usano il logo EscoAPesca, la palette Notturna e i caratteri variabili Outfit e Work Sans distribuiti localmente con le relative licenze. Le immagini WebP sono illustrative. Il tipo di acqua proviene dai dati strutturati dell’uscita. Le illustrazioni non identificano il luogo esatto.

GitHub Pages pubblica il sito statico da `main`. Il rilascio dell’app è indipendente e richiede i passaggi descritti nel [collaudo del 16 dicembre](docs/COLLAUDO_2026-12-16.md), compreso l’aggiornamento del database e del worker push.

Il simbolo, la scritta e la favicon si modificano in `assets/logo-mark.svg`, `assets/wordmark.svg` e `assets/favicon.svg`. Dopo aver installato le dipendenze in `web-app`, eseguire `node web-app/scripts/build-icons.mjs` dalla radice per rigenerare il marchio orizzontale, le icone e le varianti per l’app. Controllare le modifiche in `assets/` e `web-app/public/` prima del commit.

## Avvio

Aprire `index.html` in un browser moderno. Per un test più fedele, servirlo tramite un server HTTP locale.

Esempio:

```powershell
python -m http.server 8765
```

Poi aprire `http://127.0.0.1:8765/`.

## Pubblicazione e contatti

- Sito principale: `https://www.escoapesca.it/`
- URL GitHub Pages di origine: `https://svendetti.github.io/escoapesca/`
- Applicazione Beta: `https://app.escoapesca.it/`
- Registrazione: `https://app.escoapesca.it/registrati`
- Email beta e privacy: `social@escoapesca.it`
- Titolare del trattamento: Simone Vendetti

L’informativa dell’app è disponibile in `privacy-beta.html` e viene collegata dalla landing e dal flusso di registrazione. `privacy.html` resta disponibile come informativa storica per le candidature raccolte tramite il precedente modulo Tally.

## Flusso di acquisizione

La landing non raccoglie dati personali e indirizza l’utente verso l’app. La registrazione, la conferma email e il completamento del profilo avvengono su `app.escoapesca.it`. Il precedente modulo Tally non fa più parte del flusso pubblico principale.

Prima di avviare campagne a pagamento bisogna ancora:

1. verificare con un professionista il testo privacy rispetto all'uso effettivo dei dati;
2. configurare eventuali analytics e conversioni con le scelte privacy appropriate;
3. uniformare i contatti e gli handle social definitivi;
4. eseguire test periodici del percorso landing → registrazione → profilo → uscita.

Consultare anche `DEPLOYMENT.md` per cache, compressione e header di produzione.
