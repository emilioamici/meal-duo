/**
 * Novità di ogni versione (la più recente per prima). A ogni deploy compare una volta sola, alla prima apertura dopo l'aggiornamento.
 *
 * REGOLA: ogni PR che si pubblica aumenta di UNO l'ultimo numero (2.0.0 → 2.0.1 …) in package.json e aggiunge qui una voce in cima,
 * in italiano e in inglese, con cosa è cambiato per chi usa l'app (non per chi la sviluppa). Il test `releases.test.ts` controlla che
 * package.json e la prima voce coincidano. Si cambia il primo numero solo quando lo decide il proprietario.
 */
export interface ReleaseItem { it: string; en: string }
export interface Release {
  version: string
  /** AAAA-MM-GG */
  date: string
  title: ReleaseItem
  items: ReleaseItem[]
}

export const RELEASES: Release[] = [
  {
    version: '3.0.9',
    date: '2027-01-02',
    title: { it: 'La spesa si ricalcola sempre', en: 'The shopping list always recalculates' },
    items: [
      { it: 'La lista mostra sempre quanto manca: ciò che serve per i pasti ancora da fare meno ciò che hai in dispensa', en: 'The list always shows what is missing: what your remaining meals need minus what is in the pantry' },
      { it: 'Se cambi il piano o la dispensa, un articolo già spuntato o eliminato torna da solo in lista quando ne serve altro', en: 'If the plan or the pantry changes, an item you already ticked or removed comes back by itself when you need more' },
      { it: 'Se prendi meno di quanto serve, in lista resta la parte che manca', en: 'If you buy less than you need, the rest stays on the list' },
      { it: 'La spesa della prossima settimana tiene da parte ciò che in dispensa serve per questa', en: 'Next week’s list sets aside what the pantry needs for this week' },
    ],
  },
  {
    version: '3.0.8',
    date: '2027-01-02',
    title: { it: 'Svuota dispensa e svuota lista', en: 'Empty pantry and empty list' },
    items: [
      { it: 'In Spesa → Dispensa, «Svuota dispensa» azzera in un colpo tutto quello che c’è in casa', en: 'In Shopping → Pantry, “Empty pantry” clears everything you have at home in one go' },
      { it: 'In fondo alla lista della spesa, «Svuota lista» toglie tutti gli articoli e gli extra: quello che hai già preso resta in dispensa e gli articoli del piano si possono ripristinare', en: 'At the bottom of the shopping list, “Empty list” removes all items and extras: what you already bought stays in the pantry, and items from the plan can be restored' },
    ],
  },
  {
    version: '3.0.7',
    date: '2027-01-02',
    title: { it: 'Importa il piano della settimana che vuoi', en: 'Import a plan for the week you want' },
    items: [
      { it: 'In «Importa piano JSON» scegli per quale settimana vale il piano: quella di adesso e le altre restano come sono, anche se usi il piano ricorrente', en: 'In “Import JSON plan” you choose which week the plan is for: the current one and the others stay as they are, even with a recurring plan' },
      { it: 'Il file può contenere date precise, anche di più settimane: cambiano solo quei giorni. Il tracciato e il prompt per AI spiegano come scriverle', en: 'The file can contain specific dates, even across several weeks: only those days change. The template and the AI prompt explain how to write them' },
      { it: 'Nella scheda Piano, una settimana importata a parte si riconosce e con un tocco torna al piano ricorrente', en: 'In the Plan tab, a week imported on its own is marked, and one tap takes it back to the recurring plan' },
    ],
  },
  {
    version: '3.0.6',
    date: '2026-12-31',
    title: { it: 'Info sull’app più complete', en: 'A fuller “About the app”' },
    items: [
      { it: 'In Impostazioni → Info sull’app ora trovi anche la guida all’uso, come aggiungere Meal Duo alla schermata Home di iPhone, Android o computer, e chi ha creato l’app, come nelle altre app Duo', en: 'Settings → About the app now also has the user guide, how to add Meal Duo to the home screen on iPhone, Android or computer, and who made the app, as in the other Duo apps' },
    ],
  },
  {
    version: '3.0.5',
    date: '2026-12-31',
    title: { it: 'Info sull’app e le altre app Duo', en: 'About the app and the other Duo apps' },
    items: [
      { it: 'In Impostazioni c’è la sezione «Info sull’app», con la versione, le novità e il link a duoapps.it, la pagina di Zenitsu, Mochi e di tutte le app Duo', en: 'Settings now has an “About the app” section with the version, what’s new and a link to duoapps.it, the page of Zenitsu, Mochi and all the Duo apps' },
    ],
  },
  {
    version: '3.0.4',
    date: '2026-12-30',
    title: { it: 'Integratori sulla schermata Home', en: 'Supplements on your Home Screen' },
    items: [
      { it: 'Con il widget per iPhone vedi gli integratori di oggi e li spunti senza aprire l’app: le spunte arrivano anche qui. Si collega con un codice da Impostazioni → Integratori', en: 'With the iPhone widget you see today’s supplements and tick them without opening the app: the ticks show up here too. Connect it with a code from Settings → Supplements' },
    ],
  },
  {
    version: '3.0.3',
    date: '2026-12-28',
    title: { it: 'Prompt AI per importare il piano', en: 'AI prompt for plan import' },
    items: [
      { it: 'Nel modulo «Importa piano JSON» ora c’è il tasto «Copia prompt per AI» per far convertire subito a un assistente AI il proprio piano nel formato importabile', en: 'The “Import JSON plan” form now has a “Copy AI prompt” button to let an AI assistant convert your meal plan into the importable format' },
    ],
  },
  {
    version: '3.0.2',
    date: '2026-12-27',
    title: { it: 'Menu + sempre allineato e aggiunta pasti/alimenti immediata', en: 'Aligned + menu and instant meal/food creation' },
    items: [
      { it: 'Sistemato il menu del tasto + su telefono: non si sovrappone più al pulsante di chiusura quando si scorre la pagina', en: 'Fixed the + button menu on mobile so it never overlaps the close button when scrolling' },
      { it: 'Dal tasto + in Oggi ora puoi aggiungere subito un pasto o un alimento anche quando la settimana è ancora vuota', en: 'From the + button in Today, you can now add a meal or food right away even before setting up the week plan' },
    ],
  },
  {
    version: '3.0.1',
    date: '2026-12-26',
    title: { it: 'Nuova icona dell’app', en: 'New app icon' },
    items: [
      { it: 'Rinnovata l’icona dell’app con i due gattini chef su sfondo caldo salvia e pesca, subito riconoscibile rispetto a Money Duo', en: 'Refreshed the app icon with the two chef cats on a warm sage and peach background, clearly distinct from Money Duo' },
    ],
  },
  {
    version: '3.0.0',
    date: '2026-12-26',
    title: { it: 'Piano e Storico separati, integratori in alto e impostazioni compatte', en: 'Separate Plan and History tabs, supplements at the top and compact settings' },
    items: [
      { it: 'Piano e Storico sono ora due schede separate nella barra di navigazione, e nello Storico compaiono anche gli integratori presi', en: 'Plan and History are now two separate tabs in the navigation bar, and History includes taken supplements too' },
      { it: 'In Oggi gli integratori compaiono sempre in alto, anche prima di impostare il piano della settimana', en: 'In Today, supplements always appear at the top, even before setting up the week plan' },
      { it: 'In Piano «Impostazioni del piano» si apre dal pulsante sotto ai membri; in Storico il report Excel si apre dalla barra in alto e permette di esportare pasti, integratori o entrambi', en: 'In Plan, “Plan settings” opens from the button below members; in History, the Excel report opens from the top bar and lets you export meals, supplements or both' },
      { it: 'Mascotte riallineate allo stile di Money Duo', en: 'Mascots realigned with Money Duo\'s style' },
    ],
  },
  {
    version: '2.0.6',
    date: '2026-12-26',
    title: { it: 'Azioni piano in alto, icone integratori e rifiniture Material 3', en: 'Top-bar plan actions, supplement icons and Material 3 polish' },
    items: [
      { it: 'In Settimana → Piano, Import/Export JSON e «Svuota piano» (anche per tutte le settimane successive) stanno nella barra in alto accanto alle Impostazioni', en: 'In Week → Plan, JSON Import/Export and “Clear plan” (also for all following weeks) sit in the top bar next to Settings' },
      { it: 'Puoi scegliere un\'icona per ogni integratore (capsula, compressa, misurino, gocce, liquido), mostrata a sinistra in Oggi e nelle Impostazioni', en: 'You can pick an icon for each supplement (capsule, tablet, scoop, drops, liquid), shown on the left in Today and Settings' },
      { it: 'Il pulsante + in Oggi apre un menu rapido M3 Expressive; in Spesa la Modalità supermercato mostra una barra in cima per uscire con un tocco', en: 'The + button in Today opens a quick M3 Expressive menu; in Shopping, Supermarket mode shows a top bar to exit in one tap' },
    ],
  },
  {
    version: '2.0.5',
    date: '2026-12-26',
    title: { it: 'Pianificazione rapida, modalità supermercato e integratori dal +', en: 'Quick planning, supermarket mode and supplements from +' },
    items: [
      { it: 'Puoi salvare un pasto come modello e riapplicarlo (anche scalando le dosi ×1, ×1.5 o ×2), e copiare un pasto o un giorno anche sul piano di un altro membro', en: 'You can save a meal as a template and apply it again (even scaling quantities ×1, ×1.5 or ×2), and copy a meal or a day onto another member\'s plan too' },
      { it: 'In Oggi, con più persone in famiglia, «Cuciniamo insieme» somma le dosi degli stessi pasti per cucinare in una volta sola', en: 'In Today, with multiple family members, “Cook together” combines quantities for shared meals so you can cook in one go' },
      { it: 'In Spesa arrivano la Modalità supermercato (schermo sempre acceso), l\'ordine personalizzabile delle corsie, il filtro «Al netto della dispensa» e la lista veloce per incollare più voci extra insieme', en: 'In Shopping you now get Supermarket mode (screen awake), custom aisle order, the “Net of pantry” filter and a quick list to paste multiple extra items at once' },
      { it: 'In Dispensa puoi impostare una soglia minima per ogni alimento e vedere subito cosa sta finendo, con un tocco per aggiungerlo alla spesa', en: 'In Pantry you can set a low-stock threshold for any food and see what is running low, with one tap to add it to shopping' },
      { it: 'Dal pulsante + in Oggi ora puoi aggiungere subito anche un nuovo integratore', en: 'From the + button in Today you can now add a new supplement right away too' },
    ],
  },
  {
    version: '2.0.4',
    date: '2026-12-26',
    title: { it: 'In famiglia si entra solo con l\'invito per email', en: 'Join a family only by email invite' },
    items: [
      { it: 'Il codice famiglia (ID famiglia) non c\'è più: chi ha creato la famiglia invita le persone con la loro email, da Impostazioni → Famiglia', en: 'The family code (family ID) is gone: whoever created the family invites people by email, from Settings → Family' },
      { it: 'Chi è già in una famiglia non deve fare nulla: accesso e dati restano gli stessi', en: 'If you are already in a family there is nothing to do: your access and data stay the same' },
      { it: 'Nei filtri della Spesa ogni persona ha il cerchio con l\'iniziale del nome', en: 'In the Shopping filters each person has a circle with their initial' },
    ],
  },
  {
    version: '2.0.3',
    date: '2026-12-24',
    title: { it: 'Barra in alto e selettori come in Money Duo', en: 'Top bar and selectors like Money Duo' },
    items: [
      { it: 'Mochi e Zenitsu stanno sempre in alto a sinistra, in ogni schermata', en: 'Mochi and Zenitsu are always at the top left, on every screen' },
      { it: 'Le Impostazioni si aprono dall\'ingranaggio in alto a destra: sul telefono la barra in basso ha solo Oggi, Settimana e Spesa', en: 'Settings open from the gear at the top right: on phones the bottom bar only has Today, Week and Shopping' },
      { it: 'La sincronizzazione è un simbolo: nuvola con la spunta verde se è tutto salvato, frecce che girano mentre lavora, punto esclamativo rosso se qualcosa non va', en: 'Sync is now an icon: a cloud with a green check when everything is saved, spinning arrows while it works, a red exclamation mark when something is wrong' },
      { it: 'Le persone si scelgono con un selettore unico a tutta larghezza e la settimana è il titolo grande di Oggi, con le frecce accanto', en: 'Pick a person with one full-width selector; the week is now the large title on Today, with arrows beside it' },
      { it: 'Nei moduli «Salva» e «Aggiungi» sono in alto a destra; su tablet il pulsante per aggiungere sta in cima al menu', en: 'In forms, Save and Add are at the top right; on tablets the add button is at the top of the menu' },
    ],
  },
  {
    version: '2.0.2',
    date: '2026-12-24',
    title: { it: 'Pagina di presentazione e condizioni d\'uso', en: 'About page and terms of use' },
    items: [
      { it: 'Ci sono una pagina pubblica che spiega cos\'è Meal Duo e le condizioni d\'uso, in italiano e in inglese: le trovi accanto all\'informativa sulla privacy.', en: 'There is now a public page explaining what Meal Duo is, and the terms of use, in Italian and English: you will find them next to the privacy policy.' },
      { it: 'Presto Meal Duo si sposterà su meal-duo.duoapps.it. Quel giorno dovrai accedere di nuovo con Google, riattivare le notifiche e aggiungere di nuovo l\'icona alla schermata Home; i dati della famiglia su Drive restano gli stessi. Se usi l\'app senza account, esporta prima i piani.', en: 'Meal Duo will soon move to meal-duo.duoapps.it. On that day you will need to sign in with Google again, turn notifications back on and add the icon to your home screen again; your family\'s data on Drive stays the same. If you use the app without an account, export your plans first.' },
    ],
  },
  {
    version: '2.0.1',
    date: '2026-12-24',
    title: { it: 'Stesso stile di Money Duo', en: 'Same style as Money Duo' },
    items: [
      { it: 'Selettori, campi di testo, schede e pulsanti ora hanno lo stesso aspetto di Money Duo; il tasto + è arancio pieno anche nel tema chiaro.', en: 'Selectors, text fields, cards and buttons now look the same as in Money Duo; the + button is solid orange in the light theme too.' },
      { it: 'Sul telefono la barra in basso si nasconde mentre scorri in giù e torna quando risali, così vedi più contenuto.', en: 'On phones the bottom bar hides while you scroll down and comes back when you scroll up, so you see more content.' },
      { it: 'Sul computer il pulsante per aggiungere sta in cima al menu, anche in Settimana e Impostazioni.', en: 'On computers the add button sits at the top of the menu, in Week and Settings too.' },
      { it: 'I pulsanti che eliminano qualcosa si riconoscono dallo sfondo rosso.', en: 'Buttons that delete something stand out with a red background.' },
    ],
  },
  {
    version: '2.0.0',
    date: '2026-12-23',
    title: { it: 'Un nuovo aspetto: Material 3', en: 'A new look: Material 3' },
    items: [
      { it: 'Tutta l\'app è stata ridisegnata con lo stile di Google: colori, caratteri, icone, pulsanti, campi e schede nuovi. Le funzioni e i tuoi dati restano gli stessi.', en: 'The whole app has been redesigned in Google\'s style: new colours, type, icons, buttons, fields and cards. Features and your data stay the same.' },
      { it: 'Il tema scuro è nero e grigio neutro, con l\'arancio solo dove serve; ogni testo ha un contrasto più leggibile.', en: 'The dark theme is neutral black and grey, with orange only where it matters; all text has more readable contrast.' },
      { it: 'Su tablet e computer il menu sta di lato e puoi ridurlo o espanderlo; sul telefono resta in basso.', en: 'On tablets and computers the menu sits at the side and you can collapse or expand it; on phones it stays at the bottom.' },
      { it: 'Prima di eliminare qualcosa l\'app ti chiede conferma in una finestra che spiega cosa succede, al posto del secondo tocco sullo stesso pulsante.', en: 'Before deleting something the app asks for confirmation in a window that explains what will happen, instead of a second tap on the same button.' },
    ],
  },
  {
    version: '1.0.45',
    date: '2026-12-22',
    title: { it: 'L\'app si aggiorna da sola', en: 'The app updates itself' },
    items: [
      { it: 'Le nuove versioni si installano da sole quando apri l\'app o quando la lasci in background: non devi chiuderla e riaprirla.', en: 'New versions install themselves when you open the app or leave it in the background: no need to close and reopen it.' },
      { it: 'Un aggiornamento non ti interrompe più: aspetta se hai un foglio aperto, un testo o dei promemoria non ancora salvati, o un accesso in corso.', en: 'An update no longer interrupts you: it waits if you have a sheet open, unsaved text or reminders, or a sign-in in progress.' },
    ],
  },
  {
    version: '1.0.44',
    date: '2026-12-18',
    title: { it: 'Integratori, con promemoria', en: 'Supplements, with reminders' },
    items: [
      { it: 'Nuova sezione Integratori in Impostazioni: per ognuno nome, dose, orari, giorni e, se vuoi, quante dosi restano, con l\'avviso quando stanno per finire.', en: 'New Supplements section in Settings: for each one set name, dose, times, days and, if you like, how many doses are left, with a warning when they are running out.' },
      { it: 'Nella scheda Oggi trovi gli integratori da prendere e li segni come presi con un tocco: l\'app ricorda giorno e ora, e nei dettagli mostra l\'ultima volta, quante dosi hai preso negli ultimi 7 e 30 giorni e lo storico.', en: 'The Today tab shows the supplements to take and you mark them as taken with one tap: the app remembers the day and time, and the details show the last time, how many doses you took in the last 7 and 30 days, and the history.' },
      { it: 'Promemoria a orario anche con l\'app chiusa, che non arriva se l\'hai già preso; oppure dalle automazioni dell\'app Comandi dell\'iPhone (fine dell\'allenamento, sveglia…) con il tuo indirizzo personale.', en: 'Timed reminders even with the app closed, skipped if you have already taken it; or from iPhone Shortcuts automations (end of a workout, alarm…) using your personal address.' },
    ],
  },
  {
    version: '1.0.43',
    date: '2026-12-17',
    title: { it: 'Nuove mascotte, senza tagli', en: 'New mascots, no more cut-offs' },
    items: [
      { it: 'Zenitsu e Mochi hanno un nuovo disegno ad acquerello, e arrivano tante nuove mascotte a tema: in cucina, a fare la spesa, in dispensa, con la sveglia, sul calendario e a festeggiare.', en: 'Zenitsu and Mochi have a new watercolour look, and many new themed mascots arrive: cooking, shopping, in the pantry, with the alarm clock, on the calendar and celebrating.' },
      { it: 'I gattini che si affacciano sulle schede ora stanno sopra il bordo con le zampe appoggiate: attraverso il vetro non si vede più nessuna parte tagliata.', en: 'The kittens peeking over cards now sit on top of the edge with their paws resting on it: no cut-off part shows through the glass any more.' },
    ],
  },
  {
    version: '1.0.42',
    date: '2026-12-17',
    title: { it: 'Più vetro e più trasparenza', en: 'More glass, more transparency' },
    items: [
      { it: 'Dietro l\'app c\'è ora uno sfondo colorato e caldo, che si vede attraverso le barre, i pulsanti e i fogli di vetro.', en: 'There is now a warm, colourful background behind the app, visible through the glass bars, buttons and sheets.' },
      { it: 'Le schede sono traslucide e lasciano intravedere lo sfondo; il vetro è più trasparente, con riflessi di luce sui bordi e, su Chrome ed Edge, la rifrazione dei bordi come una lente.', en: 'Cards are translucent and let the background show through; the glass is clearer, with light reflections on its edges and, on Chrome and Edge, lens-like refraction at the edges.' },
      { it: 'Con «Riduci trasparenza» o «Aumenta contrasto» attivi l\'app torna a superfici piene.', en: 'With Reduce Transparency or Increase Contrast on, the app goes back to solid surfaces.' },
    ],
  },
  {
    version: '1.0.41',
    date: '2026-12-17',
    title: { it: 'Più controlli prima di ogni aggiornamento', en: 'More checks before every update' },
    items: [
      { it: 'Prima di ogni aggiornamento l\'app viene provata in automatico in un browser (famiglia condivisa, promemoria, piani, layout e Novità), come Money Duo e Clean Duo: meno sorprese dopo l\'aggiornamento.', en: 'Before every update the app is now tested automatically in a browser (shared family, reminders, plans, layout and What’s new), like Money Duo and Clean Duo: fewer surprises after an update.' },
    ],
  },
  {
    version: '1.0.40',
    date: '2026-12-17',
    title: { it: 'Nuovo look in stile Liquid Glass', en: 'A new Liquid Glass look' },
    items: [
      { it: 'La barra delle schede, la barra laterale, i pulsanti in alto, il pulsante + e i fogli sono ora in vetro: galleggiano sopra le schede e lasciano intravedere quello che c\'è sotto.', en: 'The tab bar, the sidebar, the top buttons, the + button and the sheets are now made of glass: they float above your cards and let what is underneath show through.' },
      { it: 'Colori, testi e misure come nelle app Apple più recenti: titoli grandi, righe più alte e comode da toccare, pulsanti e selettori a capsula, schede con angoli più morbidi.', en: 'Colours, text and sizes like the latest Apple apps: large titles, taller rows that are easier to tap, capsule buttons and pickers, cards with softer corners.' },
      { it: 'I fogli si aprono staccati dai bordi dello schermo, con «Chiudi» in alto a sinistra; gli interruttori e i pulsanti di vetro reagiscono al tocco.', en: 'Sheets now open inset from the screen edges, with “Close” at the top left; switches and glass buttons react to your touch.' },
      { it: 'Rispetta «Riduci trasparenza», «Aumenta contrasto» e «Riduci movimento» del telefono.', en: 'Follows your phone’s Reduce Transparency, Increase Contrast and Reduce Motion settings.' },
    ],
  },
  {
    version: '1.0.38',
    date: '2026-12-17',
    title: { it: 'Contatti per la privacy nell\'app', en: 'Privacy contact in the app' },
    items: [
      { it: 'Accanto all\'informativa sulla privacy, nelle Impostazioni e nella schermata di accesso, c\'è il link «Contatti e segnalazioni»: apre la pagina GitHub dove puoi fare domande sui tuoi dati o segnalare un problema.', en: 'Next to the privacy policy, in Settings and on the sign-in screen, there is a “Contact and reports” link: it opens the GitHub page where you can ask about your data or report a problem.' },
    ],
  },
  {
    version: '1.0.37',
    date: '2026-12-04',
    title: { it: 'Il database in una cartella dedicata', en: 'The database in a dedicated folder' },
    items: [
      { it: 'Quando crei una famiglia, il database su Drive non finisce più nella radice del tuo Drive: viene creato nella cartella «_duoDB/mealduo» (se non c\'è, la crea l\'app). Puoi sempre scegliere un\'altra cartella.', en: 'When you create a family, the database on Drive no longer lands in the root of your Drive: it is created in the “_duoDB/mealduo” folder (the app creates it if missing). You can still pick another folder.' },
    ],
  },
  {
    version: '1.0.36',
    date: '2026-12-03',
    title: { it: 'Privacy: contatti e file sul dispositivo', en: 'Privacy: contacts and on-device files' },
    items: [
      { it: 'L\'informativa sulla privacy ora indica come contattare chi gestisce l\'app e spiega che il report Excel e i file JSON si creano sul tuo dispositivo, senza passare da server.', en: 'The privacy policy now says how to contact whoever runs the app and explains that the Excel report and JSON files are created on your device, without going through any server.' },
    ],
  },
  {
    version: '1.0.35',
    date: '2026-12-01',
    title: { it: 'Spesa più ordinata, «Oggi» più compatto', en: 'Tidier shopping, more compact Today' },
    items: [
      { it: 'Nella lista della spesa gli articoli già spuntati o già coperti dalla dispensa passano in fondo, in una scheda «Già presi o in dispensa»; in alto restano solo quelli da comprare.', en: 'In the shopping list, items already ticked or already covered by the pantry move to the bottom, in a “Got or already in the pantry” card; only what you still need to buy stays on top.' },
      { it: 'In «Oggi» le righe degli alimenti sono più compatte, come nelle Transazioni di Money Duo.', en: 'In “Today” the food rows are more compact, like the Money Duo transactions.' },
    ],
  },
  {
    version: '1.0.34',
    date: '2026-12-01',
    title: { it: 'Oggi come le transazioni', en: 'Today like the transactions' },
    items: [
      { it: 'In «Oggi» ogni pasto è una scheda con la barra del nome in alto, il tondo per segnarlo come completato e gli alimenti in righe con la quantità a destra.', en: 'In “Today” each meal is a card with the name bar on top, a round button to mark it done, and foods as rows with the quantity on the right.' },
      { it: 'Scorri un alimento verso sinistra per eliminarlo; «Aggiungi alimento» è l\'ultima riga di ogni pasto.', en: 'Swipe a food left to delete it; “Add food” is the last row of each meal.' },
    ],
  },
  {
    version: '1.0.33',
    date: '2026-12-01',
    title: { it: 'Report Excel più facile da trovare', en: 'Excel report easier to find' },
    items: [
      { it: 'In «Settimana» c\'è il pulsante «Cosa ho mangiato · report Excel» che apre lo Storico con il download.', en: 'In “Week” there is a “What I ate · Excel report” button that opens the History with the download.' },
      { it: 'Corretti i campi data (Dal/Al e data di fine), che su iPhone uscivano dalla scheda.', en: 'Fixed the date fields (From/To and end date), which spilled out of the card on iPhone.' },
    ],
  },
  {
    version: '1.0.32',
    date: '2026-12-01',
    title: { it: 'Storico, report Excel e piani ricorrenti', en: 'History, Excel report and recurring plans' },
    items: [
      { it: 'In «Settimana» c\'è il nuovo Storico: scegli una settimana e vedi cosa hai mangiato, giorno per giorno (contano i pasti che hai spuntato).', en: 'The new History in “Week” shows what you ate in any week, day by day (ticked meals count).' },
      { it: 'Puoi scaricare un report Excel di quello che hai mangiato in un periodo da–a, per una persona o per tutta la famiglia, con i totali per alimento.', en: 'You can download an Excel report of what you ate between two dates, for one person or the whole family, with totals per food.' },
      { it: 'Per ogni persona scegli se il piano è ricorrente (vale ogni settimana) oppure da inserire settimana per settimana, anche copiandolo da una settimana passata.', en: 'For each person you choose whether the plan is recurring (every week) or entered week by week, optionally copied from a past week.' },
      { it: 'Un piano ricorrente può avere una data di fine: dopo quel giorno non ci sono più pasti, spesa e promemoria.', en: 'A recurring plan can have an end date: after that day there are no more meals, shopping or reminders.' },
      { it: 'Oggi e Settimana si possono sfogliare per settimana, e la Spesa può essere preparata anche per la prossima settimana. I pasti dei giorni passati si possono spuntare a posteriori.', en: 'Today and Week can be browsed week by week, and Shopping can be prepared for next week too. Meals on past days can be ticked afterwards.' },
    ],
  },
  {
    version: '1.0.31',
    date: '2026-12-01',
    title: { it: 'Lista della spesa come le transazioni', en: 'Shopping list like the transactions' },
    items: [
      { it: 'Gli articoli della spesa sono righe in un\'unica scheda per categoria, con il tondo per segnare «preso», il nome, i dettagli sotto e la quantità a destra.', en: 'Shopping items are rows in a single card per category, with a round button to mark “got”, the name, details below and the quantity on the right.' },
      { it: 'Scorri una riga verso sinistra per eliminarla; con il mouse il cestino compare al passaggio.', en: 'Swipe a row left to delete it; with a mouse the bin appears on hover.' },
    ],
  },
  {
    version: '1.0.30',
    date: '2026-11-30',
    title: { it: 'Un design più essenziale', en: 'A simpler design' },
    items: [
      { it: 'Oggi e Spesa hanno un riepilogo a tre numeri al posto della scheda grande con la barra: alimenti, pasti completati e peso; da comprare, presi e totale.', en: 'Today and Shopping now have a three-number summary instead of the big card with a bar: foods, meals done and weight; to buy, got and total.' },
      { it: 'Meno decorazioni: tolte le icone dai singoli alimenti (spesa, dispensa, catalogo), i badge per persona e il banner di fine giornata. Le informazioni di ogni articolo stanno in una riga sola.', en: 'Fewer decorations: removed the icons from individual foods (shopping, pantry, catalogue), the per-person badges and the end-of-day banner. Each item\'s details fit on one line.' },
      { it: 'Nei pasti il titolo apre la modifica e resta un solo «+» discreto; titoli di pagina più piccoli.', en: 'In meals the title opens editing and a single discreet “+” remains; smaller page titles.' },
    ],
  },
  {
    version: '1.0.29',
    date: '2026-11-28',
    title: { it: 'Promemoria dei pasti e novità a ogni aggiornamento', en: 'Meal reminders and news on every update' },
    items: [
      { it: 'Promemoria dei pasti: in Impostazioni → Promemoria pasti scegli a che ora ricevere «è ora di Pranzo», con gli alimenti del tuo piano, anche con l\'app chiusa.', en: 'Meal reminders: in Settings → Meal reminders choose when to get “time for Lunch”, with the foods in your plan, even when the app is closed.' },
      { it: 'Anche a un evento: un\'automazione dell\'app Comandi dell\'iPhone può far partire il promemoria, per esempio alla fine di un allenamento.', en: 'Also on an event: an iPhone Shortcuts automation can trigger the reminder, for example at the end of a workout.' },
      { it: 'Corretto un errore nell\'inserimento degli alimenti: scrivendo «Caffè» non viene più riusato «Caffè e latte di avena»; un nome nuovo resta un alimento nuovo.', en: 'Fixed a bug when adding foods: typing “Coffee” no longer reuses “Coffee and oat milk”; a new name stays a new food.' },
      { it: 'Novità e versione: da ora, dopo ogni aggiornamento, qui trovi cosa è cambiato; il numero di versione è in fondo alle Impostazioni.', en: 'News and version: from now on, after every update you\'ll find what changed here; the version number is at the bottom of Settings.' },
    ],
  },
]
