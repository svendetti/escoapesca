# Collaudo locale isolato

Eseguire i comandi dalla radice con Docker, Python 3 e Node.js 22.13 o successivo. Prima di avviare il client installare le dipendenze con `npm.cmd --prefix web-app ci`. Per gli esiti per versione consultare lo [stato della Beta](../../docs/README.md).

Non collegare questa directory a progetti remoti. Il container dedicato è
`supabase_db_functional-test`; API su loopback 54321 e database su 54322.
Il tooling non legge `.env.local` dell'app e non importa segreti di produzione.

```powershell
npm.cmd exec --yes --package=supabase@3.1.0 -- supabase start --workdir tools/functional-test --exclude studio,logflare,vector,supavisor,edge-runtime,imgproxy,realtime
python tools/functional-test/replay.py
./tools/functional-test/start-password-guard.ps1
python tools/functional-test/api_cycle.py
```

`replay.py` richiede un database nuovo: applica tutte le migrazioni, seed e
contratti. Disattiva i job senza cancellarli. Nel contratto 018 attiva il flag
solo nella transazione che termina con ROLLBACK, senza rendere il job visibile
al processo cron. Gli output finiscono in `docs/functional-test-2026-11-14/`. Il percorso è storico e lo script può sovrascrivere i risultati precedenti. Controllare il diff prima di includere eventuali file nel commit.

`api_cycle.py` salva gli esiti in `tools/functional-test/api-cycle.local.json` oppure nel percorso indicato da `ESCO_QA_OUTPUT`. Include controlli per preferenze, avvisi, chat, segnalazioni, blocchi, iscrizioni dopo la conferma, posti, storico, stelle condivise e amministrazione. Non invia email o push reali. Il controllo password usa una connessione esterna come descritto sotto.

Lo script registra organizzatore, partecipante e un terzo account di prova. Usa account `@example.invalid` e API loopback. Il container Deno espone la funzione sulla sola rete Docker del gateway locale e verifica i prefissi delle impronte di password sintetiche tramite Pwned Passwords. Richiede accesso a Internet. Per aggiornarlo, ferma solo il container di prova con `docker stop esco-password-qa` e riesegui lo script PowerShell.

Il ciclo controlla anche l’isolamento delle richieste di cancellazione, il ritiro, il rifiuto delle richieste obsolete, la disabilitazione, le segnalazioni per contenuto e la rimozione dei messaggi. La prova finale della cancellazione usa la funzione SQL in una transazione con rollback. La funzione Edge e la rimozione del file foto vanno collaudate separatamente.
La configurazione richiede conferma email: lo script legge il solo digest dal database locale e lo verifica tramite Auth. Questo verifica il backend di conferma, non il click sul link o il template nel browser. Mailpit cattura localmente le email.
Per il feedback sposta l'orario delle sole uscite sintetiche tramite il
container dedicato. Non misura l'attesa reale dello scheduler. Il cambio account
è verificato tramite token/API, non tramite storage o interfaccia del browser.

Per ripetere da zero, **solo su questi dati locali sintetici sacrificabili**:

```powershell
npm.cmd exec --yes --package=supabase@3.1.0 -- supabase db reset --no-seed --workdir tools/functional-test --yes
python tools/functional-test/replay.py
python tools/functional-test/api_cycle.py
```

Non aggiungere `--remote`. Non configurare Resend, VAPID o SMTP esterni.
Per fermare e conservare i dati di collaudo:

```powershell
npm.cmd exec --yes --package=supabase@3.1.0 -- supabase stop --workdir tools/functional-test
```

Per aprire la build collegata a questo backend, verificare che lo stack locale e il servizio di prova `esco-password-qa` siano attivi. Eseguire il comando seguente.

```powershell
python tools/functional-test/serve.py
```

Per un telefono nella stessa Wi-Fi, trovare l'IPv4 privata del PC con
`Get-NetIPConfiguration` e avviare ad esempio:

```powershell
python tools/functional-test/serve.py --lan-host 192.168.0.19
```

Aprire `http://192.168.0.19:3000` dal telefono. L'indirizzo può cambiare: il launcher
accetta solo IPv4 RFC1918 effettivamente assegnate al PC e usa sempre lo stack
Supabase locale. Non modifica `.env.local`, firewall, router o servizi remoti.
Il PC deve restare acceso e le porte 3000/54321 devono essere raggiungibili sulla
rete privata. Usare gli account sintetici già confermati; gli URL di conferma
email di questa configurazione restano orientati al browser del PC.
HTTP sulla LAN serve al collaudo di interfaccia e flussi; non verifica le funzioni
che richiedono un contesto sicuro, come service worker, PWA e Web Push. Non esporre
questo ambiente su Internet e non usarlo con dati o credenziali reali.

La build e il server ricevono solo le variabili pubbliche locali, senza modificare `.env.local`. Il server usa la porta 3000. Non sono avviati worker email/push esterni. La subscription sintetica serve solo a verificare il claim della coda; nessuna consegna Web Push è effettuata.

## Verifica manuale del selettore

1. Aprire `/crea-uscita` con un account sintetico e controllare che le tecniche preferite siano all’inizio della fila.
2. Scorrere fino ad «Altro» su telefono. Su desktop provare anche i pulsanti laterali e la tastiera. Uno scorrimento senza selezione deve lasciare la tecnica invariata.
3. Scegliere una foto e poi una voce nel menu. Controllare che la scelta, la spunta e il titolo automatico restino coerenti. Verificare anche un titolo personalizzato.
4. Riaprire una bozza e modificare un’uscita sintetica con una delle ultime tecniche. La scheda selezionata deve essere visibile. Controllare la copertina senza dicitura sovrapposta.
5. Verificare che il modulo non causi scorrimento orizzontale dell’intera pagina alle larghezze di 320, 390, 414, 768 e 1280 px.

I [test del selettore](../../web-app/src/components/TechniquePicker.test.tsx) controllano le miniature, le preferite, la selezione iniziale, il comportamento con una tecnica nuova e la copertina. La prova manuale copre anche gesti e sincronizzazione nel browser.
