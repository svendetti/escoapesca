# EscoAPesca · Stato della Beta Lazio

**Versione pubblicata il 22 dicembre 2026 — 0.1.19** · [Codice distribuito `3012523`](https://github.com/svendetti/escoapesca/commit/30125237ab73cd3da3df412775d1fc4fc0f0f1b3) · Sites 69

[Sito pubblico](https://www.escoapesca.it/) · [Applicazione](https://app.escoapesca.it/) · [Registrazione](https://app.escoapesca.it/registrati)

La versione dell’app e il numero di pubblicazione Sites seguono progressioni diverse. Il sito pubblico su GitHub Pages e la documentazione possono avere commit più recenti della build dell’app. Nel footer dell’app compare la versione del prodotto. L’attributo `data-build` contiene l’identificativo breve del commit distribuito.

La [homepage](../index.html) presenta la Beta aperta nel Lazio, sei situazioni scorrevoli in «Ti riconosci?» e una schermata di Esplora con dati di esempio. La registrazione richiede la conferma dei 18 anni, la presa visione dell’[informativa](../privacy-beta.html) e l’accettazione dei [Termini](../termini.html). Il sito e l’app collegano anche [Cookie e memoria locale](../privacy-beta.html#cookie) ed [Elimina account](../elimina-account.html).

## Cosa può fare un pescatore

| Dove | Comportamento |
| --- | --- |
| [Home](https://app.escoapesca.it/attivita) | Mostra il prossimo impegno, le azioni richieste e le uscite della community selezionate in base al profilo. |
| [Proponi](https://app.escoapesca.it/crea-uscita) | Si possono selezionare più tecniche tra 33 voci, compresa «Altro». Il menu «Scegli dall’elenco» presenta le categorie. Il carosello mostra prima sei tecniche in evidenza, poi le altre preferite. Con almeno due scelte compare «Deseleziona tutte». La prima tecnica determina il titolo automatico. Anche la modifica dispone del selettore fotografico. |
| [Esplora](https://app.escoapesca.it/trova-uscita) | La ricerca considera ogni tecnica dell’uscita. Mostra le uscite future compatibili con i filtri, comprese le proprie e quelle confermate, se visibili, con iscrizioni aperte e posti liberi. In primo piano compaiono temporaneamente i gruppi cresciuti dall’ultimo aggiornamento. |
| [Uscite](https://app.escoapesca.it/mie-uscite) | L’organizzatore decide sulle richieste, conferma l’uscita, cambia la capienza e gestisce le iscrizioni. Le uscite nascoste dal proprio storico si possono ripristinare. |
| [Avvisi](https://app.escoapesca.it/notifiche) | Lettura, eliminazione singola o delle notifiche lette nella lista caricata. Il badge dell’app installata dipende dal supporto del sistema e dai permessi. |
| [Profilo](https://app.escoapesca.it/profilo) | Preferenze, tecniche, disponibilità e distanza indicativa. Le distanze sono stime tra località e non richiedono la posizione del dispositivo. |

### Quando confermare e chi vede il ritrovo

1. Accettare almeno una persona. Confermare quando si è deciso che l’uscita si farà. Le richieste pendenti restano da valutare.
2. Scegliere separatamente se chiudere le iscrizioni. Per accogliere altri pescatori usare **Il tuo gruppo → Modifica posti** o **Riapri iscrizioni**. La capienza va da 2 a 20 persone, organizzatore compreso.
3. Chi viene accettato dopo la conferma entra nel gruppo confermato. Nelle uscite protette i dettagli riservati restano separati dalla scheda pubblica. Nelle uscite libere il ritrovo inserito nel campo pubblico è visibile tramite il link.
4. Se l’uscita non si è svolta, basta rispondere «No» e inviare. In caso contrario si assegna un voto da 1 a 5 stelle. Il partecipante sceglie se includerlo nella media dell’organizzatore. I commenti e i voti non condivisi restano privati.

### Idee di pesca

Se la Home non ha uscite da proporre, mostra automaticamente fino a cinque idee compatibili con il profilo, una sotto l’altra.

In **Esplora** i [suggerimenti](OCCASIONI_0.1.16.md) appaiono automaticamente dopo le uscite dei pescatori e seguono i filtri applicati. Il riepilogo distingue le uscite pubblicate dalle occasioni visibili. Quando entrambi i conteggi sono zero il riepilogo scompare. Il meteo si apre su richiesta e non determina l’ordine delle proposte. Il pulsante **Proponi questa uscita** apre una bozza modificabile con spot protetto. L’organizzatore decide se pubblicare dopo l’anteprima.

Le 79 zone di acqua dolce sono disponibili anche in Proponi e Modifica. Le distanze sono indicative. Il pescatore deve verificare accessi, regole locali, allerte e condizioni delle acque.

## Amministrazione e dati

In **Profilo → Elimina account** si può inviare la richiesta e ritirarla finché l’account resta attivo. Chi non ha accesso può [scrivere all’assistenza](https://www.escoapesca.it/elimina-account.html). Il Control Center raccoglie le richieste inviate dall’app. La disabilitazione precede la cancellazione definitiva. Si possono segnalare anche singole uscite e messaggi. Gli amministratori possono oscurare le uscite e rimuovere i messaggi segnalati.

Il [Control Center](https://app.escoapesca.it/admin) è riservato agli amministratori. I sei indicatori aprono gli elenchi relativi a registrazioni, attività settimanale, uscite pubblicate e completate, richieste e segnalazioni. Il grafico copre otto settimane. Contano le azioni registrate, tra cui richieste, gestione delle uscite, messaggi e feedback. Le sole visite non bastano.

Il monitoraggio mostra la sessione, la risposta del database e gli esiti delle code di invio. Non misura il recapito finale sul dispositivo o nella casella email.

## Rilasci e prove

| Rilascio | Modifiche e verifiche |
| --- | --- |
| [0.1.19 · 22 dicembre](https://github.com/svendetti/escoapesca/commit/30125237ab73cd3da3df412775d1fc4fc0f0f1b3) | Conteggi distinti e periodo dinamico in Esplora. Verificati 198 test Vitest e 2 controlli Node. Prove a 320, 390 e 1280 pixel con profili simulati, inclusi filtri rapidi, rimozione e ripristino delle idee. Nessuna modifica al backend. |
| [0.1.18 · 22 dicembre](https://github.com/svendetti/escoapesca/commit/39fc64a9d6feb1b359b70ec10e39dd16c77b355f) | Cinque idee in verticale, filtri di Esplora e copertine differenziate. Privacy revisione 3. Verificati 196 test Vitest, 2 controlli Node e contratto 026 in Docker. Prove a 320, 390 e 1280 pixel con profili simulati. |
| [0.1.17 · 22 dicembre](https://github.com/svendetti/escoapesca/commit/07cc4b8a7f076d3b83603d2a20144dcaebbe1d66) | Occasioni automatiche in Home, Privacy revisione 2. Provate la precedenza delle uscite pubblicate, le preferenze incomplete e le bozze protette su profili simulati. Superati 195 test del client e contratto 026 in Docker. |
| [0.1.16 · 22 dicembre](https://github.com/svendetti/escoapesca/commit/bc4ba29fc58203fe5a3b8c5fe1df98f5b9bfddee) | Idee su richiesta, 26 zone costiere e 79 di acqua dolce, meteo facoltativo. Aggiornati Privacy e Termini. Superati 193 test Vitest, 2 test Node del client, 13 test email e push e contratto 026 in Docker con riapplicazione e rollback. Quattro flussi simulati fino all’anteprima. Verificata in Chromium una scheda pubblica con spot protetto. Verificate 41 risorse dell’app e 7 del sito. [CI](https://github.com/svendetti/escoapesca/actions/runs/51012139577) e [Pages](https://github.com/svendetti/escoapesca/actions/runs/51012136932) riusciti. |
| [0.1.15 · 21 dicembre](https://github.com/svendetti/escoapesca/commit/89e471d681812ccf7832da5441f2096e504d2d31) | Modulo di creazione e modifica semplificato, tecniche in evidenza, riepilogo compatto, comando «Deseleziona tutte», scelta diretta tra mare e acqua dolce. Superati 172 test Vitest e 2 controlli Node. Provato il selettore a cinque larghezze e verificata la conservazione del titolo personalizzato, della data e della zona. Verificate 69 risorse dell’app e 7 del sito. Nessuna modifica al backend. |
| [0.1.14 · 21 dicembre](https://github.com/svendetti/escoapesca/commit/59cfe8751135acf02bedc082bc46c9bd42fdb41d) | Tecniche multiple, 33 immagini, categorie, ricerca e avvisi. Feedback senza voto per uscite non svolte. Servizi email v6 e push v5. Superati 171 test Vitest, 2 test Node del client, 13 test email e push e 149 controlli API in Docker. Verificate 69 risorse dell’app, 7 del sito e una scheda pubblica. [CI](https://github.com/svendetti/escoapesca/actions/runs/50873247319) e [Pages](https://github.com/svendetti/escoapesca/actions/runs/50873245827) riusciti. |
| [0.1.13 · 19 dicembre](https://github.com/svendetti/escoapesca/commit/2ca270eaee1a473cd1c02b03def412438bfda592) | Revisione dei documenti, dei collegamenti e della registrazione. Avviso prima del passaggio a Google Maps. Catalogo aggiornato con `legal_document_versions` senza modificare lo storico. Provati il contratto SQL 026 e la riapplicazione in Docker con rollback. Superati 166 test Vitest, 2 test Node del client e 13 test dei servizi email e push. Verificati 36 file distribuiti dell’app e 7 risorse del sito. Controllate home, accesso e registrazione senza creare nuovi utenti reali. [CI](https://github.com/svendetti/escoapesca/actions/runs/50515532629) e [Pages](https://github.com/svendetti/escoapesca/actions/runs/50515531538) riusciti. |
| [0.1.12 · 19 dicembre](https://github.com/svendetti/escoapesca/commit/e0a10a723085b78734d90a7cb9cccc6f09bc6c3a) | Cancellazione account, moderazione dei contenuti e recupero senza rete. Migrazione `account_and_content_safety`. Superati 25 contratti SQL, 148 verifiche API in Docker, 166 test Vitest, 2 test Node del client e 13 test dei servizi email e push. Verificati 33 file distribuiti. [CI](https://github.com/svendetti/escoapesca/actions/runs/50483497127) e [Pages](https://github.com/svendetti/escoapesca/actions/runs/50483496002) riusciti. |
| [0.1.11 · 18 dicembre](https://github.com/svendetti/escoapesca/commit/dac6c4bcdf6e5c98f9b2349a5d2f41084a7d8769) | Nove nuove miniature WebP, selezione fotografica estesa al catalogo e rimozione della didascalia dalle copertine. Nessuna nuova migrazione o funzione Edge. 163 test Vitest e 2 test Node del client superati. [CI applicativa](https://github.com/svendetti/escoapesca/actions/runs/50246898485) e [Pages](https://github.com/svendetti/escoapesca/actions/runs/50246896579) riusciti. |
| [0.1.10 · 17 dicembre](https://github.com/svendetti/escoapesca/commit/a2854730d68316b86e5f9ac7a6e4bbec7084d5c9) | Iscrizioni indipendenti dalla conferma, posti modificabili, Esplora, stelle condivise, storico, avvisi e Control Center. Durante quel rilascio sono passati 25 contratti SQL e 125 controlli API in Docker. |
| [0.1.9 · 17 dicembre](https://github.com/svendetti/escoapesca/commit/bae44ec) | Tema Notturna uniforme, badge dell’app installata e prima revisione della gestione utenti. |

Il selettore della 0.1.11 è stato provato nel browser con larghezze simulate di 320, 390, 414, 768 e 1280 px. Il controllo ha coperto scorrimento, tastiera, menu, scheda selezionata e immagini. Al rilascio sono stati confrontati i file pubblicati dei moduli principali, il CSS e le 13 miniature con la build. Resta utile il collaudo su telefoni fisici, in particolare per installazione e notifiche.

## Guide da usare oggi

- [Client, rotte e test](../web-app/README.md) · [Collaudo isolato in Docker](../tools/functional-test/README.md)
- [Database, migrazioni e autorizzazioni](../database/OPERATIONS.md) · [Pubblicazione e verifiche](../DEPLOYMENT.md)
- [Materiali per le campagne](../social-launch-kit/copy-lancio-beta-lazio.md) · [Privacy della Beta](https://www.escoapesca.it/privacy-beta.html) · [Termini](https://www.escoapesca.it/termini.html)

## Archivio

I risultati sotto si riferiscono alla data di ogni documento. Usare le guide correnti per configurare e pubblicare.

- Piani operativi del [28 agosto](../EscoAPesca_Piano_Operativo_Completo_v1.0.md) e dell’[8 settembre](../EscoAPesca_Piano_Operativo_Completo_v1.3.md). La numerazione dei piani è indipendente dalla versione dell’app.
- [Decisione architetturale iniziale](architecture/0001-beta-data-and-security.md), [allestimento Supabase](operations/supabase-beta-environment.md) e [verbale di sicurezza](../database/SECURITY_GATE_P0_11.md).
- Novembre 2026 · [Revisione del 14](PROJECT_REVIEW_2026-11-14.md), [collaudo del 15](FUNCTIONAL_QA_2026-11-15.md), [consolidamento](RELEASE_STATUS_2026-11-15.md) e [collaudo del 16](FUNCTIONAL_QA_2026-11-16.md).
- Dicembre 2026 · [Home e flussi del 15](COLLAUDO_2026-12-15.md) e [community, chat e meteo del 16](COLLAUDO_2026-12-16.md).
