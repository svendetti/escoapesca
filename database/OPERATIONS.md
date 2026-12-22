# Operazioni database · Beta Lazio

La [versione 0.1.18](../docs/README.md) attiva la Privacy `2026-12-22-r3`. La migrazione locale `20261222124233_discovery_ideas_privacy.sql` corrisponde alla remota `20261222124608`. I Termini e le associazioni storiche restano invariati.

La [versione 0.1.17](../docs/README.md) aggiorna solo la Privacy a `2026-12-22-r2` per le nuove iscrizioni. I Termini restano alla versione `2026-12-22`. La migrazione locale `20261222113632_home_ideas_privacy.sql` corrisponde alla remota `20261222113941`.

La [versione 0.1.16](../docs/README.md) attiva Privacy e Termini del 22 dicembre 2026 per le nuove iscrizioni. La migrazione locale `20261222090000_trip_ideas_legal_documents.sql` corrisponde alla remota `20261222083629`. Resta invariato lo storico delle accettazioni. Le idee di pesca non aggiungono tabelle né servizi.

La [versione 0.1.14](../docs/README.md) aggiunge 20 voci al catalogo e rende il voto obbligatorio solo per le uscite svolte. La migrazione locale `20261220120000_feedback_and_techniques.sql` corrisponde alla remota `20261221135647`. La migrazione `20261220121000_multiple_trip_techniques.sql` corrisponde alla remota `20261221135650`. La tecnica principale resta in `technique_id`. Le ulteriori scelte sono in `extra_technique_ids`. Le funzioni `process-email-outbox` v6 e `process-push-outbox` v5 conservano la verifica JWT.

La [versione 0.1.13](../docs/README.md) attiva le revisioni di Privacy e Termini del 19 dicembre 2026. La migrazione locale `20261219133000_legal_document_versions.sql` corrisponde alla remota `20261219171127`. Le nuove iscrizioni registrano la presa visione dell’informativa e l’accettazione dei Termini. Lo storico non viene riassegnato. Il seed lascia invariate le revisioni presenti. Per le prove isolate usare il contratto 026.

Lo schema usa PostgreSQL 17 su Supabase, Auth per l’identità e Storage per le foto profilo private. La [versione 0.1.12](../docs/README.md) usa la migrazione `account_and_content_safety` per la coda di cancellazione e le segnalazioni. Il file locale `20261218170000` corrisponde alla migrazione remota `20261219114633`.

## Requisiti

- un progetto Supabase dedicato a EscoAPesca;
- PostgreSQL 17 gestito da Supabase;
- estensione standard `pgcrypto` per gli UUID;
- accesso al SQL Editor o Supabase CLI con un ruolo di migrazione;
- Project URL e publishable key per la SPA.

## Confini di sicurezza

