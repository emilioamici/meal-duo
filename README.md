# Meal Duo 🍽️🐾

**Meal Duo** è una Progressive Web App mobile-first per gestire i **piani alimentari settimanali** di tutta la famiglia e generare in automatico una **lista della spesa condivisa**.

- Ogni membro ha il proprio piano (Lunedì → Domenica, pasti e alimenti con quantità e unità).
- Un **catalogo alimenti condiviso** con autocompletamento intelligente evita i duplicati («Pollo» vs «Petto di pollo») così la spesa somma con precisione.
- La **spesa** aggrega i piani, mostra il totale e il **dettaglio per membro** (`Riso basmati — 840 g · Emilio: 560g · Sara: 280g`) e si può filtrare escludendo persone o giorni.
- I dati vivono in **un solo file JSON su Google Drive** (`meal-duo-db.json`), letto e scritto da tutti i familiari. Nessun backend: tutto client-side (Google Identity Services + Drive API v3).
- Funziona **offline** (cache locale + service worker) e si sincronizza da sola.
- Stile **Material 3 Expressive** di Google, temi Mochi chiaro / Zenitsu scuro: vedi §11.

> **Primo avvio:** come in MoneyDuo si parte dal **Gate** (accesso con Google → la famiglia viene trovata o creata). Chi vuole solo provare l'app può toccare **«Prova senza account»**: contiene i dati di esempio di due persone (Emilio e Sara) e funziona subito, senza login Google.
>
> **Lingue:** italiano e inglese (automatico dal dispositivo, cambiabile da Impostazioni → Aspetto).

---

## Indice

