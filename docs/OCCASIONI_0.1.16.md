# Occasioni per te · 0.1.19

Le idee compaiono automaticamente nella Home quando mancano uscite da mostrare e in Esplora dopo le uscite reali. Il riepilogo di Esplora conta separatamente uscite e idee visibili. I valori a zero sono omessi. Il periodo segue il filtro attivo, con «Questo weekend» quando si seleziona Weekend. Ogni lista mostra fino a cinque schede con fotografie illustrative. La ricerca può anche non trovare risultati.

## Dati e controllo dell’utente

Le preferenze già caricate vengono integrate con le disponibilità dell’utente tramite due letture autenticate. Il confronto avviene nel browser. Nessuna nuova tabella, localizzazione GPS, lettura di ritrovi privati o memorizzazione dei rifiuti. «Non mi interessa» nasconde la zona o il bacino fino alla prossima ricerca. La selezione passa al modulo attraverso lo stato di navigazione. Le modifiche alla proposta usano una bozza separata nella sessione della scheda, esclusi i campi riservati come per le altre bozze. Per ritrovarla occorre riaprire la stessa idea. Pubblicazione solo dopo anteprima e conferma.

Il catalogo in [ideaAreas.ts](../web-app/src/lib/ideaAreas.ts) contiene 26 località costiere e tutte le 79 voci del catalogo di acqua dolce. Coordinate pubbliche arrotondate da [GeoNames IT](https://download.geonames.org/export/dump/) con licenza [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Le località sono indicative, alcune riferite al comune. Ogni località ha un ambiente interno. Le [regole delle tecniche](../web-app/src/lib/ideaEnvironments.ts) distinguono mare, lago, fiume e torrente. Fiumi e canali condividono la categoria fiume. Il pescatore sceglie solo Mare o Acqua dolce. Le regole valgono per i suggerimenti e per aprire la relativa bozza. La compilazione manuale mantiene tutte le tecniche.

Per aggiungere una zona di acqua dolce inserire nel catalogo condiviso ambiente, provincia, nome del corpo idrico e comune. Il centro comunale viene risolto dal repertorio locale. Le coordinate pubbliche possono essere specificate se serve un riferimento più adatto. Per ogni nuova tecnica aggiungere una sola regola per codice di catalogo. Senza una regola la tecnica resta disponibile solo nella compilazione manuale. Un abbinamento per ambiente non verifica specie presenti, fondale, accessi o regolamenti locali. Il catalogo è preliminare e non certifica l’accesso alla pesca.

## Catalogo condiviso dell’acqua dolce

[Proponi, Modifica e Occasioni](../web-app/src/lib/lazioFreshwaterZones.ts) usano le stesse 79 voci nelle cinque province del Lazio. Sono 23 zone lacustri, 35 tratti di fiumi e canali e 21 tratti su nove torrenti. I filtri riconoscono nomi e comuni. Il campo manuale permette anche testo libero. Distanza e previsioni sono indicative e possono usare il centro comunale. Si considera un solo tratto per corpo idrico, privilegiando il nome completo e poi la vicinanza. Per fiumi, canali e torrenti la scheda invita a verificare livello, portata e accesso alle sponde.

| Provincia | Voci totali | Torrenti e comuni |
| --- | ---: | --- |
| Roma | 18 | Licenza (Licenza, Percile, Roccagiovine, Vicovaro) |
| Viterbo | 19 | Biedano (Blera), Traponzo (Montefiascone e Viterbo), Olpeta (Valentano, Latera, Ischia di Castro), Tafone (Montalto di Castro) |
| Rieti | 19 | L’Aia (Vacone, Montasola, Torri in Sabina, Tarano, Collevecchio), Canera (Rieti, Monte San Giovanni in Sabina) |
| Frosinone | 13 | Alabro (Ferentino), Ausente (Ausonia) |
| Latina | 10 | Ausente (Minturno) |

Per i torrenti si sono consultati i [rilievi di ARPA Lazio](https://www.arpalazio.it/documents/20124/55238/1_fiumi_Giudizio%2BEsperto_triennio_2021_2023_relazione_timbrato.pdf), il [piano distrettuale dell’Appennino Meridionale](https://www.distrettoappenninomeridionale.it/oldsite/images/_pdgAcque/III%20CICLO%202021-2027/PIANO/Relazione/Relazione_PdG_Acque_III_Ciclo_rev_11_PC.pdf#page=99) e la [documentazione regionale sull’Ausente](https://www.regione.lazio.it/sites/default/files/documentazione/RIF_DD_G05004_04_05_2021_Allegato1.pdf#page=19). Per gli altri corsi si veda anche [l’allegato regionale sui campi gara](https://www.regione.lazio.it/sites/default/files/documentazione/2026/AGC-DD-G01307-05-02-2026.pdf). Questi riferimenti geografici non attestano la presenza di pesci, acqua o accessi praticabili né l’autorizzazione alla pesca.

## Selezione

1. Applica tipo d’acqua, tecnica, provincia, zona, data o weekend e il minore tra raggio del profilo e filtro rapido. Misura la distanza in linea d’aria dal centro abitato. Solo tecniche da riva. La tecnica e il tipo di acqua scelti in Esplora prevalgono sulle preferenze. «Le mie tecniche» limita i suggerimenti alle preferite.
2. Considera fino a cinque località vicine con un solo tratto per bacino e priorità ad ambienti diversi se disponibili.
3. Considera sette giorni di calendario a partire da oggi, in ora italiana, con almeno due ore di preavviso. Le fasce proposte sono modificabili. Mattina 08–11, pomeriggio 13–16 e sera 19–22 solo se richiesta e solo in mare. Un dispositivo con orario locale incompatibile non riceve la bozza.
4. Tra le opzioni compatibili privilegia la vicinanza e varia le tecniche e gli orari. Esauriti i bacini distinti può suggerire altre date nella stessa zona. Un’idea resta indipendente dal meteo e dalla scadenza della sua cache.

## Meteo facoltativo

Solo aprendo «Consulta il meteo» viene richiesta la previsione per la zona pubblica della scheda. In mare si aggiunge la richiesta per le onde. La cache in memoria dura 15 minuti. Il fornitore riceve l’IP della connessione e le coordinate indicative della zona. Le informazioni sulle condizioni avverse sono indicative e non sostituiscono le allerte ufficiali. Previsioni assenti o avverse non bloccano né riordinano le idee.

## Verifiche e limiti della Beta

- Verificare sul territorio le associazioni tra zone e tecniche, restrizioni stagionali, ordinanze balneari, aree protette e sospensioni. Sospendere dal catalogo le voci non idonee. Il motore non importa divieti e allerte in tempo reale. Per le acque interne si escludono le idee serali anche dove potrebbero esserci deroghe. Consultare la [legge regionale 87/1990](https://www.consiglio.regione.lazio.it/?id=7117&sv=vigente&vw=leggiregionalidettaglio) e i [bollettini regionali](https://www.regione.lazio.it/protezione-civile/bollettini-allertamenti).
- Verificare con pescatori esperti le soglie e provare con utenti di test reali e profili diversi. Controllare le disponibilità, la resa sul dispositivo, i permessi di lettura e l’assenza di invii al meteo prima del clic.
- Per la revisione del 22 dicembre di Privacy e Termini controllare prima le pagine pubblicate, poi allineare il catalogo con la [migrazione dedicata](../database/migrations/20261222090000_trip_ideas_legal_documents.sql) secondo [DEPLOYMENT](../DEPLOYMENT.md). Aggiornare la scheda Play per la consultazione facoltativa del meteo. Verificare [condizioni e limiti Open-Meteo](https://open-meteo.com/en/terms) prima del lancio e di eventuali attività commerciali.
- La bacheca gare, le notifiche dei suggerimenti e l’apprendimento dalle interazioni restano fuori da questa versione.
