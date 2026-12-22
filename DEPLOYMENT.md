# EscoAPesca — checklist di deploy

Per la versione distribuita, i commit e le prove vedere lo [stato della Beta](docs/README.md). Il sito statico, il client e il backend hanno pubblicazioni distinte.

| Componente | Pubblicazione | Verifica |
| --- | --- | --- |
| [Landing](https://www.escoapesca.it/) | GitHub Pages dalla radice di `main`, dominio in [CNAME](CNAME). Un push anche solo documentale può ricostruire Pages. | Controllare il workflow Pages, HTTPS, collegamenti principali, privacy, termini e anteprima social. |
| [App](https://app.escoapesca.it/) | OpenAI Sites con vinext e Cloudflare. Pubblicare il pacchetto della build verificata, con worker e asset dello stesso commit. | Verificare versione e commit, schermata di accesso, risorse con hash e una scheda pubblica valida. |
| Database e funzioni | Progetto Supabase dedicato. Confrontare lo storico remoto con le [migrazioni](database/migrations) e valutare solo le differenze necessarie. | Seguire [OPERATIONS](database/OPERATIONS.md) e i contratti in Docker. Verificare dipendenze, privilegi e code interessate. |

### Rilascio 0.1.18 · Esplora

Verificare la terza revisione della Privacy prima della [migrazione](database/migrations/20261222124233_discovery_ideas_privacy.sql). Controllare le schede in Home ed Esplora, il cambio dei filtri e il meteo su richiesta.

### Rilascio 0.1.17 · Home

Verificare la seconda revisione della Privacy sul sito prima della [migrazione](database/migrations/20261222113632_home_ideas_privacy.sql). Conservare lo storico e i Termini del 22 dicembre. Verificare che in Home le uscite reali precedano le idee e il meteo parta solo su richiesta.

### Rilascio 0.1.16 · Occasioni per te

Confrontare le pagine Privacy e Termini pubblicate con il commit di rilascio. Solo dopo la verifica delle pagine del 22 dicembre 2026 attivare la [revisione del catalogo](database/migrations/20261222090000_trip_ideas_legal_documents.sql) e controllare che le associazioni storiche siano invariate. Distribuire il client e verificare i link dalla registrazione. Il [contratto 026](database/tests/026_legal_document_versions_contract.sql) verifica in Docker la revisione delle nuove iscrizioni.

### Rilascio 0.1.14 · Tecniche e feedback

Applicare in ordine [catalogo e feedback](database/migrations/20261220120000_feedback_and_techniques.sql) e [tecniche multiple](database/migrations/20261220121000_multiple_trip_techniques.sql) prima del client. La prima migrazione azzera solo i voti associati a uscite dichiarate non svolte, conservando risposte e commenti. Il campo `rating` diventa nullo in questi casi. La seconda lascia invariata la tecnica principale e aggiunge le altre alla ricerca, agli inviti e agli avvisi.

Verificare il catalogo di 33 voci e il filtro per tecnica secondaria. Aggiornare i servizi `process-email-outbox` e `process-push-outbox` mantenendo la verifica JWT. Per il ripristino conservare lo schema compatibile con il client precedente e tutti i dati delle nuove uscite.

### Rilascio 0.1.13 · Documenti e registrazione

Il titolare ha confermato il rilascio dei testi del 19 dicembre 2026. La conferma non costituisce una certificazione legale. Se cambia la revisione allineare HTML, sitemap, migrazione e contratto SQL. Conservare una copia immutabile dei documenti per versione e associare il commit verificato alla data effettiva di attivazione.

1. Verificare fornitori, tempi di conservazione, gestione delle segnalazioni e comunicazioni agli iscritti già presenti. Distinguere la presa visione della privacy dall’accettazione dei Termini. Il campo storico `privacy_accepted` resta per compatibilità del protocollo.
2. Coordinare una finestra di rilascio per evitare iscrizioni a cavallo delle versioni. Pubblicare prima le pagine e verificarne i contenuti. Dopo i controlli attivare [la revisione](database/migrations/20261219133000_legal_document_versions.sql) e il client corrispondente. Controllare anche le schede di registrazione aperte prima dell'aggiornamento. Il trigger legge la revisione attiva al momento della registrazione e non verifica il testo visualizzato nel browser.
3. La migrazione conserva tutte le associazioni preesistenti. Non accredita mai una nuova accettazione a chi ha già un account. Valutare l'eventuale necessità di una nuova accettazione prima di applicare modifiche sostanziali. Verificare su Docker [il contratto 026](database/tests/026_legal_document_versions_contract.sql). Per eventuali ripristini mantenere le registrazioni delle revisioni già accettate.
4. Verificare i collegamenti da registrazione, pagina condivisa, profilo, footer e pagina di cancellazione. Il codice della build è nell'attributo `data-build` del footer. La versione pubblica visibile non espone l'hash Git.

### Preparazione 0.1.12 · Account e moderazione

Per questa versione applicare prima [la migrazione](database/migrations/20261218170000_account_and_content_safety.sql) e verificare i permessi delle RPC. Pubblicare sul sito statico [la pagina di cancellazione](elimina-account.html), Privacy e Termini, poi aggiornare il client. Controllare che la pagina pubblica funzioni senza login e che il collegamento email apra il destinatario previsto. Verificare che la funzione Edge `admin-delete-user` sia disponibile. Il client non deve mai usare una chiave di servizio.

- Controllare le richieste nel Control Center e le email ricevute a social@escoapesca.it. Le due code sono separate. Non viene inviata un’email automatica per le richieste dall’app.
- Per le richieste via email verificare la titolarità con il canale registrato prima di intervenire. Per quelle dall’app controllare data e identificativo, aggiornare la lista e usare **Disabilita per cancellazione**. Il server ricontrolla la richiesta e rifiuta quelle ritirate. La disabilitazione impedisce il ritiro dall’app.
- Prima dell’eliminazione definitiva verificare le uscite organizzate e le eventuali richieste di ritiro ricevute per email. Confermare dalla scheda corretta. Evitare dati personali nella motivazione. Verificare l’esito e la scomparsa della richiesta. In caso di errore controllare foto, Auth e database prima di riprovare. Gli amministratori e gli account con storico amministrativo richiedono una valutazione separata.
- La segnalazione di un messaggio permette di vedere solo quel testo finché disponibile. Controllare tempestivamente le segnalazioni. Rimuovere il messaggio chiude la relativa segnalazione. Per un’uscita, oscurare se necessario e chiudere separatamente la segnalazione. La motivazione dell’oscuramento è visibile all’organizzatore.
- Prima del rilascio verificare in particolare i tempi di conservazione di log, backup, registro amministrativo e richieste via email con i fornitori e il titolare. Verificare il recapito dei messaggi di assistenza e la gestione delle segnalazioni riguardanti minori.

### Prima di un rilascio del client

1. Controllare il diff e tenere separati i materiali locali. Allineare la versione in `web-app/package.json` e la voce radice in `web-app/package-lock.json`. La CI [Verify application](.github/workflows/verify.yml) verifica il progetto su Linux e gli asset statici su Windows.
2. Eseguire i [test del client](web-app/README.md) e le verifiche di regressione pertinenti. Se cambiano schema, permessi, Auth o worker provare il [ciclo isolato](tools/functional-test/README.md). La CI ordinaria non riproduce da sola il ciclo Supabase completo.
3. Preparare il commit, verificare che corrisponda ai sorgenti voluti e costruire da un checkout pulito. Per verificare la build di rilascio dalla cartella `web-app/` usare `npm.cmd ci` e `npm.cmd run build:release`.
4. Configurare `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` e i redirect Auth per l’ambiente corretto. Escludere file locali, URL di collaudo e credenziali private dal pacchetto. Il runtime serve la SPA e la pagina server `/u/:tripId`. Un semplice caricamento dei file statici non copre questa seconda funzione.
5. Con il flusso Sites del progetto esistente, salvare una versione dal commit verificato e distribuire il relativo archivio. Conservare il dominio e la visibilità del sito. Una modifica alla sola documentazione non richiede una nuova build dell’app.
6. Registrare nello [stato della Beta](docs/README.md) versione applicativa, commit effettivamente distribuito, versione Sites, controlli superati e limiti. Se un aggiornamento del client fallisce, valutare il ripristino della versione Sites precedente dopo la verifica della compatibilità del backend.

### Verifiche sulla pubblicazione

- [x] [Landing](index.html) con pulsanti per accesso, registrazione, esplorazione e creazione. I parametri UTM sono definiti sui collegamenti di uscita. Non dedurre da questo l’attribuzione delle registrazioni.
- [x] Verificare su desktop e mobile le sei schede di «Ti riconosci?», le frecce laterali nei browser compatibili, lo scorrimento touch e le immagini AVIF con alternative WebP. La homepage mostra «Beta aperta nel Lazio». La conferma dei 18 anni si trova in registrazione.
- [x] Immagine [Open Graph JPEG 1200 × 630](assets/escoapesca-share-v1.jpg) referenziata dalla landing. Al cambio di immagine usare un URL versionato. Verificare a parte l’anteprima di una singola uscita generata dalla [pagina server](web-app/app/u/%5BtripId%5D/page.tsx).
- [x] Font e icone locali. Confrontare CSS e JavaScript pubblicati con la build. Per il selettore della 0.1.11 controllare le 13 miniature, comprese le nove nuove immagini WebP.
- [ ] Ripetere le prove su telefoni fisici per installazione, notifiche push, badge e riapertura di una PWA già installata.
- [ ] Completare la revisione professionale dell’informativa prima delle campagne e valutare gli eventuali strumenti di misurazione.

### Cache, dominio e intestazioni

Controllare le risposte HTTP effettive su entrambi i domini. Verificare compressione, aggiornamento dell’HTML e delle risorse non versionate come il service worker. Riservare la cache immutabile ai file il cui URL cambia insieme al contenuto. Controllare inoltre canonical, [sitemap](sitemap.xml), indicizzazione, LCP, INP e CLS.

L’hosting della landing e quello dell’app applicano configurazioni diverse. Verificare che le regole del client consentano le connessioni previste a Supabase e Open-Meteo. Nel repository non servono i token di verifica DNS. Per una riconfigurazione usare i valori correnti forniti dall’hosting e verificare la risoluzione di `www.escoapesca.it` e `app.escoapesca.it`.

## Funzioni Supabase

Le funzioni in [supabase/functions](supabase/functions) gestiscono controllo password, cancellazione amministrativa di account disabilitati, email e push. Distribuire soltanto le funzioni interessate dalle modifiche, coordinando l’ordine con i relativi contratti SQL. Per la versione 0.1.11 non è stato necessario modificare questi servizi.

### Email transazionali

Il delivery usa `app_events` e le notifiche in-app esistenti come sorgente. La tabella `email_outbox` mantiene uno stato separato e non contiene indirizzi email. Il worker `process-email-outbox` risolve l’indirizzo esclusivamente tramite Supabase Auth Admin, usa deep-link autenticati verso `app.escoapesca.it` e non riceve coordinate, punti precisi o note private.

Configurare questi valori nei secret della funzione Edge.

```text
EMAIL_PROVIDER=resend
RESEND_API_KEY=<secret provider>
EMAIL_FROM=EscoAPesca <mittente-verificato@example.com>
APP_BASE_URL=https://app.escoapesca.it
```

`RESEND_API_URL` è opzionale e usa come default `https://api.resend.com/emails`. Se provider, API key o mittente non sono configurati, il worker risponde con errore di configurazione prima di prelevare righe. Le consegne restano `pending` e il flusso utente non viene coinvolto.

Il job Cron `escoapesca-process-email-outbox` richiama il worker ogni minuto. URL progetto e chiave pubblicabile sono conservati in Supabase Vault con i nomi `escoapesca_project_url` e `escoapesca_publishable_key`; non devono essere inseriti in migration o file sorgente. Il provider riceve l’ID del delivery come `Idempotency-Key`, mentre il database impone l’unicità di evento, destinatario e canale.

Per controllare la coda e le esecuzioni programmate, usare le seguenti interrogazioni in sola lettura.

```sql
select status, count(*) from public.email_outbox group by status order by status;
select jobid, jobname, schedule, active from cron.job where jobname = 'escoapesca-process-email-outbox';
select status, start_time, end_time, return_message
from cron.job_run_details
where jobid = (select jobid from cron.job where jobname = 'escoapesca-process-email-outbox')
order by start_time desc
limit 10;
```

Gli errori definitivi restano in `email_outbox.last_error` dopo cinque tentativi. Per evitare esposizioni, non loggare mai l’indirizzo del destinatario o contenuti privati.