- Mantieni `rpc_internal` fuori dagli schemi esposti nella Data API. Le funzioni SQL pubbliche usano i privilegi del chiamante e dipendono direttamente dalle implementazioni interne. Modifica i controlli di autorizzazione nelle funzioni interne e verifica sempre i contratti 019 e 024. Nessun ruolo client deve avere `USAGE` sullo schema.
- La migrazione di `pg_net` si interrompe con richieste in coda o se cambia versione. Riprovala a coda vuota e verifica le risposte dei job successivi. Non forzare la rimozione delle dipendenze.
- La funzione Supabase `password-guard` controlla ogni nuova password tramite Pwned Passwords. Se il controllo fallisce, l’utente deve riprovare. L’accesso ordinario continua a usare Supabase Auth. L’avviso sulla [protezione nativa](https://supabase.com/docs/guides/auth/password-security) resta visibile sul piano Free.

## Rilascio della protezione password

1. Applica la migrazione `20261216211618`. Solo il servizio può richiedere un codice monouso. Ogni codice vale 45 secondi per la registrazione di un’email o la modifica di un account. La tabella privata conserva il digest del codice e limita le autorizzazioni a 10 per destinatario in 10 minuti. La successiva richiesta elimina le righe scadute oltre questa finestra.
2. Pubblica `password-guard` senza verifica JWT del gateway per consentire la registrazione. La funzione controlla la chiave pubblica e per il cambio password verifica la sessione con Auth. Usa i segreti predefiniti del progetto solo sul server. Non registrare mai body, token, codici o password.
3. Verifica la funzione e pubblica il client aggiornato. Applica `20261216211851` per rifiutare i salvataggi diretti. Le schede aperte sulla versione precedente richiedono un aggiornamento.
4. Verifica il contratto 025 in Docker e i permessi in produzione. Ripeti il ciclo locale dopo aggiornamenti di Supabase Auth. I trigger su `auth.users` e `auth.identities` dipendono dal fatto che Auth aggiorni metadati e password nella stessa transazione. Anche gli strumenti di amministrazione che impostano direttamente password sono soggetti al controllo. Usa il recupero via email per gli utenti.

Non inserire mai la `service_role` nella SPA. `app_users.id` coincide con `auth.users.id`; autorizzazione e proprietà sono imposte da RLS tramite `auth.uid()`.

## Ordine di applicazione

Bootstrap **solo di un ambiente Supabase nuovo e isolato**, dalla root del repository. Occorrono anche gli schemi/ruoli Supabase Auth/Storage e le estensioni usate dalle migrazioni (Vault, pg_cron, pg_net): PostgreSQL vuoto da solo non basta. `DATABASE_URL` deve riferirsi al database di collaudo, mai alla Beta attiva. Al 19 dicembre 2026 il repository contiene 55 migrazioni e 25 contratti SQL. Per l’ambiente Docker seguire la [procedura isolata](../tools/functional-test/README.md).

```powershell
if (!$env:DATABASE_URL) { throw 'Configura DATABASE_URL per il database isolato' }
Get-ChildItem -LiteralPath database/migrations -Filter '*.sql' |
  Sort-Object Name | ForEach-Object {
    psql $env:DATABASE_URL -v ON_ERROR_STOP=1 -f $_.FullName
    if ($LASTEXITCODE -ne 0) { throw "Migrazione fallita: $($_.Name)" }
  }
psql $env:DATABASE_URL -v ON_ERROR_STOP=1 -f database/seeds/001_beta_lazio_catalogs.sql
if ($LASTEXITCODE -ne 0) { throw 'Seed fallito' }
Get-ChildItem -LiteralPath database/tests -Filter '*.sql' |
  Sort-Object Name | ForEach-Object {
    psql $env:DATABASE_URL -v ON_ERROR_STOP=1 -f $_.FullName
    if ($LASTEXITCODE -ne 0) { throw "Contratto fallito: $($_.Name)" }
  }
```

L’ordine lessicografico va da `001` a `033`, poi da `20260829104956` a [20261218170000_account_and_content_safety.sql](migrations/20261218170000_account_and_content_safety.sql). La sequenza serve per un nuovo ambiente isolato. Per un aggiornamento già avviato confrontare le migrazioni per contenuto e nome, perché la storia remota usa timestamp anche per i primi file. Non ripetere il bootstrap sulla Beta attiva.

Le ultime sei migrazioni introducono in ordine gli strumenti della community, l’isolamento delle RPC, la ricollocazione di `pg_net`, i due passaggi del controllo password e la gestione separata delle iscrizioni. In un ambiente che serve utenti reali, coordinare la transizione Auth con il worker e il client come descritto sopra.

Il seed è rieseguibile perché usa `ON CONFLICT`. Eseguire i contratti con fixture e rollback solo sui dati di collaudo. Il bootstrap non configura i provider di invio e non dimostra il recapito.

## Auth e sessione

La SPA usa la publishable key, che può essere esposta nel browser. Il JWT della sessione identifica l’utente; le policy leggono `auth.uid()` e limitano ogni operazione ai record posseduti. I metadata forniti in registrazione inizializzano dati modificabili del profilo e registrano il consenso, ma non concedono ruoli o privilegi.

Il trigger `auth_user_created` crea in un’unica transazione `app_users`, `fisher_profiles` e la presa visione della privacy e l’accettazione dei Termini. Prima di aprire le registrazioni devono quindi esistere una Privacy Policy e dei Termini attivi nel seed.

Verificare il Site URL e i redirect consentiti in Supabase Auth per ciascun ambiente.

- Per il collaudo isolato, l’origine del client è `http://127.0.0.1:3000`.
- Per la Beta pubblicata, l’origine è `https://app.escoapesca.it`.
- Il [template di conferma](../docs/operations/supabase-beta-environment.md#conferma-email-resistente-al-prefetch) presenta il passaggio intermedio `/conferma-email`. La destinazione del profilo è `/profilo`.
- Il recupero della password usa `/aggiorna-password`.

## Spot privato

- I campi pubblici di `fishing_trips` includono la zona e, per le sole uscite libere, il ritrovo pubblico. La RPC `get_public_fishing_trip` esclude quest’ultimo per le uscite protette.
- `trip_private_details` contiene punto d'incontro, coordinate e note private.
- `public_fishing_trips` non legge la tabella privata.
- RLS sblocca i dettagli all'organizzatore e ai partecipanti autorizzati dopo la conferma dell'uscita.
- Eventi e notifiche rifiutano le chiavi private più comuni nel payload JSON.

`max_participants` comprende sempre l'organizzatore.

## Richieste, conferma e iscrizioni

- `search_fishing_trips` restituisce le uscite future visibili con stato `open` o `confirmed`, iscrizioni aperte, posti residui e nessun blocco reciproco con l’organizzatore. Il client richiede fino a 50 risultati. Le uscite proprie possono comparire.
- `request_trip_participation` verifica anche che il richiedente sia attivo, abbia completato il profilo e non sia l’organizzatore. `cancel_trip_participation` ritira una propria richiesta ancora in stato `requested`.
- `list_trip_participation_requests` e `decide_trip_participation` sono riservate all’organizzatore della specifica uscita. Le decisioni serializzate proteggono la capienza. Un partecipante accettato a uscita già confermata entra direttamente in stato `confirmed`.
- `confirm_fishing_trip` richiede almeno un partecipante accettato. Conferma gli accettati e lascia invariate sia le richieste pendenti sia l’apertura delle iscrizioni.
- `manage_trip_registration` consente all’organizzatore attivo di chiudere o riaprire le iscrizioni e modificare la capienza di un’uscita futura visibile, aperta o confermata. Il limite è 2–20 persone incluso l’organizzatore. Non si può scendere sotto i posti occupati. La migrazione ha mantenuto chiuse le iscrizioni delle uscite future già confermate al momento dell’aggiornamento.
- `set_my_trip_history_hidden` cambia la visibilità nello storico personale senza eliminare l’uscita. Il feedback con stelle condivise passa da `submit_rated_trip_feedback`. Per la media pubblica contano i voti condivisi dai partecipanti per uscite svolte, completate e visibili, esclusi organizzatore e account di prova.
- Gli eventi operativi non devono includere contatti o dettagli riservati dello spot.

## Metriche

- `beta_trip_outcome_evidence`: evidenza separata di organizzatore e partecipanti;
- `beta_real_fishing_trips`: uscite reali verificate per la milestone;
- `beta_metrics`: funnel Beta, ritorno e rapporti principali, escludendo `is_test`.

## Test

Validazioni senza dipendenze, disponibili anche senza PostgreSQL:

```powershell
python tools/validate_database_schema.py
python tools/validate_step3.py
```

### Delivery email

La migration `028_email_delivery_outbox.sql` crea una outbox separata da `app_events.processed_at`, RPC accessibili soltanto al `service_role` e il job Cron `escoapesca-process-email-outbox`. Il worker Supabase è in `supabase/functions/process-email-outbox/`.

Prima di abilitare l’invio reale configurare i secret `EMAIL_PROVIDER`, `RESEND_API_KEY`, `EMAIL_FROM` e `APP_BASE_URL` sulla Edge Function. URL progetto e chiave pubblicabile usati dal Cron devono risiedere in Vault come `escoapesca_project_url` e `escoapesca_publishable_key`. Non salvare chiavi nel repository.

Il worker applica cinque tentativi massimi con backoff 2/4/8/16 minuti e recupera claim interrotti dopo 15 minuti. Un provider non configurato non preleva la coda.

### Verifiche di accesso

Il [verbale P0.11](SECURITY_GATE_P0_11.md) documenta la verifica originaria. Oggi controllare anche [019](tests/019_security_gate_contract.sql), [023](tests/023_community_contract.sql), [024](tests/024_rpc_boundaries_contract.sql) e [025](tests/025_password_guard_contract.sql) nell’ambiente isolato. Il contratto 024 verifica 27 RPC, incluse le nuove operazioni della 0.1.10.

### Prompt feedback

La migration `030_feedback_prompt_scheduler.sql` pianifica il job `escoapesca-enqueue-feedback-prompts` ogni 15 minuti. Il job accoda la prima richiesta circa 3 ore dopo `ends_at` e un solo reminder dopo altre 48 ore, esclusivamente per organizzatore e partecipanti confermati/completati che non hanno ancora inviato feedback. I delay sono parametri della funzione `private.enqueue_due_feedback_prompts`.

### Reset operativo Admin

La migration `032_admin_operational_reset.sql` espone la RPC distruttiva
`admin_reset_operational_data`, protetta sia dal ruolo Admin verificato nel
database sia dalla frase `ELIMINA USCITE`. Elimina esclusivamente dati operativi
della Beta e conserva account, profili, preferenze, consensi, ruoli e cataloghi.
Il [contratto 020](tests/020_admin_operational_reset_contract.sql) verifica la protezione senza eseguire il reset. Non effettuare un reset per collaudare un rilascio.

I controlli statici non sostituiscono il ciclo SQL e Auth/API su dati sintetici. I risultati registrati il 17 dicembre sono riepilogati nella [cronologia della Beta](../docs/README.md).

## Funzioni della community

La [migrazione community](migrations/20261216092022_community_tools.sql) introduce chat, blocchi, segnalazioni e avvisi. Il worker `process-push-outbox` deve conoscere `trip_match`. Lasciare lo schema `community` fuori dagli schemi esposti da PostgREST. Per le operazioni della community il client autenticato usa `public.community_action`. La ricerca esclude le relazioni bloccate nelle due direzioni.

Controllare `tests/023_community_contract.sql` e la presenza in `cron.job` del job attivo `community-retention` alle 03:17 nel fuso di pg_cron. In collaudo isolato i job possono essere disabilitati. La tabella privata degli avvisi conserva l’ultimo invio anche durante la disattivazione. La routine di reset delle uscite elimina in cascata i relativi messaggi e segnalazioni. I blocchi e le preferenze sono legati all’account.
