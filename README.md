# EscoAPesca — landing pubblica e Beta

**[Beta Lazio 0.1.19](docs/README.md)** · 22 dicembre 2026 · [Sito](https://www.escoapesca.it/) · [App](https://app.escoapesca.it/) · [Registrazione](https://app.escoapesca.it/registrati)

EscoAPesca aiuta i pescatori maggiorenni del Lazio a trovare compagni, proporre uscite e decidere con chi condividere il punto di ritrovo. La Beta misura le uscite effettivamente svolte tra persone che prima non si conoscevano.

In **Proponi** e **Modifica** si possono scegliere più tecniche tra 33 voci, compresa «Altro». Le foto iniziano con sei tecniche in evidenza, seguite in creazione dalle altre preferite. Il menu raggruppa le tecniche per categoria. Le copertine non hanno più la dicitura sovrapposta.

## Orientamento

| Per chi vuole | Documento |
| --- | --- |
| Conoscere le funzioni disponibili e i controlli eseguiti | [Stato della Beta e cronologia](docs/README.md) |
| Avviare il client e capire le rotte | [Applicazione web](web-app/README.md) |
| Riprodurre il collaudo con account sintetici | [Ambiente Docker](tools/functional-test/README.md) |
| Configurare il database, le autorizzazioni e i processi schedulati | [Operazioni Supabase](database/OPERATIONS.md) |
| Pubblicare sito e app | [Procedura di rilascio](DEPLOYMENT.md) |
| Preparare una campagna | [Testi e materiali social](social-launch-kit/copy-lancio-beta-lazio.md) |

Il repository pubblico ospita la landing nella radice e il client in `web-app/`. Il backend usa il progetto dedicato Supabase EscoAPesca Beta. Gli strumenti locali in `.tools` servono alla preparazione dei contenuti multimediali.

## Interfaccia e prestazioni

La pagina iniziale è statica e funziona senza JavaScript. Le due azioni principali portano direttamente alla ricerca o alla creazione di un’uscita. I collegamenti verso l’app includono parametri UTM fissi che distinguono i pulsanti della landing. La spiegazione dello spot protetto usa elementi nativi apribili anche da tastiera.

La sezione **Ti riconosci?** presenta sei situazioni. Su smartphone si scorre in orizzontale. Su schermi più grandi i browser senza frecce di scorrimento native mostrano tutte le schede in griglia. L’anteprima di Esplora è un’immagine con dati di esempio. La pagina non interroga il database.

Sito e app condividono il logo EscoAPesca e la palette Notturna. La homepage carica solo Outfit. Le pagine legali e l’app usano anche Work Sans. I caratteri sono distribuiti localmente con le relative licenze. La homepage offre immagini AVIF con alternative WebP e un taglio verticale per la foto di apertura su telefono. Le immagini sono illustrative. Il tipo di acqua proviene dai dati strutturati dell’uscita. Le illustrazioni non identificano il luogo esatto.

GitHub Pages pubblica il sito statico da `main`. L’app segue un [rilascio separato](DEPLOYMENT.md). Nella 0.1.19 Esplora conta separatamente le uscite e le occasioni visibili e indica il periodo selezionato. L’app suggerisce automaticamente fino a cinque [idee di pesca](docs/OCCASIONI_0.1.16.md) in Esplora e quando la Home non ha uscite da mostrare. Si può scegliere fra 79 zone di acqua dolce in Proponi e Modifica. Il meteo si consulta su richiesta. Se l’uscita non si è svolta, il feedback si invia senza stelle. La registrazione distingue la lettura dell’informativa dall’accettazione dei Termini.

Il simbolo, la scritta e la favicon si modificano in `assets/logo-mark.svg`, `assets/wordmark.svg` e `assets/favicon.svg`. Dopo aver installato le dipendenze in `web-app`, eseguire `node web-app/scripts/build-icons.mjs` dalla radice per rigenerare il marchio orizzontale, le icone e le varianti per l’app. Controllare le modifiche in `assets/` e `web-app/public/` prima del commit.

## Avvio

Aprire `index.html` in un browser moderno. Per un test più fedele, servirlo tramite un server HTTP locale.

Dalla radice del repository eseguire il comando seguente.

```powershell
python -m http.server 8765 --bind 127.0.0.1
```

Poi aprire `http://127.0.0.1:8765/`.

## Pubblicazione e contatti

Per assistenza e privacy scrivere a [social@escoapesca.it](mailto:social@escoapesca.it). Il titolare del trattamento è Simone Vendetti. Il [sito](https://www.escoapesca.it/) è servito da [GitHub Pages](https://svendetti.github.io/escoapesca/) sul dominio personalizzato.

L’informativa dell’app è disponibile in [privacy-beta.html](privacy-beta.html) e viene collegata dalla landing e dal flusso di registrazione. [privacy.html](privacy.html) resta disponibile come informativa storica per le candidature raccolte tramite il precedente modulo Tally.

## Flusso di acquisizione

La landing indirizza l’utente verso l’app senza un modulo di candidatura. La registrazione, la conferma email e il completamento del profilo avvengono su `app.escoapesca.it`. Il precedente modulo Tally non fa più parte del flusso pubblico principale.

Prima di avviare campagne a pagamento, completare i seguenti controlli.

1. Verificare con un professionista il testo privacy rispetto all'uso effettivo dei dati.
2. Configurare eventuali analytics e conversioni con le scelte privacy appropriate.
3. Uniformare i contatti e gli handle social definitivi.
4. Eseguire test periodici del percorso landing → registrazione → profilo → uscita.

Per cache, compressione e intestazioni HTTP consultare la [guida di pubblicazione](DEPLOYMENT.md).
