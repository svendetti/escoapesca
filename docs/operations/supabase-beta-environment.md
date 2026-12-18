# Ambiente Supabase — EscoAPesca Beta

> **Aggiornamento operativo del 18 dicembre 2026.** Il dominio [app.escoapesca.it](https://app.escoapesca.it/) è attivo. I conteggi e le attività da completare elencati sotto si riferiscono all’allestimento iniziale. Vedere [stato della Beta](../README.md), [schema e contratti](../../database/OPERATIONS.md) e [rilascio](../../DEPLOYMENT.md).

**Registro storico dell'allestimento iniziale, non inventario corrente.** Il 14 novembre 2026 il progetto risulta attivo con 46 migrazioni registrate e tre Edge Function. Stato verificato, rischi e controlli non eseguiti sono nel [rapporto del 14 novembre](../PROJECT_REVIEW_2026-11-14.md); per il bootstrap completo usare [database/OPERATIONS.md](../../database/OPERATIONS.md).

## Progetto

- Nome: `EscoAPesca Beta`
- Project ref: `aujrjfiwoduetdftwqzl`
- Regione: `eu-west-1`
- Piano: Free, 0 €/mese alla creazione
- PostgreSQL: 17
- Creato: 13 agosto 2026

Il progetto Supabase preesistente che contiene le tabelle `turno_*` appartiene a Presenze e non è stato modificato.

## Stato applicato in fase di allestimento

Sono registrate sette migrazioni remote, corrispondenti ai file `001`–`007` in `database/migrations/`. Il seed Lazio ha creato:

- 5 province;
- 13 tecniche di pesca;
- 5 fasce di disponibilità;
- Privacy Policy e Termini Beta versionati;
- bucket privato `profile-photos` con limite 3 MB.

Le 18 tabelle pubbliche hanno RLS e FORCE RLS. Le tabelle delle funzionalità non ancora implementate rimangono senza grant e senza policy permissive.

## Collaudo eseguito

- entrambi i test SQL del repository superati sul database reale;
- Data API anonima: cataloghi accessibili, `app_users` negata con HTTP 401;
- registrazione Auth temporanea riuscita;
- trigger di provisioning verificato: utente, profilo e 2 consensi legali;
- RPC profilo verificata con ruolo `authenticated` e JWT simulato;
- completamento profilo calcolato dai trigger;
- isolamento RLS verificato con un UUID differente;
- account di collaudo e record collegati eliminati; database utenti nuovamente vuoto.

## Advisor Supabase

Gli advisor non riportano warning di sicurezza sulle funzioni. Restano esclusivamente:

- avvisi informativi `RLS Enabled No Policy` sulle tabelle mantenute intenzionalmente in deny-by-default fino agli step successivi;
- avvisi `Unused Index`, attesi su un database nuovo e senza traffico.

Riferimenti advisor: [RLS senza policy](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy), [indici non usati](https://supabase.com/docs/guides/database/database-linter?lint=0005_unused_index).

## Configurazione iniziale dell’applicazione

`web-app/.env.local` contiene soltanto Project URL e publishable key ed è escluso da Git. Non contiene chiavi segrete o `service_role`.

Il deploy Sites è disponibile sull'URL tecnico `https://escoapesca-beta.devillsit.chatgpt.site`. Il dominio `app.escoapesca.it` è stato aggiunto all'hosting e richiedeva la verifica dei record DNS presso il provider.

Prima di aprire le registrazioni restano da configurare in Supabase Auth:

- Site URL definitivo della SPA;
- Redirect URL definitivo per `/profilo`;
- Redirect URL definitivo per `/aggiorna-password`;
- eventuale SMTP personalizzato, necessario sul piano Free per personalizzare i template email dei nuovi progetti.

Il dominio definitivo della SPA è `https://app.escoapesca.it`.

## Conferma email resistente al prefetch

I filtri di sicurezza di alcuni provider possono aprire automaticamente i link
ricevuti e consumare una `ConfirmationURL` prima dell'utente. Il template Auth
**Confirm signup** deve quindi portare alla pagina intermedia, che verifica il
token soltanto dopo la pressione del pulsante:

```html
<h2>Conferma il tuo indirizzo email</h2>
<p>Premi il pulsante per completare la registrazione a EscoAPesca.</p>
<p>
  <a href="https://app.escoapesca.it/conferma-email?token_hash={{ .TokenHash }}&amp;type=email&amp;next={{ .RedirectTo }}">
    Conferma email
  </a>
</p>
```

Il template va applicato in **Authentication → Email Templates → Confirm
signup**. Non usare direttamente `{{ .ConfirmationURL }}`: una semplice
richiesta GET confermerebbe nuovamente l'account senza un'azione esplicita.
