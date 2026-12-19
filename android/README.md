# EscoAPesca per Android · prova locale

Il pacchetto `it.escoapesca.app.beta` apre https://app.escoapesca.it/ in una Trusted Web Activity di Android Browser Helper. Usa la Beta pubblicata e i dati reali. Il browser gestisce sessione e dati web. Un browser compatibile e il collegamento al dominio consentono di nascondere la barra degli indirizzi. La navigazione su www.escoapesca.it può mostrare i controlli del browser.

## Generare un aggiornamento

La versione Android `0.1.12-beta.3` usa il marchio vettoriale in `res/drawable/ic_brand.xml`, ricavato da `assets/logo-mark.svg`. Se cambia il logo, aggiornare anche questo vettore. Da Android 8 il launcher sceglie la forma dell’icona. Android 7 usa un quadrato con angoli arrotondati. La piccola icona delle notifiche resta separata.

Dalla versione Android `0.1.12-beta.2`, EscoAPesca chiede al browser di usare il tema scuro nella propria finestra. Su Huawei AGS2-W09 con Android 8 e Chrome 138, la barra di stato resta visibile e usa lo sfondo scuro del browser. Il colore effettivo su tablet può differire da `#06121C`. Per verificare un aggiornamento chiudere la vecchia finestra di EscoAPesca dalle app recenti e riaprire l’app.

Servono Java 17, Android SDK 36 e Build Tools 36.1.0 su Windows. La prima compilazione scarica Gradle 8.13 e le dipendenze Android. Usare il profilo Windows che ha creato la chiave di prova. Dalla radice del progetto eseguire il comando seguente.

```powershell
.\android\build-beta.ps1
```

L'APK firmato si trova in `android/build/apk/`. Il numero della versione web proviene da `web-app/package.json`. Incrementare `versionCode` e il suffisso di `versionName` in `app/build.gradle` per ogni nuovo APK. Le modifiche al sito vengono caricate online.

Il certificato di prova e il contenitore PKCS12 sono in `%LOCALAPPDATA%\EscoAPesca\signing`. La password è protetta da Windows DPAPI per l'utente corrente. Tenere privati la chiave e il file DPAPI. Per verificare la sola impronta eseguire `build-beta.ps1 -CertificateOnly`. L'opzione `-CreateTestKey` serve solo alla prima inizializzazione. Un'altra firma richiede un nuovo collegamento al dominio e impedisce l'aggiornamento dell'APK esistente.

## Verifiche

1. Controllare [assetlinks.json](https://app.escoapesca.it/.well-known/assetlinks.json) e la corrispondenza tra firma e identificativo. Il file sorgente è in `web-app/public/.well-known/`.
2. Installare il pacchetto su un dispositivo Android con Chrome aggiornato. Al primo avvio, verificare logo, pagina iniziale, accesso e ritorno alla Home.
3. Provare la riapertura con sessione attiva, il tasto Indietro, i collegamenti alle uscite e le notifiche facoltative. Evitare operazioni distruttive e pubblicazioni di prova sulla Beta online.
4. Per il Play Store scegliere il pacchetto definitivo e usare una firma distinta. Aggiungere al file di verifica l'impronta pubblica del certificato di firma di Play. Rimuovere l'associazione di prova quando la Beta Android viene ritirata.

## Candidato Google Play locale

Eseguire `./android/build-play.ps1` dalla radice. Il parametro Gradle `-PescoPlay=true` separa la build in `android/build/play`. L'AAB in `outputs/bundle/release/app-release.aab` è **senza firma**. L'identificativo proposto è `it.escoapesca.app`, con codice 1. Il namespace Java della classe di avvio è indipendente dall'identificativo pubblico. La build predefinita resta sul pacchetto di test. Non riutilizzare la firma della Beta.

La TWA apre sempre il sito pubblico, anche in un bundle locale. Il numero di versione del pacchetto non distribuisce il client web. Prima di caricare l'AAB verificare il dominio, il client effettivamente pubblicato, il pacchetto definitivo, il codice crescente e la firma di caricamento. Con Play App Signing associare al dominio la firma di distribuzione di Google. Mantenere separata l'associazione del tablet durante il collaudo.