1. [Avvio in locale](#1-avvio-in-locale)
2. [Struttura del progetto](#2-struttura-del-progetto)
3. [Setup Google Cloud Console](#3-setup-google-cloud-console-client-id--drive-api)
4. [Accesso, condivisione e inviti](#4-accesso-condivisione-e-inviti)
5. [Sincronizzazione, offline e conflitti](#5-sincronizzazione-offline-e-conflitti) · [Worker e notifiche push](#5b-worker-e-notifiche-push-facoltativo) · [Varianti, pasti e dispensa](#5c-varianti-pasti-completati-e-dispensa)
6. [Import / export del piano in JSON](#6-import--export-del-piano-in-json) · [Storico, report Excel e piani ricorrenti](#6a-storico-report-excel-e-piani-ricorrenti)
7. [Deploy su GitHub Pages](#7-deploy-su-github-pages)
8. [Icona dell'app](#8-icona-dellapp)
9. [Test](#9-test)
10. [Decisioni di progetto](#10-decisioni-di-progetto)
11. [Material 3](#11-material-3)
12. [Limiti noti](#12-limiti-noti)

---

## 1. Avvio in locale

Richiede Node 20+.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # test del motore di spesa, merge, import/export, sync
npm run build      # typecheck + build di produzione in dist/
npm run preview    # serve la build su http://localhost:4173
```

Variabili opzionali (vedi `.env.example`), utili per non reinserire i valori ad ogni dispositivo:

| Variabile | Significato |
|---|---|
| `VITE_GOOGLE_CLIENT_ID` | Client ID OAuth (valore pubblico, non è un segreto) |
| `VITE_GOOGLE_API_KEY` | API Key, solo per il Google Picker |
| `VITE_GOOGLE_APP_ID` | Numero del progetto Cloud, solo per il Google Picker |

In alternativa si inseriscono dall'app: **Impostazioni → Sincronizzazione e account**.

---

## 2. Struttura del progetto

```
src/
├─ types.ts                      Member, FoodCatalogItem, MealItem, Meal, DayPlan, WeeklyPlan,
│                                ShoppingCheckState, AppDatabase …
├─ data/demo.ts                  dati di esempio (Emilio e Sara)
├─ sync/                         tutto ciò che parla con Google e col Worker
│  ├─ google.ts                  Google Identity Services: token a popup (1 h) e scope
│  ├─ auth.ts                    accesso persistente: sessione sul Worker, rinnovo token senza popup
│  ├─ drive.ts                   Drive REST v3: ricerca/lettura/scrittura del file, inviti e revoche
│  ├─ picker.ts                  Google Picker (scelta del file, ristretto a un solo file se serve)
│  ├─ engine.ts                  motore di sync: versione remota, merge, ricontrollo, riconnessione
│  ├─ push.ts · pushQueue.ts     iscrizione push e coda delle notifiche da inviare
├─ services/
│  ├─ merge.ts                   merge last-write-wins per record (con tombstone)
│  ├─ shoppingListEngine.ts      aggregazione e filtri della spesa (funzioni pure)
│  ├─ dbOps.ts · dbSchema.ts     mutazioni immutabili e validazione del DB
│  └─ planIO.ts                  import/export JSON del piano
├─ lib/                          foodMatch (fuzzy), units, notifications (chi avvisare e cosa), theme, actor…
├─ i18n/                         t()/tb()/tp(), dizionario inglese (en.ts) e test di copertura
├─ state/                        store (DB + cache IndexedDB + notifiche), cache, ui, overlay, media
├─ styles/                       md-tokens.css (colori, generato) · md-system.css (testo, forme, stati, movimento)
├─ components/                   ui (controlli Material 3), icons (generato), Chrome, Mascots, Sheets, Gate, ConnectSheet (flusso di collegamento),
│                                IdentityGuard, SyncCard,
│                                NotificationsCard, Notifications …
└─ views/                        TodayView, WeekView, ShoppingView, SettingsView
worker/                          Cloudflare Worker: broker OAuth (accesso persistente) + push (vedi worker/README.md)
public/push-sw.js                gestori push/notificationclick caricati dal service worker di Workbox
public/icons/ · public/cats/     icone PWA (da assets/icon-source.png) e mascotte (WebP trasparenti, 21 immagini)
scripts/generate_theme.mjs        genera src/styles/md-tokens.css dal colore di partenza (npm run theme)
scripts/generate_symbols.mjs      genera src/components/icons.tsx da Material Symbols (npm run symbols)
scripts/generate_icons.py        genera le icone PWA
.github/workflows/deploy.yml     test + build + deploy su GitHub Pages
```

---

## 3. Setup Google Cloud Console (Client ID + Drive API)

L'app non ha un backend: ogni utente accede con il proprio account Google e l'app parla direttamente con Drive. Serve **un solo** progetto Google Cloud (lo crea chi pubblica l'app).

1. Vai su <https://console.cloud.google.com/> e **crea un progetto** (es. «Meal Duo»).
2. **API e servizi → Libreria** → abilita **Google Drive API**.
   (Per il Picker abilita anche **Google Picker API**.)
3. **API e servizi → Schermata consenso OAuth**
   - Tipo utente: **Esterno**.
   - Nome app, email di assistenza, email sviluppatore.
   - **Ambiti (scope)**: aggiungi `https://www.googleapis.com/auth/drive.file` (è uno scope *non sensibile*: non richiede la verifica di Google).
   - **Utenti di prova**: finché l'app resta in stato «Test» aggiungi gli indirizzi Gmail di **tutti i familiari** (massimo 100). In alternativa premi «Pubblica app»: per `drive.file` non serve la verifica.
   - **Branding** (obbligatorio per pubblicare: senza, il pulsante *Pubblica app* resta grigio con il messaggio «devi inserire le informazioni mancanti»). In *Google Auth Platform → Branding* compila:
     - **Nome dell'app:** `Meal Duo`
     - **Email di assistenza** e **email di contatto dello sviluppatore:** il tuo indirizzo
     - **Home page dell'app:** `https://<utente>.github.io/<repo>/` (es. `https://emilioamici.github.io/meal-duo/`)
     - **Norme sulla privacy:** `https://<utente>.github.io/<repo>/privacy.html` (la pagina è inclusa nell'app: `public/privacy.html`)
     - *(facoltativi)* logo (puoi usare `assets/icon-source.png`) e condizioni di servizio.

     Prima di salvare apri i due indirizzi dal browser: l'app deve essere già pubblicata su GitHub Pages (merge + deploy), altrimenti rispondono 404. Se Google chiede i **domini autorizzati**, `github.io` non è un dominio tuo e potrebbe essere rifiutato: in quel caso serve un dominio personalizzato per Pages (con lo scope `drive.file` non è richiesta la verifica dell'app, ma i link devono essere validi).
     Poi, in *Pubblico*, premi **Pubblica app** (stato *In produzione*).
4. **API e servizi → Credenziali → Crea credenziali → ID client OAuth**
   - Tipo di applicazione: **Applicazione web**.
   - **Origini JavaScript autorizzate** (solo schema + dominio, **senza percorso**):
     - `http://localhost:5173` (sviluppo)
     - `https://<tuo-utente>.github.io` (produzione su GitHub Pages)
   - **URI di reindirizzamento**: non servono (si usa il token client GIS con popup).
   - Copia il **Client ID** (`123456-abc.apps.googleusercontent.com`).
5. *(Facoltativo, solo per «Scegli da Drive»)*
   - **Credenziali → Crea credenziali → Chiave API**: in *Restrizioni delle API* limitala a **Google Picker API**; in *Restrizioni delle applicazioni → Siti web* usa l'**origine senza percorso**: `https://<utente>.github.io/*` (e `http://localhost:5173/*`). Il Picker gira in un iframe di Google e i browser inviano ai siti di terzi solo l'origine: con un percorso (`…/meal-duo/*`) la chiave viene rifiutata con «The API developer key is invalid».
   - **App ID** = *numero del progetto* (Dashboard del progetto → «Numero progetto»).
6. In Meal Duo apri **Impostazioni → Sincronizzazione e account**, incolla il Client ID (ed eventualmente API Key e App ID) e premi **Accedi con Google**.

> Lo scope `drive.file` dà accesso **solo** ai file creati dall'app o che l'utente le ha aperto esplicitamente: Meal Duo non può leggere nient'altro del tuo Drive.

---

## 4. Accesso, condivisione e inviti

**Gate.** Senza una famiglia collegata l'app mostra a schermo intero la schermata di accesso (come MoneyDuo): **Accedi con Google** → l'app cerca il database e lo collega, oppure propone di crearlo. «Prova senza account (dati demo)» è l'unica uscita: l'app resta in locale e la famiglia si può collegare in seguito da **Impostazioni → Sincronizzazione e account** (o dalla pillola «Locale»).

**Sessione scaduta.** Con una famiglia collegata, se la sessione Google non è più valida (e sei online) il Gate di riconnessione **copre tutta l'app** e i dati restano nascosti finché non accedi; l'app resta montata sotto, inerte, così quello che stavi scrivendo non si perde. Offline si resta sui dati locali.

**Cartella del database.** Se non ne scegli una, il file si crea in `_duoDB/mealduo` del tuo Drive (le cartelle mancanti si creano; mai nella radice). Con lo scope `drive.file` l'app vede solo le cartelle che ha creato: una `_duoDB` creata da un'altra app non viene riusata e se ne crea una propria. Alla creazione della famiglia e poi da *Sincronizzazione e account → Cartella del database → Sposta* (solo il proprietario) si sceglie dove sta il file: con il Picker attivo si usa il selettore di Google, altrimenti l'esplora-cartelle interno (cartelle del tuo Drive, «Nuova cartella qui»).

### Impostazioni

Le **Impostazioni** si aprono sul telefono dall'ingranaggio in alto a destra (la freccia in alto a sinistra torna alla schermata di prima) e da 600 px dal menu laterale. Hanno la stessa struttura di Clean Duo (sezioni a scomparsa, con riepilogo da chiusa): **Aspetto** (sotto i due gattini: tema Mochi/Zenitsu/automatico con descrizione, e lingua), **Famiglia** (nome), **Membri della famiglia** (inviti), **Sincronizzazione e account**, **Notifiche**, **Catalogo alimenti** (con unione dei duplicati: la sezione «Possibili duplicati» si può comprimere e, per le coppie che in realtà sono alimenti diversi, «Sono diversi: tieni entrambi» le toglie dai suggerimenti per tutta la famiglia; è salvato nel campo `distinct` dell'alimento), **Piano alimentare (JSON)**, **Dati** (backup, ripristino, ricomincia da zero) e **Info sull'app** (le stesse voci delle altre app Duo: versione, novità, guida all'uso, cioè `info.html`, installazione sulla schermata Home, link a duoapps.it e autore).

### Chi crea la famiglia (proprietario)
1. **Accedi con Google** → l'app cerca un database `meal-duo-db.json` che l'account può vedere.
2. Se non c'è: **Crea famiglia** (nome della famiglia, il tuo nome, cartella di Drive se il Picker è attivo). Il file ha il marcatore pubblico `properties.mealduo=db` e `writersCanShare=false`: **solo il proprietario può invitare o rimuovere persone**.
3. **Impostazioni → Membri della famiglia → Invita con Google Drive**: inserisci l'email del familiare (e se è una persona già presente nel piano, collegala a quel membro). L'app concede il ruolo **Editor** sul file via Drive API e Drive manda l'email di invito.

### Chi si unisce
1. Apre l'app → **Collega Google Drive** → accede con *il proprio* account Google.
2. Se l'app trova il file (direttamente o dal ponte del Worker) lo collega da sola. Altrimenti, nella schermata «Nessuna famiglia trovata», apri il link nell'email d'invito o tocca **Cerca di nuovo**; con il Picker attivo c'è anche **Scegli il file condiviso con me**.
3. Se sul dispositivo ci sono dati propri l'app chiede se **unirli** al file o **usare solo il file**.
4. **Chi sei?** — l'account viene associato al membro (l'invito ha già salvato la sua email; se il file è stato condiviso a mano si sceglie il membro o ci si aggiunge).

Per **rimuovere** una persona: Membri → Modifica → *Rimuovi membro*: il proprietario revoca anche l'accesso al file su Drive.

### Invito per email e accesso senza Picker
Con lo scope `drive.file` Drive nega l'accesso (`404`) ai file creati da altri **anche se condivisi con te**, finché quell'app non li ha «aperti». Meal Duo usa **sempre e solo** `drive.file` e lo risolve come Clean Duo:

- **Solo per email**: si entra in una famiglia solo se chi l'ha creata invita la tua email da *Impostazioni → Famiglia*. Non c'è un codice famiglia (tolto nella 2.0.4).
- **Link d'invito**: l'email contiene un link `…#join=<ID del file>`; aprendolo (e accedendo con l'account invitato) la famiglia si apre da sola. Il link dice solo quale famiglia aprire: inoltrato ad altri non dà accesso.
- **Ponte del Worker**: se il Worker è attivo, chi ha creato la famiglia la registra sul Worker (serve l'accesso persistente). Gli invitati per email, senza Picker, leggono e scrivono il database **passando dal Worker**, che verifica a ogni richiesta che l'email sia tra i permessi del file su Drive (e con ruolo di scrittura per modificare). Togliere una persona da Drive le chiude subito anche il ponte. Dettagli, sicurezza e deploy: `worker/README.md`.
- **Senza ponte**: resta il Picker di Google, ristretto a quel solo file.

---

### Versioni e «Novità»
La versione dell'app è `2.0.N` (in `package.json`; compare in *Impostazioni → Info sull'app*). **Ogni PR che si pubblica aumenta N di uno** (2.0.0 → 2.0.1, …) e aggiunge in cima a `src/data/releases.ts` una voce con **cosa è cambiato per chi usa l'app**, in italiano e in inglese. Si passa a 3.0.0 solo quando lo decide il proprietario.

Dopo il deploy, alla prima apertura l'app mostra una volta sola il foglio «Novità dell'aggiornamento» (le versioni saltate, al massimo 5); da *Impostazioni → Info sull'app → Novità* si rivede la cronologia. Una prima installazione senza dati non mostra nulla (la versione si ricorda e basta). Controlli automatici: i test verificano che `package.json` e la prima voce di `releases.ts` coincidano e che le voci siano complete e ordinate; il workflow *Versione aumentata* (`scripts/check-version-bump.mjs`) fa fallire una PR che non aumenta la versione rispetto a `main` o che non ha la stessa versione in `package-lock.json` e in cima a `releases.ts`.

### Aggiornamento automatico
Nessun pulsante «Aggiorna» (`src/lib/autoUpdate.ts`): l'app cerca una nuova versione all'apertura, ogni ora e quando torna in primo piano, e si ricarica da sola **appena aperta** (entro 10 secondi, se non hai ancora toccato nulla) o **in background**. Mai con un foglio aperto, una bozza di testo, la scelta di un file, una sincronizzazione o un'operazione in corso (`src/lib/updateGuard.ts`; un componente con modifiche non salvate lo segnala con `useUpdateBusy`). Se il momento non arriva, la versione nuova parte alla prossima apertura. ⚠ Il service worker nuovo prende il controllo prima della ricarica: per questo l'app non deve avere parti caricate dopo l'avvio (`import()` dinamici), che la versione nuova toglierebbe dalla cache.

### Release, Dependabot e controlli automatici
- **Release automatiche** (`.github/workflows/release.yml`): a ogni merge su `main`, se manca, crea il tag `v2.0.N` e la GitHub Release con le note della versione prese da `src/data/releases.ts` (italiano e inglese, `scripts/release-notes.mjs`). Se la versione non è cambiata il tag esiste già e non succede nulla.
- **Dependabot** (`.github/dependabot.yml`): ogni lunedì una PR con gli aggiornamenti minori e patch delle dipendenze (e ogni mese quelli delle GitHub Actions); i maggiori arrivano a parte (Tailwind 4 resta escluso: serve una migrazione fatta apposta). Gli aggiornamenti di sicurezza arrivano appena escono, se in *Settings → Code security* è attivo «Dependabot security updates». Le sue PR non seguono la regola della versione.
- **CI** (`.github/workflows/ci.yml`): su ogni PR tipi, test e build; `npm audit` sulle dipendenze di produzione (fallisce con gravità alta o critica) e, come solo avviso, su tutte; l'audit gira anche ogni lunedì e a richiesta (*Actions → CI → Run workflow*). Su ogni PR, anche di Dependabot, girano pure le prove nel browser (`npm run e2e`, Playwright con Google, Drive e Worker simulati), come in Money Duo e Clean Duo.
- **Privacy** (`public/privacy.html`): contatti (LinkedIn, Instagram, segnalazioni su GitHub) e nota che report ed esportazioni si creano sul dispositivo.

### Promemoria dei pasti
In *Impostazioni → Promemoria pasti*: una notifica «è ora di Pranzo» (con gli alimenti del tuo piano) **a un orario** (per pasto, con i giorni scelti) oppure **a un evento**, tramite un indirizzo personale che un'automazione dell'app Comandi dell'iPhone può chiamare, come per Apple Wallet in MoneyDuo. Le notifiche le invia il Worker, quindi arrivano anche con l'app chiusa. **Richiede di aggiungere il cron a `wrangler.toml` e ripubblicare il Worker**: istruzioni, sicurezza e limiti in `worker/README.md`.

### Integratori
In *Impostazioni → Integratori* ogni membro ha i suoi integratori: nome, dose, uno o più orari, giorni della settimana, note e, se si vuole, le **dosi rimaste** con l'avviso «sta finendo». Nella scheda **Oggi** compaiono quelli da prendere quel giorno con il pulsante per segnarli come presi; l'app **ricorda quando** sono stati presi (`supplementLogs` nel database, una voce per dose, con l'ora) e nei dettagli mostra l'ultima volta, quante dosi previste sono state prese negli ultimi 7 e 30 giorni e lo storico, da cui si può annullare un'assunzione o segnare una dose in più. Le scorte non sono un numero che cala: sono le dosi contate meno le assunzioni registrate dopo (come la dispensa), così due dispositivi non si sovrascrivono.

**Promemoria.** Con il promemoria acceso arriva una notifica a ogni orario, **solo se quella dose non è già stata presa**; le regole le aggiorna l'app da sola sul Worker quando cambiano gli integratori. Dall'**automazione di Comandi** dell'iPhone si usa lo stesso indirizzo personale dei pasti con `?supp=<nome>` (lo si copia dai dettagli dell'integratore o da *Promemoria pasti*). Dettagli: `worker/README.md`.

**Widget per iPhone.** Mostra le dosi di oggi e le spunta dalla schermata Home (è un widget dell'app Claude, con i dati presi dal Worker). Si collega una volta: il widget mostra un codice, lo si scrive in *Impostazioni → Integratori → Widget per iPhone*. La sezione compare solo se il Worker dichiara `widget` in `/health`. Dettagli e sicurezza: `worker/README.md`.

> I dati degli integratori stanno nel file della famiglia. Un dispositivo con una versione precedente alla 1.0.44 non li vede e, se salva, li toglie dal file; tornano alla sincronizzazione successiva di un dispositivo aggiornato (il merge unisce i record). Basta che tutti aprano l'app aggiornata.

### Telefono, tablet e PC
Il layout si adatta alla larghezza (le classi di finestra di Material 3: `md` = 600 px, `lg` = 840 px, `xl` = 1200 px):

| Schermo | Navigazione | Contenuto |
|---|---|---|
| **Compatta** (< 600 px) | barra in basso con Oggi, Settimana e Spesa; Impostazioni dall'ingranaggio in alto | una colonna; i fogli salgono dal basso |
| **Media** (600–839 px) | rail stretto con icone ed etichette e il pulsante per aggiungere in cima | pasti, spesa e dispensa su 2 colonne; i fogli sono finestre centrate |
| **Espansa** (≥ 840 px) | rail che si espande e si riduce (la scelta resta salvata) | fino a 3 colonne per i pasti (`xl`), 2 per spesa e settimana, impostazioni su 2 colonne; le notifiche si aprono di lato |

Da **tastiera** i tasti **1–4** cambiano schermata (non mentre si scrive in un campo o con un foglio aperto), `Tab` scorre i comandi con un anello di focus visibile, `Esc` chiude i fogli. Con il **mouse** (anche su tablet con trackpad) il cestino delle righe della spesa compare al passaggio e con il focus: non serve trascinare. La barra di scorrimento torna visibile quando c'è un mouse. Gli screenshot si generano con `npm run e2e` (controlla anche l'assenza di scorrimento orizzontale a 390, 820, 1024 e 1440 px).

---

## 5. Sincronizzazione, offline e conflitti

**Cache locale.** Il database vive in memoria con una copia in **IndexedDB** (con la versione di Drive a cui corrisponde): l'app parte subito ed è sempre utilizzabile offline.

**Se la copia locale manca o è datata** (cache cancellata dal browser, altra versione) il motore **rilegge Drive prima di inviare qualsiasi cosa**: una copia vuota non può mai sovrascrivere il file.

**Quando si sincronizza:** all'apertura, ~2 s dopo ogni modifica, quando l'app torna visibile o online, ogni 2 minuti (anche in background) e dalla pillola in alto a destra.

**Controllo di versione.** Ogni ciclo legge la `version` del file su Drive:
1. se è cambiata → scarica il remoto e lo **fonde** con lo stato locale (record per record);
2. se il risultato differisce dal remoto → **ricontrolla la versione** subito prima di scrivere (se nel frattempo è cambiata, ripete da 1, max 3 volte) e poi carica.

**Merge senza perdite.** *Last-write-wins* su `updatedAt` per **record** con *tombstone* per le cancellazioni (giorni di piano per membro, alimenti, membri, spunte, voci extra): se Emilio spunta il riso mentre Sara aggiunge «Carta forno», **entrambe** le modifiche sopravvivono. Il merge è commutativo e idempotente (coperto da test).

> Limite onesto: Drive non offre un «if-match» sulla scrittura, quindi resta una finestra di millisecondi tra l'ultimo controllo e l'upload. Anche lì non si perde nulla in modo permanente: l'altro dispositivo conserva le proprie modifiche in locale e, alla sync successiva (versione cambiata), le ri-fonde e le ricarica.

**Sessione Google.** Due modalità:
- **A popup (senza Worker):** il token dura 1 ora; l'app lo rinnova in silenzio a ogni tocco nell'ultima ora. Se non è possibile compare «Accedi» (un tocco).
- **Persistente (con il Worker):** il Worker conserva il token di rinnovo (cifrato) e l'app ottiene token freschi da sola, anche in background: niente popup e le notifiche non si fermano. Dettagli e rischi in `worker/README.md`.

Stati della pillola: *Locale* · *Da inviare* · *Sync…* · *Sincronizzato* · *Offline* · *Accedi* · *Errore*.

---

## 5b. Worker e notifiche push (facoltativo)

`worker/` contiene un piccolo **Cloudflare Worker** (piano gratuito) che fa due cose: **accesso persistente** (broker OAuth) e **notifiche push anche con l'app chiusa**. Il Worker non ha mai accesso a Drive con i dati della famiglia: a ogni richiesta verifica il token Google di chi scrive e che abbia accesso al file; salva solo gli iscritti push (chiave `id database + email`).

Installazione passo passo: **`worker/README.md`**. In breve: `node worker/scripts/generate-vapid.mjs` → `wrangler.toml` → `wrangler kv namespace create SUBS` → `wrangler secret put …` → `wrangler deploy` → variabili GitHub `VITE_PUSH_URL` e `VITE_VAPID_PUBLIC_KEY` → rilancia il deploy.

**Cosa viene notificato** (agli altri membri con un account Google associato, mai a chi fa la modifica):

| Evento | Esempio |
|---|---|
| Voce extra aggiunta alla spesa | «Bruno ha aggiunto «Detersivo» alla spesa» |
| Articoli spuntati (chi fa la spesa si vede) | «Sara ha preso Latte» · oltre 3: «Sara ha spuntato 5 articoli» |
| Modifica del **tuo** piano da parte di un altro | «Emilio ha modificato il tuo piano · Martedì» |

Ogni notifica compare nella **campanella** dell'app (anche senza Worker, ricevuta alla sync), come avviso del telefono se l'app è in background e, con il Worker, come push ad app chiusa. Le notifiche push partono **dopo** che i dati sono arrivati su Drive (coda locale che sopravvive a offline e riavvii, scarto dopo 24 h o se la voce è stata eliminata); le spunte dello stesso autore **sostituiscono** la precedente (stesso `tag`). Si attivano da **Impostazioni → Notifiche**. Su iPhone servono iOS 16.4+ e l'app aggiunta alla Home.

---

## 5c. Varianti, pasti completati e dispensa

**Varianti.** In *Impostazioni → Catalogo alimenti → alimento → Varianti* si dichiara che un alimento ne sostituisce un altro con un fattore di conversione: «100 g di pasta = 120 g di riso». Vale nei due sensi (si dichiara su un solo alimento) e anche tra unità diverse (es. 1 pz di uova = 50 g di albume: il fattore è sempre tra le unità predefinite dei due alimenti). Nella scheda di un alimento di un pasto compare «Sostituisci con una variante»: un tocco cambia alimento e quantità (si salva con *Salva*).

**Pasto completato.** In *Oggi* ogni pasto ha una spunta: completandolo, gli alimenti vengono scalati dalla dispensa; riaprendolo vengono rimessi. La spunta vale per quella data (il giorno scelto della settimana corrente) e per quel membro, quindi il piano settimanale resta un modello che si ripete.

**Dispensa.** In *Spesa → Dispensa*. Si riempie spuntando un articolo della lista: la quantità è un campo modificabile direttamente nella riga (di partenza quanto manca) e quella che c'è al momento della spunta entra in dispensa; si può cambiare anche dopo la spunta (la dispensa si aggiorna) e con 0 non si aggiunge nulla; se si prende meno di quanto serve, il resto rimane da comprare. Togliendo la spunta la quantità esce. Trascinando una riga verso sinistra compare il cestino: l'articolo sparisce da questa spesa (compare «Ripristina» per riportarlo; «Nuova spesa» lo riporta da sola). «Nuova spesa» azzera le spunte ma non la dispensa. Si svuota completando i pasti: se manca l'alimento ma in dispensa c'è una sua variante, si scala quella (convertita); ciò che non c'è non viene scalato e l'app lo segnala. Le quantità si correggono a mano (tocco sulla riga) e si possono aggiungere alimenti col pulsante +. «Svuota dispensa» (in fondo alla Dispensa) azzera tutte le giacenze senza toccare lo storico dei pasti. «Svuota lista» (in fondo alla Lista) elimina tutte le righe della settimana guardata, anche quelle escluse dai filtri, e tutti gli extra: ciò che è già preso resta in dispensa, e le righe del piano tornano con «Ripristina» o «Nuova spesa».

**La spesa si ricalcola sempre** da piano e dispensa: da comprare = quanto serve ai pasti della settimana **non ancora completati** − quanto c'è in dispensa. Per la prossima settimana si toglie prima ciò che in dispensa serve a questa. Spunte ed eliminazioni valgono per la loro settimana (chiave `riga|lunedì`) e ricordano quanto mancava in quel momento (`gap`): se poi manca di più, perché il piano è cresciuto o la dispensa è calata, la riga torna da comprare e il nuovo acquisto si somma al precedente. I pasti non segnati come completati non scalano la dispensa.

**Come è salvata.** La dispensa non è una quantità ma un registro nel database (`pantry`): acquisti (chiave `riga|resetAt`, poi `…|2` se la riga si riprende nella stessa spesa), correzioni e pasti completati, ognuno con la propria chiave e con il merge last-write-wins per record. La giacenza si calcola (acquisti + correzioni − pasti completati), quindi due dispositivi che lavorano insieme non si sovrascrivono e la stessa spunta su due telefoni conta una volta. Chi usa ancora una versione vecchia dell'app non conosce questi campi: finché non si aggiorna può ometterli quando scrive.

---

## 6a. Storico, report Excel e piani ricorrenti

- **Piano ricorrente o settimana per settimana** (per persona, scheda *Settimana*): *Ogni settimana* è il comportamento di sempre (un piano che vale per tutte le settimane); *Una alla volta* richiede un piano per ogni settimana, inseribile a mano, copiato da una settimana passata o dal piano ricorrente. Cambiare modalità non cancella nulla.
- **Data di fine** (solo ricorrente): ultimo giorno incluso in cui il piano vale; dopo, niente pasti, spesa né promemoria. Si può togliere o cambiare.
- **Storico**: *Settimana → Storico* mostra, per la settimana scelta, i pasti spuntati con gli alimenti. Al completamento si salva un'istantanea (nome e alimenti), quindi modificare il piano dopo non altera lo storico. I pasti spuntati prima della 1.0.32 sono ricostruiti dal piano (marcati «ricostruito»).
- **Report Excel**: periodo da–a, persona o famiglia, opzione per includere i pasti previsti ma non spuntati. File `.xlsx` generato nel browser (nessuna dipendenza) con fogli *Pasti*, *Totali per alimento* e *Info*.
- **Import/export JSON**: l'export prende il piano che vale nella settimana guardata; l'import va nella settimana scelta nel foglio, sul piano ricorrente o sulle date scritte nel file (§6).
- **Settimana con un piano suo**: importando date precise mentre il piano è ricorrente, quella settimana diventa un'eccezione (record in `weekPlans` con `override: true`, copiato dalla settimana tipo per i giorni non importati). Vale anche dopo la data di fine, le modifiche fatte lì non toccano il ricorrente e *Torna al piano ricorrente* la toglie. I piani rimasti dalla modalità *Una alla volta* non hanno `override` e nel ricorrente non contano.
- **Worker**: i promemoria seguono le stesse regole (modalità, data di fine e settimane con un piano suo): dopo l'aggiornamento serve ridistribuire il Worker.

## 6. Import / export del piano in JSON

Dalla schermata **Settimana → Piano in JSON** oppure da **Impostazioni → Piano alimentare (JSON)**:

| Azione | Cosa fa |
|---|---|
| **Esporta piano** | scarica il piano attuale del membro selezionato |
| **Tracciato vuoto** | tutti i giorni e i pasti standard, nessun alimento (da compilare esternamente) |
| **Esempio** | stesso tracciato con alcuni alimenti di esempio |
| **Importa piano** | carica un `.json` o incolla il testo, **valida** lo schema, mostra un'**anteprima** (alimenti associati al catalogo / nuovi) e sostituisce il piano del membro scelto, nella settimana scelta (o in tutte, con il piano ricorrente) |

Formato (`meal-duo-plan` v1):

```json
{
  "format": "meal-duo-plan",
  "version": 1,
  "member": "Emilio",
  "days": [
    {
      "day": "Lunedì",
      "meals": [
        {
          "name": "Colazione",
          "items": [
            { "name": "Yogurt greco", "quantity": 170, "unit": "g" },
            { "name": "Fiocchi d'avena", "quantity": 40, "unit": "g" }
          ]
        }
      ]
    }
  ]
}
```

- **Date precise** (facoltative): aggiungi `"date": "2027-01-05"` a ogni giorno (il `day` si può omettere), oppure `"week": "2027-01-04"` in cima al file (un giorno qualsiasi di quella settimana) e lascia i giorni col nome. Si sostituiscono **solo i giorni presenti nel file**, anche di più settimane; il resto della settimana, le altre settimane e il piano ricorrente non cambiano. Formato `AAAA-MM-GG`; se `day` e `date` non coincidono l'import lo segnala come errore. Senza date la settimana si sceglie nel foglio di importazione (di partenza quella guardata; se è quella corrente e il piano è ricorrente, *Tutte le settimane*).
- **Varianti degli alimenti** (facoltative): `"variants": [ { "from": { "name": "Pasta", "quantity": 100, "unit": "g" }, "to": { "name": "Riso", "quantity": 120, "unit": "g" } } ]` significa «100 g di pasta = 120 g di riso» e vale nei due sensi. I due lati possono avere unità diverse (es. `1 pz` di uova = `50 g` di albume). L'unità indicata per ciascun alimento può differire da quella del catalogo solo se confrontabile (kg → g): il fattore viene salvato nell'unità del catalogo di ognuno; se non lo è (es. «100 g» per un alimento che nel catalogo è in pz) la variante viene saltata. Una variante sbagliata non blocca l'import: viene saltata con un avviso (`Variante saltata · variants[2].to: …`) e le altre entrano. I nomi si associano al catalogo come per gli alimenti del piano (i mancanti vengono creati). Le varianti sono del catalogo condiviso, non del membro: valgono per tutta la famiglia. Si possono importare **anche da sole** (file senza `days`): il piano del membro non viene toccato. L'esportazione le include tutte; il tracciato di esempio ne contiene una.
- `days` può essere un array (`day`: «Lunedì», «lun», «monday»…) oppure un oggetto indicizzato per nome del giorno. Senza date, i giorni mancanti restano vuoti.
- `quantity`: numero > 0 (accetta anche `"1,5"`). `unit`: `g`, `kg`, `ml`, `l`, `pz`, `cucchiaio`… (se manca → `g` con avviso).
- Gli errori indicano il percorso preciso (`days[2].meals[1].items[0]: …`).
- **Inserimento a mano:** quello che scrivi è un alimento nuovo, a meno che tu non scelga un suggerimento o scriva un nome identico (o un sinonimo). «Caffè» non diventa «Caffè e latte di avena» solo perché ne contiene le parole. L'abbinamento furbo qui sotto vale solo per l'import.
- **Normalizzazione dei nomi:** l'import associa i nomi al catalogo solo quando la corrispondenza è inequivocabile (stesso nome, plurale/singolare, ordine delle parole, alias, typo di 1 lettera, o un solo alimento che contiene tutte le parole). «Pollo» con due alimenti «Petto di pollo» e «Cosce di pollo» è ambiguo → viene creato come nuovo; l'anteprima mostra sempre cosa verrà associato o creato, e **Impostazioni → Catalogo alimenti** permette di unire i duplicati in un secondo momento.

---

## 7. Deploy su GitHub Pages

Il workflow `.github/workflows/deploy.yml` esegue **test → build → deploy** ad ogni push su `main`.

1. Nel repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. *(Facoltativo)* **Settings → Secrets and variables → Actions → Variables**: crea `VITE_GOOGLE_CLIENT_ID` (e `VITE_GOOGLE_API_KEY`, `VITE_GOOGLE_APP_ID`) per precompilare le impostazioni.
3. Fai push (o merge) su `main`. L'app sarà su `https://<utente>.github.io/<repo>/`.
4. Aggiungi `https://<utente>.github.io` alle **Origini JavaScript autorizzate** del Client ID (§3).

**Base path dinamico:** `vite.config.ts` ricava `base` così: `VITE_BASE` (se impostata, es. `/` per un dominio custom) → altrimenti, in GitHub Actions, `/<nome-repo>/` da `GITHUB_REPOSITORY` → altrimenti `/`. Anche `start_url` e `scope` del manifest seguono il `base`.

### Dominio personalizzato (meal-duo.duoapps.it)

Stesso schema di FM Coach: duoapps.it è registrato su Register.it e ha il DNS su Cloudflare. L'ordine conta: finché il passo 3 non è fatto l'app resta su `github.io`.

1. **DNS su Cloudflare**: `CNAME` `meal-duo` → `<utente>.github.io`, **solo DNS** (nuvola grigia), altrimenti GitHub non emette il certificato.
2. **Autorizza il nuovo indirizzo prima di spostare l'app**, senza togliere i vecchi: origine `https://meal-duo.duoapps.it` e redirect `https://meal-duo-api.duoapps.it/auth/callback` nel client OAuth; sito `https://meal-duo.duoapps.it/*` nella chiave API; `https://meal-duo.duoapps.it` in `ALLOWED_ORIGINS` del Worker (anche nel tuo `wrangler.toml`, o si perde al prossimo `wrangler deploy`).
3. **GitHub**, tutto insieme: variabile di repository `VITE_BASE` = `/`; *Settings → Pages → Custom domain* `meal-duo.duoapps.it`; rilancia il deploy; poi *Enforce HTTPS*. Con il deploy da Actions il file `CNAME` non serve.
4. **Worker**: *Settings → Domains & Routes → Custom domain* `meal-duo-api.duoapps.it`, poi `VITE_PUSH_URL` = `https://meal-duo-api.duoapps.it` e nuovo deploy. Con `workers.dev` Google mostra quell'indirizzo al posto del nome dell'app.
5. **Google Auth Platform → Branding**: nome `Meal Duo`, home `https://meal-duo.duoapps.it/info.html` (la pagina iniziale è una schermata di accesso e Google la rifiuta), privacy `…/privacy.html`, condizioni `…/termini.html`, dominio autorizzato `duoapps.it` (verificato in Search Console), nessun logo. Poi *Verifica del branding* e, una volta accettato, *Pubblica branding*.

Cambiando indirizzo il browser riparte da zero: accesso, preferenze, icona sulla Home e dati solo locali non passano dal vecchio al nuovo.

**Installazione:** su iOS → Safari → Condividi → *Aggiungi a Home*; su Android → menu → *Installa app*.

---

## 8. Icona dell'app

L'icona definitiva (i due gattini con le borse della spesa) è in `assets/icon-source.png`; da lì lo script genera tutte le icone PWA, riempiendo gli angoli bianchi con il verde menta. Per cambiarla in futuro:

1. Salva l'immagine quadrata (ideale ≥ 1024 px) come **`assets/icon-source.png`**.
2. Esegui:
   ```bash
   npm run icons      # richiede Python 3 + Pillow (pip install pillow)
   ```
   Genera `pwa-192.png`, `pwa-512.png`, `pwa-maskable-512.png` (contenuto nell'80 % centrale = safe zone), `apple-touch-icon.png` (180) e `favicon.png`.
3. Nient'altro da toccare: manifest (`vite.config.ts`) e `index.html` puntano già a questi file.

---

## 9. Test

`npm test` esegue 151 test (Vitest) che coprono:

- **Motore della spesa:** somme tra membri/giorni, conversione kg→g e l→ml, unità incompatibili su righe separate, errori di virgola mobile, esclusione di membri e giorni (singoli e combinati), tombstone, immutabilità dell'input, spunte stabili al cambio filtri, «Nuova spesa», progresso.
- **Fuzzy matching** (`pollo` → `Petto di pollo`, plurali, typo, alias, ambiguità) e unione dei duplicati con ridirezione delle voci dei piani.
- **Merge** (commutatività, idempotenza, modifiche concorrenti su record diversi, tombstone).
- **Import/export** (validazione con percorsi, round-trip export → import identico sulla spesa).
- **Motore di sync** con Drive simulato: nessuna operazione se invariato, push, merge bidirezionale, **race condition** (scrittura altrui tra lettura e scrittura), sola lettura, offline, **copia locale persa/datata che non sovrascrive Drive**, creazione/collegamento della famiglia.
- **Notifiche** (chi avvisare e cosa, raggruppamenti, mai per le proprie modifiche) e **coda push** (ordine, scarti, retry).
- **i18n**: ogni testo usato nel codice ha la traduzione inglese, segnaposto e tag coerenti, nessun testo JSX lasciato fuori da `t()`; **Drive** (cartelle, spostamento, inviti, revoche, ricerca per marcatore); **membri duplicati** per email.
- **Worker**: cifratura RFC 8291, VAPID, endpoint subscribe/notify/auth (sessioni cifrate, rinnovo, revoca), service worker push.

> L'integrazione reale con Google (OAuth, Drive, Picker) richiede un Client ID e **non** è coperta da test automatici: è verificata contro un Drive e un Worker simulati (anche con due browser, inviti e notifiche inclusi); la prova con il proprio progetto Cloud va fatta a mano (§3).

---

## 9b. Lingue (it / en)

I testi sono in italiano nel codice: `t('Testo italiano {nome}', { nome })` restituisce il testo nella lingua in uso; in inglese lo cerca in `src/i18n/en.ts` (la chiave è il testo italiano) e, se manca, ripiega sull'italiano. `tb()` accetta `<b>` e `<code>`, `tp(n, singolare, plurale)` gestisce i plurali, `dayShort/dayLong` i giorni, `locale()` date e numeri. Lingua: *Automatico* (segue il browser: italiano se `it`, altrimenti inglese), *Italiano*, *English* — da **Impostazioni → Aspetto**; si applica subito, senza ricaricare.

**Aggiungere un testo:** scrivilo con `t('…')` e aggiungi la voce in `en.ts`; `npm test` fallisce se manca la traduzione, se i segnaposto non coincidono o se resta testo JSX fuori da `t()`.
**Non si traducono i dati dell'utente:** nomi di alimenti e pasti, nomi dei membri e della famiglia, e il formato JSON del piano (giorni in italiano; l'import accetta anche i nomi inglesi). Le notifiche push sono scritte nella lingua di chi fa la modifica.

---

## 10. Decisioni di progetto

- **Mascotte generate con Gemini.** `public/cats/*.webp` sono 21 immagini con sfondo trasparente (max 480 px, WebP) disegnate da Gemini a partire da Zenitsu e Mochi: personaggi base (`mochi`, `zenitsu`, `pair`), le due che si affacciano (`*-peek`, usate da `MascotPeek`: stanno SOPRA la scheda con le zampe sul bordo, così non resta nulla di tagliato) e quelle a tema (cucina, spesa, dispensa, sveglia, calendario, nuvola, festa…). Il prompt usato è in `docs/mascotte-prompt.md`; per aggiungerne una basta il WebP in `public/cats/` e il nome in `Mascot` (`src/components/Mascots.tsx`). Dei peek è stata tolta la linea del bordo, che altrimenti si sarebbe vista doppia sul bordo della scheda.
- **Fogli come in MoneyDuo:** portal su `document.body` (nessun antenato con transform/overflow), pagina sotto bloccata mentre sono aperti, `max-h-[92dvh]`, **azione principale nel footer** e, con la tastiera aperta, altezza e posizione calcolate dal visual viewport così il foglio resta sopra la tastiera (anche su iOS, dove la tastiera non ridimensiona la pagina). Il FAB resta in un portal su `#shell-overlay` (le pagine animate con `transform` creano un containing block). La catena di altezze `html → #root → cornice` deve avere sempre `h-full`: un `div` senza altezza in mezzo fa scorrere tutto il documento e la barra in basso sparisce.
- **Colori membro**: tavolozza di 8 colori caldi/neutri presi dalle palette membro e stanza del documento; usati solo come dato scelto dall'utente (§0.2). L'iniziale sull'avatar è nera o bianca, quella che contrasta di più.
- **Celebrazione** a stelle (§3.3) al completamento della spesa, con haptic dove disponibile.
- **`prefers-reduced-motion`** gestito (transizioni CSS, onda del tocco e `MotionConfig reducedMotion="user"`).
- **Chip dei filtri**: quello attivo ha la spunta e lo sfondo pieno (le persone anche il cerchio con l'iniziale, sempre), quello escluso solo il bordo (lo stato non dipende dal solo colore).
- **FAB:** su *Oggi* aggiunge un alimento, su *Spesa* una voce extra.
- **Nessun router**, stato di navigazione in contesto React (§2.6).
- **Persistenza:** `localStorage` per DB (cache), filtri e membro selezionato; per un DB molto grande si può passare a IndexedDB senza cambiare le API dello store.

## 11. Material 3

L'interfaccia segue [Material 3](https://m3.material.io) nella versione Expressive, con l'aspetto di [Money Duo](https://github.com/emilioamici/money-duo), riferimento di tutte le app Duo. Regole da rispettare quando si aggiunge interfaccia:

- **Colori solo dai ruoli.** `npm run theme` genera `src/styles/md-tokens.css` (`--md-sys-color-*`) dal colore di partenza `#C55300`, per chiaro, scuro e contrasto aumentato. Tailwind conosce solo quei ruoli (`bg-surface-container`, `text-on-surface-variant`…): ogni sfondo va con il suo `on-*`. Per cambiare colore si modifica `SEED` nello script. L'unica eccezione sono i colori dei membri, che sono dati.
- **Tema scuro nero neutro.** Superfici, testi e contenitori secondari sono grigi puri (r = g = b); l'arancio resta su azione principale, giorni scelti e FAB, mai marrone. `src/styles/tokens.test.ts` controlla questo e i contrasti WCAG AA.
- **Testo.** Google Sans Flex, inclusa nell'app, con i 15 stili `text-display-large` … `text-label-small`. Solo maiuscola iniziale, mai tutto maiuscolo.
- **Forme.** Angoli `rounded-xs` 4, `sm` 8, `md` 12, `lg` 16, `xl` 28, `full`.
- **Pulsanti.** `.btn` + `btn-filled` (una sola azione principale), `btn-tonal`, `btn-outlined`, `btn-text`, `btn-elevated`; `btn-danger` (sfondo rosso) per ciò che elimina; `.icon-btn`; `Fab`. Sempre insieme a `.state`, che aggiunge hover 8%, focus e pressione 10% e l'onda del tocco.
- **Controlli** in `src/components/ui.tsx`: `TextField`, `SelectField`, `Chip`, `Segmented` (contorno unico, scelta in tinta), `Toggle`, `CheckRow`, `Accordion`, `Stats`, `LinearProgress`, `Spinner`.
- **Schede.** `.card` con `card-filled` (in tinta piatta, senza ombra) o `card-outlined`; dentro una scheda si usa `.box`, mai un'altra scheda piena.
- **Finestre.** `Sheet` (dal basso sul telefono, al centro da 600 px, di lato con `side`); per eliminare `ConfirmButton`, che apre un dialog con titolo e conseguenza. Gli avvisi sono snackbar in basso.
- **Navigazione.** Barra in basso, rail da 600 px, rail espandibile da 840 px. Sul telefono la barra si nasconde scorrendo in giù (`data-nav-hidden`) e FAB e snackbar scendono con lei. Da 600 px il FAB sta in cima al menu laterale.
- **Barra in alto** (`PageHeader` + `HeaderActions`), uguale in tutte le app Duo: a sinistra **i due gattini seduti** (`pair`), segno distintivo, più grandi delle icone e senza sfondo, in ogni schermata; a destra solo icone senza sfondo: sincronizzazione (`SyncButton`), campanella e, sul telefono, l'ingranaggio per ultimo. Sotto c'è il titolo grande; in Oggi è la settimana, con le frecce a destra (`WeekTitle`).
- **Persone.** `MemberPills` è un selettore a segmenti a tutta larghezza (una sola scelta); per sceglierne più d'una si usano `Chip` con `Avatar` (iniziale del nome).
- **Moduli.** `Sheet` con `action`: ✕ a sinistra, titolo, «Salva» o «Aggiungi» a destra. `footer` solo per i fogli che non sono moduli o con un'azione dal testo lungo.
- **Movimento.** Molle per ciò che si sposta e dissolvenze per colore e opacità, da `src/lib/motion.ts` e `md-system.css`; tutto si spegne con «Riduci movimento».
- **Icone.** Material Symbols Rounded: si aggiunge il nome in `scripts/generate_symbols.mjs` e si lancia `npm run symbols`.

## 12. Limiti noti

- Integrazione Google non verificabile senza credenziali: provata solo con Drive simulato (§9).
- Con `drive.file` il secondo membro deve usare il Picker (§4).
- L'accesso persistente richiede il Worker e un account Cloudflare protetto: custodisce un token di rinnovo con accesso a Drive (vedi `worker/README.md`).
- Il push ad app chiusa non è stato provato su dispositivi reali (iOS/Android): è coperto da test su cifratura, VAPID e service worker.
- Le mascotte derivano da quelle di Clean Duo e MoneyDuo (senza la fessura da salvadanaio); le varianti che mangiano sono disegnate a codice, non illustrate a mano; l'icona PWA è definitiva.
- I token GIS durano ~1 ora: se scade e il rinnovo silenzioso è bloccato dal browser, il simbolo in alto diventa un punto esclamativo rosso e basta un tocco.
- `headRevisionId`/`version` rilevano le modifiche altrui ma non c'è locking: vedi la nota sulla finestra di race in §5.
