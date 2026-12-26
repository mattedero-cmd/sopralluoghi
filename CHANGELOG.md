# Novità per versione

Le voci sono in ordine dal più recente. La data di build che l'app mostra in
Impostazioni → «Versione dell'app» è indipendente da questi numeri: è la data
in cui la copia in cache è stata generata.

> Nota su cache e aggiornamenti: in questo progetto **non esistono**
> `service-worker.js`, `CACHE_NAME` né stringhe `?v=` da tenere allineate a
> mano. Il service worker lo genera `vite-plugin-pwa` a ogni build, con gli
> hash dei file nel precache: basta pubblicare una build nuova e il pulsante
> «Aggiorna all'ultima versione» fa il resto.

## 1.111.0 — Caccia ai bug: misure di taglio, salvataggi, porte, uso senza rete

- **Sincronizzazione.** «Sincronizza adesso» non riscrive più le correzioni con una copia
  vecchia, non fa tornare le cose cancellate e non rovina più le foto dei dettagli. I volti
  oscurati lo restano anche nella copia sul cloud. Collegare un telefono nuovo non svuota più
  dati professionali, regime fiscale e piè di pagina dei PDF sugli altri; dopo «Ripristina da
  file» la prima lettera scritta non cancella più le impostazioni ripristinate.
- **Misure di taglio.** Sotto falda, fuori squadro, trapezi a piombo, quote oblique, teli più
  larghi del rotolo e metri coi millimetri: il pezzo copre sempre il vetro. Un lato senza misura
  o scritto a zero si segna con «≈» invece di uscire come se fosse misurato. **I piani di taglio
  e le divisioni in teli già salvati per finestre storte vanno rifatti.**
- **Misure nell'editor.** «Usa come scala» non tocca più le misure prese col metro e «Annulla»
  annulla anche la scala; le misure prese dalla foto si aggiornano ricalibrando, quelle scritte
  a mano no; cambiare raggio e diametro non dimezza il pezzo; «62,5» scritto sulla foto non
  diventa più 625; «Salva» nella scheda della parete non arrotonda più 0,85 × 2,13 m a 0,9 × 2,1.
- **Dita.** Zoom e secondo dito non fanno più perdere i punti di una forma a metà, e «Annulla»
  con una forma a metà non cancella quella finita prima.
- **Piano di taglio e preventivo.** Le modifiche restano anche uscendo subito; un piano già
  modificato non viene più riscritto aprendo «Nesting»; le porte in kit non si contano due
  volte; svuotare la lista e il cestino chiedono conferma; uno zero di troppo non ferma più la
  pagina; i totali del preventivo tornano al centesimo e uno sconto tolto resta tolto.
- **Rilievo porta.** La guida non si blocca più a metà e non salta domande; la battuta con
  imbotte o doppia battuta si chiede davvero, e le strisce escono giuste; «Duplica» dentro la
  scheda di una porta salvata ne crea una nuova invece di riscrivere quella di partenza; foto,
  scorte e ultime modifiche restano anche chiudendo subito; nelle porte a due ante i numeri
  della distinta sono quelli dei disegni di montaggio.
- **Progetti, preset e materiali.** Togliere e rimettere un materiale non lascia più forme
  orfane; oblò e unità di misura prendono l'abbondanza giusta; spostando foto e sezioni in un
  altro progetto vanno con loro materiali, porte e misure ripetute; duplicare un progetto tiene
  le foto in ordine; un doppio tocco non crea più due progetti, due porte o due piante.
- **Senza rete.** Il rilievo porta e l'anteprima dei PDF si aprono anche senza rete;
  «Aggiorna» senza rete non lascia più il telefono senza app, e una versione nuova non ricarica
  più la pagina mentre si lavora: aspetta che l'app si chiuda, o il pulsante nelle Impostazioni.
- **Tante foto.** L'app non carica più tutte le immagini insieme: aprire l'archivio, un progetto,
  l'editor o il piano di taglio, fare un backup e ripristinarlo usano da tre a sei volte meno
  memoria.
- **Panoramica.** «Ancora» dopo «Fine» riaccende la fotocamera, i bordi non vengono più neri, il
  consiglio di rifare uno scatto funziona e «Annulla» chiede prima di buttare gli scatti.
- **PDF e finestre.** Se un PDF non riesce lo si dice e si può riprovare; se ci mette tanto, alla
  fine c'è un pulsante per condividerlo. Un tocco fuori da una finestra non butta più quello che
  si è scritto. Una pagina con un dato rovinato lo dice, invece di lasciare lo schermo nero.

## 1.110.0 — L'esposizione misurata con la bussola del telefono

- Nel menu della bussola 🧭 di ogni foto c'è «Misura con la bussola del telefono»: si tiene il
  telefono in piano con la parte alta verso l'esterno dell'edificio (da dentro si punta fuori
  attraverso il vetro, da fuori si dà la schiena al vetro), «Leggi la direzione» e in due
  secondi esce la direzione esatta in gradi con il suo settore (es. Sud-Ovest, 212°).
- Le letture si mediano sul cerchio e si corregge la declinazione magnetica del Trentino (circa
  4°). Se la bussola è disturbata (telai in alluminio, travi) lo dice e chiede di rifare; se il
  telefono non è in piano avvisa; «Gira di 180°» se si è puntato dalla parte sbagliata.
- Sull'iPhone la prima volta chiede il permesso ai sensori di movimento.
- Gli 8 settori a mano restano nello stesso menu. La bussola della foto mostra anche i gradi
  quando sono stati misurati, e «Manda a Medis» li manda.

## 1.109.0 — L'esposizione si dice foto per foto

- Sopra ogni foto del sopralluogo c'è una bussola 🧭: un tocco e si sceglie da che parte
  guardano i vetri (Nord, Sud-Ovest… o orizzontale per i lucernari). Finché non è detta è rossa
  con il punto di domanda. Si cambia anche dalle note della foto.
- La bussola compare solo con il collegamento a Medis impostato: nei lavori senza pellicole
  solari non c'è.
- L'esposizione non si chiede più nella sezione. Le sezioni che ce l'avevano dalla 1.108.0 la
  passano ancora alle loro foto senza esposizione.

## 1.108.0 — Manda a Medis: vetri, esposizioni e nesting al progetto pellicole

- Nuova voce in Impostazioni, «Collegamento con Medis»: si incollano l'indirizzo e la chiave
  che Medis genera in «Pellicole solari» → «Collegamento con l'app Sopralluoghi». Restano solo
  su questo dispositivo: non vanno nei backup su file né su Supabase.
- Ogni sezione ha la sua **esposizione** (Nord, Sud-Ovest… o orizzontale per i lucernari), e
  una foto che guarda da un'altra parte la può cambiare dalle sue note.
- Con il collegamento, nel sopralluogo compare **«Manda a Medis»**: manda le misure REALI dei
  vetri (le forme chiuse quotate, senza abbondanze: servono a verificare il vetro), con sezione
  ed esposizione, il punto dalle foto e il nesting del piano di taglio più recente (larghezza
  della bobina, metri lineari consumati, resa, pezzi che non stanno nella bobina). Medis crea il
  progetto al primo invio e lo aggiorna ai successivi, senza toccare le scelte fatte là.

## 1.107.0 — Foto della porta nel rilievo, in un foglio A4

- Il rilievo di una porta nuova comincia dalle foto: porta chiusa dal lato
  esterno, porta chiusa dal lato interno, lo stipite fotografato da sotto il
  traverso (per vederne il profilo) e fino a 4 dettagli a scelta (cerniere,
  maniglia, serratura, spioncino…). Ogni foto si può rifare o togliere; si
  può anche saltare tutto.
- Al «Salva porta» le foto si impaginano in un A4 verticale in 4 quarti, che
  diventa una foto del progetto («Porta A · foto del rilievo»). Dal pulsante
  «Foto» del rilievo si riaprono e si cambiano anche dopo.
- Nei PDF la foto del rilievo c'è una volta sola: nel riepilogo sta fra le
  foto del progetto; nelle istruzioni di montaggio dello stesso documento
  compare solo se nel riepilogo è stata esclusa. Le istruzioni fatte da sole
  (pulsante «Istruzioni PDF» del rilievo) la hanno in fondo.

## 1.106.5 — Gesti sui disegni anche nella scheda Anta e nell'editor

- La sezione della maestà (scheda Maestà) resta neutra: toccare un pezzo
  non lo seleziona più, quindi la pellicola non si ispessisce. Si toccano
  solo sormonti ed ESTERNO/INTERNO.
- Nella scheda Anta, toccando la battuta sul disegno del bordo si inverte
  chi sta sopra, come nella sezione del battente.
- Gli stessi gesti valgono anche nella sezione della modifica avanzata.

## 1.106.4 — Niente sormonto dove stipite e coprifilo sono un pezzo unico

- Se la striscia dello stipite fra coprifilo e guarnizione è stretta (sotto
  i 30 mm) diventa un pezzo unico col coprifilo: lì non c'è sormonto. Prima
  la pressione lunga lo «spostava» lo stesso e cambiava le misure, senza
  poterlo poi invertire; ora in quel punto spostamento e inversione non
  valgono e le misure restano quelle del pezzo unico.

## 1.106.3 — Sezione della maestà a due colori

- Con esterno e interno di colori diversi, nella sezione della maestà (nel
  riepilogo, nell'editor e nelle istruzioni) la pellicola del lato esterno è
  verde e quella del lato interno arancio, divise dove cambia il colore.

## 1.106.2 — Anta: si tocca la battuta per scegliere chi sta sopra

- Nel riepilogo la «Sezione del battente» è lo stesso disegno delle
  istruzioni (sopra e lati), con il foglio esterno verde e quello interno
  arancio. Toccando la battuta, dove i due fogli si sovrappongono, si
  inverte chi sta sopra: cambiano il disegno, l'ordine di posa e le
  istruzioni PDF.

## 1.106.1 — Riepilogo senza pulsanti: tutto sul disegno

- Tolti il pulsante «Inverti interno ed esterno» e la scheda «Sormonti».
- Sul disegno della sezione della maestà: tocco su ESTERNO o INTERNO per
  scambiare i lati, tocco su un sormonto per invertire chi sta sopra,
  pressione lunga su un sormonto per spostarlo sull'altra faccia.
- Il bordo dell'anta (quale foglio sta sopra) resta nella guida.

## 1.106.0 — Interno ed esterno invertibili, sormonti spostabili

- Nel riepilogo della porta «Inverti interno ed esterno»: per le porte
  montate al contrario (camere che aprono verso la camera) si sceglie quale
  lato chiamare esterno. Cambiano disegni, nomi dei pezzi, sigle (E/I),
  istruzioni e i pezzi salvati nel progetto; misure e montaggio no.
- Nella scheda «Sormonti» ogni sormonto fra stipite, coprifilo e imbotte ha
  «Sposta il sormonto sull'altra faccia»: invece del lembo dello stipite sul
  coprifilo, il coprifilo si allunga sullo stipite (e viceversa per
  riportarlo). Cambiano le misure dei due pezzi, il disegno e le istruzioni;
  si combina con l'inversione di chi sta sopra. Non vale sui coprifili
  raggiati e smussati, che seguono le regole del profilo.
- Ogni sormonto dice di quale pezzo è il lembo e su quale faccia sta.

## 1.105.0 — Sormonti invertibili dal riepilogo

- Nel riepilogo della porta c'è la scheda «Sormonti»: per ogni sormonto
  dice chi sta sopra e chi sotto. Toccandolo (o toccando la linguetta grigia
  nella sezione della maestà) si inverte. Cambiano il disegno, l'ordine di
  posa e le istruzioni; le misure dei pezzi no. Di base i sormonti restano
  quelli che crea la guida.
- Vale per i sormonti fra coprifilo, stipite e imbotte, per quello sulla
  battuta con esterno e interno di colori diversi e per il bordo dell'anta
  (con il disegno a due colori per vedere quale foglio sta sopra).
- Esterno e interno di colori diversi: corretti i testi e i disegni. L'anta
  chiude dal lato esterno: il foglio esterno sale dal fondo sulla battuta,
  quello interno gira sullo spigolo e scende sotto. Le misure dei pezzi
  erano già giuste.
- Nei dettagli dei sormonti «Lato esterno» e «Lato interno» al posto di
  sinistra e destra, che con il disegno specchiato non tornavano.

## 1.104.1 — «Tutto uguale» sotto, al centro

- Nel passo «Colori» della guida la scelta predefinita, «Tutto uguale», sta
  sotto al centro, come le altre scelte a tre; le anteprime hanno il fondo
  chiaro anche sulla scheda scelta.

## 1.104.0 — Esterno e interno: il cambio colore come in cantiere

- Senza guarnizione sulla battuta il colore cambia sulla battuta, che prende
  il colore esterno: lo stipite interno si posa per primo e sale sotto su
  tutta la battuta, il pezzo esterno gira sullo spigolo e lo sormonta. Prima
  i due pezzi si fermavano nell'angolo senza sormonto.
- Con la guarnizione il colore cambia sulla guarnizione, come prima.
- Con l'anta che batte sul coprifilo tutto lo stipite è del colore interno e
  va sotto, il coprifilo esterno lo sormonta. Senza battuta il colore cambia
  sulla guarnizione dello stipite, se c'è.
- L'ordine di posa e le istruzioni lo dicono pezzo per pezzo.

## 1.103.0 — I colori si dichiarano nella guida, i materiali nel piano di taglio

- Nella guida del rilievo il passo «Colori» ha tre scelte: tutto uguale,
  anta diversa (maestà di un colore, anta di un altro), esterno e interno.
  La guida prepara solo tagli e istruzioni, senza materiali.
- Nel piano di taglio, sezione Porte, ogni porta mostra i suoi posti
  secondo la guida: un materiale per tutta la porta, maestà e anta, oppure
  maestà e anta per lato esterno e interno. Lì si assegnano i materiali.
- Nell'elenco porte sulle foto resta solo il materiale di tutta la porta.
- Il foglio sopra sul bordo dell'anta resta nella guida, subito dopo
  «Colori», quando esterno e interno sono diversi.

## 1.102.0 — Piano delle bobine per materiale

- Porte a strisce: le bobine si fanno materiale per materiale. Nel piano
  delle bobine, se le porte usano più materiali (anche per i colori
  diversi), in cima compare «Materiale»: ogni materiale ha la sua distinta,
  i suoi parametri e le sue scorte.
- Nel piano di taglio, nel PDF del taglio e nel PDF del sopralluogo c'è un
  piano delle bobine per materiale; nella distinta della porta il rotolo è
  quello del materiale del pezzo.
- Prima tutte le porte a strisce finivano nelle stesse bobine, anche se di
  materiali diversi.

## 1.101.0 — Porte con colori diversi

- Nell'elenco delle porte, sotto il materiale, «Colori diversi»: un
  materiale per la maestà e uno per l'anta.
- Nella guida del rilievo, dopo le facce dell'anta, «Colori dei due lati».
  Con «Colori diversi» la pellicola dello stipite si divide nell'angolo
  interno della battuta, coperto dall'anta chiusa, e ogni pezzo sta tutto su
  un lato. Nell'app i posti diventano quattro: maestà e anta, esterno e
  interno.
- Sul bordo dell'anta si sceglie quale foglio sta sopra (esterno o
  interno): è il colore che si vede sul bordo. Le misure non cambiano.
- Porte in kit: ogni pezzo va nell'essenza del suo materiale. Nel PDF la
  distinta della porta scrive il materiale sotto il pezzo.
- Le porte a strisce mettono ancora tutti i pezzi nello stesso piano delle
  bobine: la divisione per materiale arriva con la prossima versione.

## 1.100.3 — Bordo inferiore dell'anta con una sola faccia rivestita

- Se rivesti una sola faccia dell'anta, la domanda sul bordo verso il
  pavimento non parla più di sormonto: il foglio può fermarsi «A filo porta»,
  arrivare a «Metà spessore» o coprire lo «Spessore completo». La metà
  spessore prima non era disponibile con una faccia sola; ora allunga il
  pezzo di metà spessore e il disegno della sezione la mostra.

## 1.100.2 — Lunghezze di montanti e traverso con le giunzioni di testa

- Coprifili arrotondati: con i montanti passanti il traverso si taglia fra i
  montanti e con il traverso passante i montanti si fermano sotto il traverso,
  anche sui raccordi (prima il raccordo esterno allungava il pezzo che si
  ferma, fino a oltre 12 cm).
- Disegno «Maestà vista di fronte»: le quote sono le lunghezze del traverso e
  del montante secondo la giunzione (es. 824 / 2182 con i montanti passanti,
  964 / 2112 con il traverso passante), non più l'ingombro totale.

## 1.100.1 — Il centro delle due ante lo decide il bordo

- Tolta la domanda «Al centro: come si chiudono le ante?» e le misure della
  battuta centrale: le decide già il bordo dell'anta. Battentata o a due
  scalini → a battuta, con lo stesso scalino; squadrata o arrotondata →
  accostate. La domanda sulla guarnizione al centro resta solo a battuta.

## 1.100.0 — Porte a due ante: le ante chiudono fra loro

- Con due ante la guida chiede le cose **una volta sola** e valgono per le due
  ante; resta separata solo la larghezza di ogni anta.
- Nuova domanda **«Al centro: come si chiudono le ante?»**: *a battuta* (l'anta
  attiva, quella con la maniglia, sormonta la semifissa) o *accostate*. A
  battuta si misurano sormonto e profondità dello scalino.
- **«C'è la guarnizione al centro?»**: sulla battuta della semifissa.
- Disegno dall'alto del centro della porta, con anta attiva e semifissa.
- Pellicola delle facce più larga del sormonto quando l'anta ha il bordo diritto
  e la battuta centrale (riveste lo scalino del bordo centrale).
## 1.99.3 — Lo zero nel preset si scrive

- **Margine, lama, sormonto e misure del supporto accettano lo zero.** Il
  campo mostrava il numero salvato, e lo zero diventava un campo vuoto: si
  batteva «0», il campo si svuotava, e ricompariva il suggerimento grigio —
  «10» sul margine — che sembrava un valore vero. Per lo stesso motivo non si
  poteva scrivere «0,5». Adesso il campo tiene quello che si scrive, e lo
  zero resta zero. I suggerimenti di margine e sormonto dicono «0», che è
  quanto vale un campo lasciato vuoto.

## 1.99.2 — In Impostazioni il numero di versione

- **Impostazioni → «Versione dell'app» dice il numero**, oltre alla data di
  build: «Versione 1.99.2 · Build …». La data diceva quando, non quale: per
  sapere se sul telefono era già arrivata una correzione bisognava fare il
  conto a mente. Adesso il numero si confronta con quello di queste note.

## 1.99.1 — Di chi è la divisione in teli, detto in chiaro

- **In «Modifica», sotto la pannellizzazione, una riga dice cosa sta
  succedendo ai teli**: «Divisione del preset del Coverstyle: teli
  orizzontali, fascia 150 cm», oppure «Entra in un telo solo: non serve
  dividerla», oppure «I teli si fanno appena ci sono le misure». Prima una
  forma che non si divideva non diceva perché.

- **Una divisione fatta a mano — o fatta prima della 1.99 — si riporta al
  preset con un tocco**: «Rifalla col preset». Le forme divise prima che i
  teli si facessero da soli contano come fatte a mano, e senza questo tasto
  restavano ferme per sempre.

## 1.99.0 — I teli del preset si fanno da soli

- **Appena una forma ha le misure, si divide in teli da sola**, come dice il
  preset del suo materiale: fascia della bobina meno i margini, sormonto,
  verso del lembo, teli verticali od orizzontali. Prima il preset dei teli
  valeva solo aprendo «Dividi in teli» forma per forma, o con «applica a
  tutto»: una porta da 110 × 220 in coverstyle a teli orizzontali su bobina
  da 1520 restava intera finché non la si apriva.

- **La divisione segue la forma**: si rifà quando cambiano le misure, le
  abbondanze o il materiale. Una forma che entra in un telo solo non si
  divide — la stessa porta in solare, a teli verticali, sta in un telo da
  150 cm e resta intera; tornando al coverstyle si ridivide.

- **Una divisione decisa a mano resta tua.** Confermata (o tolta)
  nell'ambiente dei teli, nessun preset la tocca più; lo stesso per le
  divisioni fatte prima di questa versione. «Salva e applica a tutto» la
  riporta al preset.

## 1.98.2 — Scrivendo la misura, le abbondanze del preset restavano a metà strada

- **Il preset «lato per lato» si perdeva appena si scriveva una misura.**
  Le sue abbondanze — sinistra, destra, sopra, sotto — si scrivono ai capi
  delle quote di base e altezza, e la forma nasceva con quelle giuste. Ma il
  pannello che si apre toccando una quota (per scriverci «110») si costruiva
  senza le abbondanze che la quota aveva già: i campi «sinistra» e «destra»
  comparivano vuoti, e «Salva quota» le cancellava. Con «uguale attorno» non
  succedeva, perché quel numero sta sulla forma e non sulle quote. Adesso il
  pannello le mostra e le tiene; con loro anche lo spostamento del numero
  lungo la linea, che si perdeva allo stesso modo.

- **In «Modifica» si vedono le abbondanze sulle quote**: sotto il campo
  dell'abbondanza perimetrale (che col preset lato per lato resta vuoto) una
  riga dice «Sulle quote: b +3 / +3 · h +0 / +10 cm».

## 1.98.1 — Il materiale anche in «Modifica»

- **Nel pannello «Modifica» di una forma c'è il materiale**, subito sopra
  l'abbondanza che il suo preset decide. Prima il materiale si cambiava solo
  dalla barra sopra la foto, che col pannello aperto sparisce: chi apriva la
  forma per guardarne l'abbondanza non vedeva di che materiale fosse, né
  poteva cambiarlo lì. Adesso cambiandolo l'abbondanza si aggiorna sotto gli
  occhi — se non era stata scritta a mano: quella resta.

## 1.98.0 — Nel progetto complesso, un preset per ogni materiale

- **La creazione di un progetto complesso chiede un preset per ogni
  materiale.** Dopo i dati del progetto si scelgono i materiali; poi, uno per
  uno, la guida apre il preset di ciascuno — «Passo 4 di 5 · materiale 1 di
  2» — con abbondanza, supporto e teli. Ognuno parte dai valori di default;
  dal secondo in poi c'è «Uguale al Solare» per partire da quello prima e
  cambiare solo quello che cambia. Il progetto nasce all'ultimo passo.

- **«Indietro» non perde niente**: si torna di materiale in materiale fino ai
  dati del progetto, e andando di nuovo avanti si ritrova tutto com'era.

- **Nel preset di un progetto complesso ci sono solo i materiali**: una
  scheda per ciascuno, senza «predefinito» da cui dipendere. Un materiale
  aggiunto dopo parte dai valori di default e ha il suo preset come gli
  altri. Nei progetti veloci resta com'era: predefinito, e un preset suo per
  il materiale che lo vuole.

- La riga del preset nella scheda del progetto lo dice: «2 materiali, ognuno
  col suo preset: Solare, Coverstyle».

## 1.97.0 — Ogni materiale col suo preset

- **Il preset non è più uno solo.** Quello del lavoro diventa il
  **predefinito**, e ogni materiale può averne **uno suo**: abbondanza,
  supporto (bobina o lastre, lama, margine, venatura) e teli. Il solare con
  due centimetri attorno su bobina da 1520, il coverstyle con cinque e i teli
  orizzontali su bobina da 1600: ognuno come si lavora davvero.

- **Nel preset ci sono le schede**: «Predefinito» e una per materiale. Un
  materiale nasce «come il predefinito»; toccando «Preset suo» lo copia così
  com'è e da lì lo si cambia. Le schede col preset proprio hanno un pallino, e
  nella scheda del progetto il materiale è segnato «(preset suo)».

- **Tutto segue il preset del materiale**: l'abbondanza di una forma che
  nasce, la divisione in teli (fascia, sormonto, verso), il supporto della sua
  essenza nel piano di taglio e dei kit delle porte, e «Salva e applica a
  tutto», che ora rifà ogni forma col preset del suo materiale.

- **Cambiando materiale a una forma l'abbondanza cambia con lui**, se era
  ancora quella del preset di prima. Un'abbondanza scritta a mano resta
  quella, e la divisione in teli non si tocca.

- Un materiale salvato con la 1.96.0 con la sola bobina sua si apre come
  preset suo: il predefinito con quella bobina.

## 1.96.0 — Progetto veloce o complesso, e i materiali del lavoro

- **Il nuovo progetto si crea a passi.** Prima la scelta: **progetto
  veloce** — nome, cliente, luogo, e si comincia, come prima — oppure
  **progetto complesso**, che nasce solo dopo aver detto il **preset**. Su un
  lavoro grande è lì che si risparmia: dirlo dopo vorrebbe dire ripassare
  ogni forma già disegnata.

- **Nel preset ci sono i materiali del lavoro.** Si sceglie fra quelli di
  partenza — **Solare, Acidato, Sicurezza, Murales, Coverstyle** — e se ne
  aggiungono altri col loro nome. Ogni materiale può avere **la sua bobina o
  le sue lastre**; se no usa il supporto del lavoro. In un progetto complesso
  almeno un materiale è obbligatorio.

- **Una forma nasce col suo materiale.** Appena disegnata è selezionata, e
  sopra i comandi compare la fila dei materiali: quello acceso è il
  materiale preso, un tocco lo cambia. Si riparte sempre dall'ultimo scelto —
  le finestre di una stanza sono quasi sempre della stessa pellicola. Una
  copia richiamata tiene il materiale dell'originale, e cambiandolo sulla
  forma cambia a tutta la famiglia sulla foto.

- **Anche la porta.** Nel menu «Rilievo porta» si sceglie il materiale prima
  di rilevarne una nuova; una porta «Simile» tiene quello della porta da cui
  parte, e quelle già rilevate si cambiano dallo stesso elenco.

- **Il piano di taglio esce diviso per materiale.** Un'essenza per
  materiale, col nome del materiale e il suo supporto: un pezzo di acidato
  non si taglia dalla bobina del solare. Le forme rimaste senza materiale
  vanno in «Senza materiale», invece di finire a caso in una delle altre. Le
  porte in kit fanno lo stesso: «Porte (kit) · Solare», «Porte (kit) ·
  Acidato».

- **I teli seguono la bobina del materiale.** Dividendo in teli dalla foto,
  la fascia è quella della bobina del materiale della forma, non più quella
  generica del lavoro.

## 1.95.1 — Guarnizioni fra le scelte, angoli con la maestà

- «C'è la guarnizione sullo stipite?» e «C'è una guarnizione sull'anta?» sono
  fra le scelte dell'anta, come Sì/No. Dove va la guarnizione dello stipite lo
  decide la geometria misurata: dopo le misure si chiede solo quanto copre (e
  su quale battuta, se lo stipite ne ha due). Con il No non si chiede altro.
- «Angoli» (montanti passanti, traverso passante, 45°) torna fra le scelte
  della maestà, dopo il traverso.

## 1.95.0 — Pellicola tutta insieme, figure più grandi

- Le domande sulla pellicola sono in un blocco solo, **Pellicola**, alla fine
  della guida: angoli della maestà, facce dell'anta, sormonto sul bordo, bordo
  verso il pavimento, sormonti e abbondanze di maestà e anta. Prima erano
  sparse fra le scelte della maestà, quelle dell'anta e la finitura.
- Nelle misure la figura prende tutto lo spazio libero sopra il tastierino e la
  lente col dettaglio da misurare è circa il doppio di prima; la sezione intera
  accanto è più piccola, serve solo a dire dove. Il tastierino resta sempre
  intero, anche sui telefoni piccoli.

## 1.94.0 — Guida in ordine: prima le domande, poi le misure

- La creazione guidata va in sei blocchi, sempre nello stesso ordine:
  **Maestà · scelte**, **Anta · scelte**, **Maestà · misure**, **Anta · misure**,
  **Guarnizioni**, **Finitura**. In alto si legge il blocco e il passo
  («Anta · misure · 3 di 8»), e i puntini hanno uno stacco fra un blocco e
  l'altro.
- Prima si risponde a tutto quello che decide la porta (anche come chiude
  l'anta e rispetto a quale piano), poi si prendono le misure, prima tutta la
  maestà e poi tutta l'anta. Le guarnizioni vengono dopo le misure perché
  dipendono da dove l'anta tocca davvero.
- Una risposta che fa comparire nuovi passi non fa più saltare la guida: resta
  sul passo in cui eri.

## 1.93.3 — Guarnizione dello stipite con l'anta appoggiata sul coprifilo

- Rifacendo la guida da una porta duplicata e scegliendo «Sul coprifilo» per
  un'anta a due scalini, la battuta dello stipite restava alla misura di
  prima, lontana dal secondo scalino: niente contatto, niente domanda sulla
  guarnizione dello stipite. Adesso cambiare dove appoggia l'anta rimette la
  battuta sotto lo scalino (la misura seguente la conferma o la corregge).
- Una battuta dello stipite che sta di fronte a uno scalino dell'anta, entro
  10 mm, conta come appoggio per la guarnizione: è lo spazio che la guarnizione
  chiude. Con l'anta sul coprifilo conta anche la testa dello stipite rimasta
  scoperta sotto il coprifilo.
- Corretto un errore che bloccava la distinta con coprifili raggiati arretrati
  e stipite a doppia battuta.

## 1.93.2 — Il piano di riferimento sposta davvero l'anta

- Scegliendo nella guida come chiude l'anta e rispetto a quale piano, la
  posizione della battuta si ricalcola da quelle scelte, anche quando era già
  misurata (porta duplicata, «Rifai la guida»). Prima, in una copia, l'anta
  restava dov'era e il disegno non cambiava. Il passo successivo «Posizione
  della battuta» mostra il valore nuovo e si può ancora correggere.

## 1.93.1 — Guarnizione dello stipite sempre sceglibile

- Nella guida, con la guarnizione già messa sull'anta sullo stesso appoggio,
  il «Sì» della domanda «C'è la guarnizione sullo stipite?» era grigio e non
  si poteva scegliere. Adesso si tocca: la guarnizione passa dall'anta allo
  stipite (su un appoggio ce n'è una sola). E viceversa, come prima.

## 1.93.0 — Piano di riferimento e sormonto senza guarnizione

- **Torna la domanda «Rispetto a quale piano?»** dopo «Come chiude l'anta?»:
  con l'anta in battuta sullo stipite si sceglie l'estremità dello stipite o il
  coprifilo (senza coprifili: stipite o parete). Con la battuta sul coprifilo il
  piano resta il coprifilo.
- **Coprifili raggiati e smussati a filo, senza guarnizione sullo stipite e con
  lo spazio della battuta stretto** (sotto 30 mm): prima tutto il telaio usciva
  in un pezzo unico. Adesso il coprifilo copre la sua testa e lo spazio della
  battuta fino allo spigolo dello scalino; lo stipite parte dallo scalino e
  passa sotto quello spazio fino alla base del coprifilo, che è il sormonto
  (grigio nel disegno); l'altro coprifilo si ferma al suo spigolo.

## 1.92.0 — Sigle corte sui pezzi delle porte

- Ogni pezzo della porta ha una **sigla da scrivere sul pezzo tagliato**:
  porta, lato, posizione e tipo. Esempio **PA-E-MDX-CF** = porta A, lato
  esterno, montante destro, coprifilo. E/I lato esterno/interno; T traverso,
  MDX/MSX montante destro/sinistro, A anta (ASX/ADX con due ante); CF
  coprifilo, S stipite (S1, S2 se più strisce sullo stesso lato), IM imbotte.
- Nei **kit** i pezzi si chiamano con la sigla (prima «Porta A · Montanti ·
  Coprifilo esterno»); i due montanti restano pezzi separati, MDX e MSX.
- **Elenco pezzi di ogni porta** con la colonna Sigla accanto al numero dei
  disegni; **legenda delle sigle** prima degli elenchi di ogni gruppo di
  istruzioni, nel PDF del piano di taglio sotto l'essenza dei kit e nel PDF di
  montaggio della singola porta. Nei pezzi previsti per rotolo c'è la sigla.
- Le porte salvate prima ricavano la sigla dal nome dei pezzi; risalvandole
  (Aggiorna) prendono quella esatta del rilievo porta.

## 1.91.0 — Scritte leggibili nella guida, anche sul telefono

- Nelle figure piccole della guida una scritta (PARETE, una quota) poteva
  finire sotto un pezzo, la lente o la sua linea. Adesso, a ogni passo, le
  scritte coperte si ridisegnano sopra la grafica nello stesso punto, con un
  bordino chiaro.
- Nella scheda del sormonto sul bordo dell'anta a due scalini le quote dei due
  scalini erano una sopra l'altra: righe delle quote distanziate.
- Controllo automatico su tutta la guida (iPhone 13 e iPhone SE, più
  configurazioni): nessuna scritta tagliata, coperta o sovrapposta.

## 1.90.0 — Coprifili raggiati a filo con la battuta stretta

- Con coprifili **raggiati o smussati a filo**, quando lo spazio della battuta
  davanti all'anta (fra coprifilo e guarnizione) è sotto i 30 mm: il coprifilo
  di quel lato copre la sua testa e lo spazio fino alla guarnizione, lo
  **stipite è un pezzo a sé** dalla guarnizione all'altro coprifilo e l'altro
  coprifilo si ferma al suo spigolo. Prima stipite e coprifilo dell'altro lato
  uscivano in un pezzo unico. Con lo spazio più largo non cambia niente.
- Nel disegno della sezione il giunto fra i due pezzi si vede, e la
  guarnizione dello stipite non è più coperta dal pallino dell'appoggio.

## 1.89.0 — Il PDF delle porte, da consegnare a chi taglia e monta

- **Niente sezioni vuote.** Un'essenza senza pezzi (il «Materiale 1» di un
  cantiere di sole porte) non compare più nei PDF: niente intestazioni né
  tabelle vuote; se non c'è niente da impaginare manca anche il titolo.
- **Istruzioni di montaggio per famiglia costruttiva.** Ogni porta ricorda da
  quale porta creata da zero discende (le copie fatte con «Simile» restano in
  famiglia) e una firma della sua costruzione. Stessa famiglia e stessa firma
  = un solo gruppo di istruzioni («GRUPPO 1 – ISTRUZIONI DI MONTAGGIO – PORTE
  A, B, C»). Una porta rifatta da zero è un modello nuovo; una copia cambiata
  nella costruzione con la modifica avanzata va in un gruppo suo.
- **Elenco pezzi di ogni porta**, dopo le istruzioni del suo gruppo: maestà e
  anta separate, numeri dei disegni (i due montanti uguali insieme, «3 · 5»),
  larghezza e lunghezza in evidenza, pezzi per porta, totale e rotolo (o kit).
- **Elenco delle porte** senza la descrizione: porta, quantità, tipo di
  taglio e gruppo di istruzioni.
- **Bobine disegnate come nell'app**: ogni bobina con le strisce in
  proporzione e la loro misura, scorte in giallo, avanzo in grigio. Sopra, in
  grande, bobine da tagliare, larghezza della bobina e lunghezza del rotolo.
  Poi i rotoli risultanti (quanti, larghezza e lunghezza in evidenza, senza
  le misure tra parentesi) e, per ogni rotolo, la tabella dei «Pezzi previsti»
  con pezzo, porta, quantità e dimensioni di taglio.
- **Via le sigle dai disegni**: nelle sezioni del PDF non ci sono più «D 120»,
  «b 12», «s 22»; dove una quota serve resta solo il numero («40»).

## 1.88.0 — Le porte nel PDF del sopralluogo

- **Capitolo Porte in fondo al PDF del sopralluogo** (interruttore «Porte:
  bobine e montaggio» nelle opzioni, acceso): l'elenco dei tipi di porta con
  quante sono e se vanno in kit o a strisce, il **piano delle bobine** delle
  porte a strisce (come tagliare ogni bobina, scorte, avanzi, rotoli che
  escono e i pezzi che ci vanno) e le **istruzioni di montaggio** di ogni
  porta, pagina per pagina. Tutto nell'indice.
- Il piano delle bobine si rifà al momento del PDF con le scelte salvate nel
  piano di taglio, quindi è sempre aggiornato alle etichette sulle foto.
- Il PDF del **piano di taglio** riporta anche le bobine delle porte a
  strisce; i kit ci sono già, come essenza «Porte (kit)».
- Il PDF di montaggio aperto dall'etichetta della porta usa gli stessi rotoli
  del piano di taglio; per le porte in kit la colonna del rotolo dice «kit».

## 1.87.0 — Le porte nel piano di taglio

- **Sezione Porte nel piano di taglio.** Il piano di un sopralluogo con porte
  rilevate mostra ogni tipo di porta col numero che danno le etichette sulle
  foto (×N compreso), e per ognuno la scelta **Kit** o **Strisce**.
- **Kit**: i pezzi della porta alla misura esatta, moltiplicati per il numero
  di porte (i due montanti uguali in una riga sola), vanno in un'essenza tutta
  loro, «Porte (kit)», su bobina: si impaginano fra loro, mai con le forme
  delle pareti. L'essenza si aggiorna da sola quando cambiano porte o
  etichette, e sparisce se nessuna porta è più in kit.
- **Strisce**: «Bobine delle porte a strisce» apre il piano delle bobine del
  rilievo porta (larghezza della bobina, rotoli, scorte coi rotolini, avanzi).
  Le scelte restano nel piano di taglio; sotto il pulsante c'è il riepilogo
  (bobine, rotoli per larghezza, scorte da decidere) e l'avviso «Da fare»
  quando porte o quantità sono cambiate dopo l'ultimo piano.
- **Kit e venatura**: in ogni pezzo della porta la fibra segue il lato lungo
  (montante dal basso verso l'alto, traverso da destra a sinistra, faccia
  dell'anta per l'altezza). Se l'essenza dei kit ha una venatura, i pezzi si
  mettono con la lunghezza nel verso della fibra e non si girano; senza
  venatura il motore li gira come conviene.
- Un piano di taglio nuovo, fatto da un sopralluogo con porte, le porta già
  dentro (a strisce). Su un piano esistente basta «Porta le porte nel piano di
  taglio». Etichetta porta: un secondo tocco sull'etichetta selezionata apre
  la scheda.

## 1.86.0 — Il rilievo porta entra nelle foto

- **La porta si rileva sulla sua foto.** Nel menu Misure → Pezzi c'è
  «Rilievo porta»: si apre a tutto schermo il rilievo porta (la guida, le
  quattro viste, modifica veloce e avanzata, istruzioni di montaggio in PDF).
  «Salva porta» la tiene nel progetto come **Porta A**, **Porta B**… e sulla
  foto resta un'etichetta-nota a pillola: «Porta A · rilievo».
- **Le porte già rilevate si richiamano.** Dallo stesso comando, o da «Ripeti
  una misura»: **Uguale** mette solo l'etichetta («Porta A»); **Simile** la
  duplica e la apre in modifica veloce, e salvandola diventa una porta nuova
  con la sua etichetta di rilievo; **Scheda** la apre per consultarla.
- **Quante porte.** Ogni etichetta vale una porta; sull'etichetta si scrive
  ×N quando una foto rappresenta più porte uguali (un piano tipo). Il conteggio
  serve al piano di taglio (prossima tappa) e al PDF di montaggio.
- **Toccando l'etichetta** si seleziona: «Apri Porta A» apre la scheda con
  tutte le misure e le istruzioni PDF. Togliendo l'ultima etichetta di una
  porta l'app chiede se eliminare anche il rilievo.
- Le porte sono nel backup, nella sincronizzazione e nella copia del progetto
  (la copia ha porte sue). Il rilievo porta e il generatore di PDF sono nella
  cache: funzionano anche senza rete.

## 1.73.0 — La polilinea arriva al taglio con la sua forma vera

- **Una parete sotto falda non è sempre un quadrilatero.** Quella della camera
  307 ha cinque lati — montante 345, un pezzo di soffitto piano 70, la falda,
  montante corto 224, pavimento 400 — disegnata con la polilinea e quotata
  dove si poteva misurare. Nel piano di taglio ne arrivava il **rettangolo
  d'ingombro**: il triangolo sotto la falda veniva tagliato e buttato, e i teli
  uscivano squadrati dove vanno in diagonale.

  Adesso la sagoma arriva intera, a qualunque numero di lati. La regola è
  quella che l'app usava già per il quadrilatero, generalizzata: **le misure
  scritte comandano, il disegno dà la pendenza.** Un poligono di n lati è
  determinato da 2n−3 numeri — n lati e n−3 diagonali — e quelli che mancano
  si prendono dal disegno, dal **piano di riferimento** se c'è (che toglie la
  prospettiva) e se no dai pixel, riportati in scala sulle misure vere. Così
  il pezzo tagliato ha i lati che sono stati presi sul posto, e a essere
  dedotta è solo l'inclinazione della falda.

- **E si divide in teli seguendo la falda.** Sulla parete della camera: tre
  teli da 1350, 1350 e 1320, dove il primo porta l'angolo in alto e gli altri
  due sono trapezi con le loro due altezze. **8,91 m di bobina invece di
  10,35**: un metro e mezzo di pellicola in meno su una parete sola, e nessun
  telo che manca dove il tetto scende.

- Se le misure non chiudono una figura convessa non si inventa niente: si
  ripiega sull'ingombro come prima.

- L'ambiente di pannellizzazione **disegnava il vuoto** su una sagoma di
  cinque lati: la trasformazione prospettica si calcola su quattro
  corrispondenze, e senza foto sotto non serve affatto. Adesso senza foto si
  disegna la sagoma com'è.

- Nel piano di taglio la forma «Quadrilatero (dal rilievo)» si chiama
  **«Sagoma (dal rilievo)»**: di lati ne può avere anche cinque.

## 1.72.0 — La lama a zero spegneva i controlli

Dal piano di taglio «Camere hotel Europa», 201 pezzi su bobina da 1370 con
**lama 0**: nel PDF un trapezio era stampato sopra un rettangolo, stesso
angolo e stesse coordinate. Rifatto qui il lavoro, il piano usciva davvero
così — e nessun controllo se n'era accorto. Due difetti, una causa sola.

- **«Fra questi due passa la lama?» con la lama a zero diventa «la distanza è
  almeno zero?», che è sempre vera**, perché la distanza fra due sagome non è
  mai negativa. Quella domanda regge lo scorrimento dei pezzi: con la lama a
  zero una sagoma poteva scivolare DENTRO un'altra e fermarsi lì. Succedeva
  solo alle sagome — fra rettangoli il conto è sugli ingombri e non degenera —
  ed è così che il trapezio è finito addosso al rettangolo. Adesso si pretende
  comunque un centesimo di millimetro, che su un taglio non si vede e rimette
  la domanda in piedi.

- **Il controllo del piano si spegneva alla prima riga** (`lama > 0`), cioè
  proprio sui lavori senza lama. Adesso non si spegne mai: due pezzi che si
  accavallano sono sbagliati con qualunque lama. Serviva una misura nuova —
  QUANTO due sagome sono una dentro l'altra — perché la distanza, per due
  pezzi che si sfiorano e per due pezzi uno dentro l'altro, vale zero in tutti
  e due i casi. Si calcola col teorema degli assi separanti, esatto sui
  convessi, e dice anche di quanto.

- La rete di sicurezza ha funzionato come doveva: col difetto rimesso, il
  motore si accorge del piano rotto e ripiega sui rettangoli d'ingombro invece
  di consegnare un piano non tagliabile.

- **Le etichette girate uscivano dal loro pezzo.** Il nome scritto per lungo
  si disegna in SVG, e in SVG il testo si posa sulla LINEA DI BASE, non sul
  bordo alto della riga: calcolarla come se fosse il bordo alto alzava la
  scritta di quasi un corpo, e su un testo girato quell'errore non è in alto,
  è **di fianco**. Su un pezzo largo non si vedeva; su una striscia da 240 mm
  la scritta finiva sul pezzo accanto. Nel PDF del cantiere erano **26
  etichette su 143**, e sembravano pezzi sovrapposti.

## 1.71.0 — Si dividono in teli anche i trapezi

- **«Dividi in teli» non è più solo per i rettangoli.** Una finestra sotto
  falda — «C1 Trapezio 3180 × 1690 | 2640» — in bobina non entra in nessun
  modo, e l'unica porta per spezzarla era riservata ai rettangoli: restava
  lì, segnata in rosso, e bisognava rifare il conto a mano. Adesso si divide
  tutto quello che ha una sagoma a lati dritti: trapezi, triangoli,
  quadrilateri fuori squadra. Il cerchio no — una sua fascia avrebbe i lati
  curvi, che il piano di taglio non sa descrivere.

- **IL TELO DI UN TRAPEZIO È UN TRAPEZIO.** Tagliarlo squadrato vorrebbe dire
  buttare il triangolo che avanza e, soprattutto, scoprire in posa che il
  telo non copre dove la falda scende. Si ritaglia la sagoma vera, fascia per
  fascia, e ogni telo si ripresenta con le SUE due altezze, lette sulla falda
  in quel punto: 1370 × 1690 | 2099, poi 1370 × 2096 | 2506, poi 460 × 2503 |
  2640. Dove due teli si toccano l'altezza combacia, e la somma dei teli rifà
  esattamente il pezzo di partenza (più il sormonto, che è materiale in più e
  non in meno).

- **L'ambiente di pannellizzazione mostra la sagoma vera**, non più il suo
  riquadro: le giunzioni si vedono arrivare fin sotto l'obliquo e si
  spostano col dito dove si vogliono. Quando la fetta esce rettangolare si
  chiama rettangolo, quando esce storta viaggia coi suoi vertici.

- Il riconoscimento della forma di una fetta è ora **lo stesso** per il
  sopralluogo e per il piano di taglio: lo stesso pezzo non può chiamarsi in
  due modi a seconda di dove lo si guarda.

## 1.70.0 — Anche il meno nella calcolatrice

- **Accanto al «+» c'è il «−».** Una misura è spesso un tutto a cui si leva
  qualcosa — «1200−150» — e sul telefono la tastiera numerica il segno meno
  non ce l'ha più di quanto abbia il più. I due tasti stanno attaccati come un
  tastierino solo, che occupa meno di due pulsanti separati e si legge come
  una cosa sola.

- **Toccando un tasto il conto non si chiudeva più da solo.** Il tasto rubava
  il fuoco al campo, e uscire dal campo chiude il conto nel suo totale: dopo
  «337+63» un tocco sul meno lasciava «400» e il pezzo scritto dopo finiva in
  un conto nuovo. Adesso il fuoco resta dov'è: la catena si vede per intero —
  «337+63−15 = 385» — e il cursore è già al posto giusto per il pezzo
  successivo.

- **Le righe strette vanno a capo.** Con due tasti in più, due campi misura
  affiancati — le abbondanze sinistra/destra, la larghezza e l'altezza del
  riquadro di riferimento — lasciavano campi larghi un dito. Adesso, quando
  non ci stanno in riga, scendono una sotto l'altra.

## 1.69.0 — La calcolatrice nel campo della misura, e le foto che cambiano sopralluogo

- **La misura si può FARE, non solo scrivere.** Al banco una misura viene
  quasi sempre a pezzi — 100 di qua, 124 di là, 113 di là ancora — e metterla
  insieme voleva dire uscire dall'app, cercare la calcolatrice e tornare col
  totale. Adesso il conto si scrive nel campo: «100+124+113» vale 337, il
  totale compare in verde di fianco mentre si scrive, e uscendo dal campo
  resta scritto il numero.

  Vale in tutti i campi dove si batte una misura: valore della quota,
  abbondanze, raggio e diametro, ampiezza dell'angolo, calibrazione di scala,
  rettangolo di riferimento, piano prospettico — e anche nei campi numerici
  del piano di taglio e dei preventivi.

  Si accettano + − × ÷ e le parentesi, con la virgola o il punto. La «x» NON
  moltiplica: «120x80», in cantiere, è un rettangolo, non 9600. Un conto a
  metà non vale un numero: mentre si scrive, il campo passa per «100+» e lì
  non salva 100. E non c'è nessuna `eval`: è un parser di quaranta righe, che
  si legge e si prova.

- **IL TASTO «+» di fianco al campo.** Sul telefono il campo misura apre la
  tastiera numerica, che il segno più non ce l'ha: senza quel tasto la
  calcolatrice non si potrebbe nemmeno usare. È anche il modo in cui chi non
  lo sa scopre che c'è.

- **Le foto si spostano da un sopralluogo all'altro.** Capita di scattare una
  serie di foto nel progetto sbagliato e accorgersene dopo; finché non si
  potevano spostare, l'unica strada era rifare il lavoro. Adesso dal menu
  della foto c'è «Sposta in un altro sopralluogo…»: si sceglie il sopralluogo
  e, se ne ha, la sezione dove posarla. La foto si porta dietro tutto —
  annotazioni, misure, piani — e in arrivo si mette in fondo alla fila.

- **E si sposta o si duplica un'intera sezione.** Dal menu della sezione:
  «Sposta in un altro sopralluogo…» porta via la sezione con tutte le sue
  foto (di là si ricrea com'era, o si riusa quella con lo stesso nome se c'è
  già), «Duplica…» ne fa una copia e lascia gli originali al loro posto.
  Le stesse due porte stanno sul gruppo «Senza sezione», che è dove finiscono
  le foto importate di fretta — il caso più comune di sopralluogo sbagliato.

- **Mai un collegamento appeso nel vuoto.** Una foto di dettaglio punta a
  un'altra foto dello stesso sopralluogo, una pianta alla foto da cui è nata,
  un piano prospettico alle forme da cui è stato ricavato. Portandone via una
  sola, l'altro capo resterebbe di là: nello spostamento il legame si scioglie
  — le due foto restano, il collegamento no — e l'app dice quanti ne ha
  sciolti. In una copia, invece, i legami seguono le copie.

- **Corretto un difetto che c'era già nel «duplica progetto»**: le foto
  copiate tenevano i riferimenti vecchi, così la pianta duplicata restava
  attaccata alla foto del progetto di partenza e il piano prospettico copiato
  seguiva le forme dell'originale. Adesso gli id si rifanno tutti e i
  riferimenti si riscrivono.

## 1.68.0 — Si va a capo oltre i cinque metri, e il taglio si vede

- **Sotto i cinque metri il foglio resta intero.** Prima il conto delle
  colonne guardava solo la scala e mandava a capo già dai tre metri e mezzo.
  Adesso c'è una soglia da banco: fino a cinque metri il disegno si guarda
  tutto insieme e non si spezza niente; oltre, si va a capo — due colonne fino
  a una decina di metri, tre oltre, mai più di tre. Un capoverso in meno è un
  pezzo in meno che rischia di essere tagliato in due.

- **Dove il foglio taglia un pezzo adesso si vede.** Il tratteggio chiaro di
  prima era troppo discreto. Adesso il bordo pieno viene cancellato con una
  riga bianca — lì il pezzo non finisce — e al suo posto va un **tratteggio
  nero**, che non somiglia a nessun altro bordo del disegno.

- **E c'è scritto in parole: «VETRATA SUD · parte 1 di 2 »».** La scritta sta
  su tutt'e due le parti e porta il nome del pezzo, così la parte di là non
  resta anonima e nessuno la scambia per un secondo pezzo: «parte 1 di 2» dice
  in tre parole che il pezzo è uno e che lì il disegno l'ha spezzato. La
  freccia indica la colonna dove sta il resto. Se la fetta è troppo stretta
  per il nome si scrive «parte 1 di 2», poi «1 di 2», e se non ci sta nemmeno
  quello resta il tratteggio.

## 1.67.0 — Due colonne, al massimo tre, e il pezzo che non si taglia

- **Massimo tre sezioni.** Il conto che sceglie quante colonne fare si ferma
  a tre: due è il caso normale (un rotolo da otto metri), tre il massimo (da
  quindici in su). Oltre, il foglio smetteva di essere un foglio da banco e
  ogni capoverso in più è un pezzo in più che rischia di essere spezzato.

- **IL PEZZO NON SI TAGLIA DOVE IL FOGLIO VA A CAPO.** Il capoverso è una cosa
  del disegno, non del materiale: il pezzo è uno e intero, e chi taglia non
  deve mai credere il contrario. Una vetrata da 7,2 m su un rotolo da 16,6 non
  lascia scampo — qualunque capoverso le passa in mezzo — e prima il bordo
  della parte tagliata era un bordo come tutti gli altri: a occhio, una linea
  di taglio.

  Adesso:
  - il taglio fra le colonne cerca prima una riga **dove non passa nessun
    pezzo**, e la finestra di ricerca sale dal 18 al 22% del passo;
  - se una riga sgombra non c'è, si sceglie il punto che attraversa **il meno
    possibile**: un capoverso in mezzo a un pezzo si capisce, tre capoversi in
    mezzo a tre pezzi no;
  - il lato che cade sul capoverso si disegna **tratteggiato**, perché un
    contorno interrotto non si legge come una linea di taglio;
  - **tutt'e due le parti** portano la scritta «continua »» e «« continua»
    verso la colonna dove sta il resto. Anche quella col nome: chi legge solo
    quella deve sapere che il pezzo non finisce lì, se no lo misura corto;
  - il **nome resta uno solo**, nella parte più grande (quella che contiene il
    centro): due etichette uguali vorrebbero dire due pezzi;
  - su una sagoma storta la giunzione è il **lato vero** sul capoverso, non
    tutta la larghezza dell'ingombro: su un trapezio che si stringe da 1000 a
    700 la riga è lunga 700.

## 1.66.0 — Il rotolo lungo va a capo

- **Un segmento di bobina da quindici metri era un filo in mezzo al foglio.**
  Disegnato intero su un A4, un rotolo largo 1,25 m e lungo 15,35 m diventa
  una striscia alta venti centimetri e larga cinque: i pezzi sono
  striscioline, i nomi non ci stanno e il resto della pagina è bianco. Al
  banco quel foglio non dice niente.

  Adesso il rotolo **va a capo in colonne affiancate**, come il testo di un
  giornale: la prima colonna è il primo tratto, la seconda riprende da dove
  finisce la prima, e sotto ognuna c'è scritto che tratto è — «da 4,71 a
  10,13 m». Quante colonne lo decide il conto: si provano tutte le divisioni
  fino a sei e si tiene quella che fa il disegno più grande, quindi una lastra
  normale resta una sola e un rotolo lungo si spezza in tre.

  Misurato sul foglio del cantiere, 15,35 m su bobina da 1250: il disegno
  passa da **0,042 a 0,124 punti per millimetro — 2,9 volte più grande** — e i
  nomi scritti dentro i pezzi passano da 12 su 18 (corpo da 6 a 9, più 6
  scritti per lungo perché larghi non ci stavano) a **17 su 18, tutti al corpo
  massimo**, con uno solo scritto per lungo: quello davvero stretto e alto.

- **Via l'elenco dei pezzi sotto il disegno.** Serviva quando i nomi nel
  disegno non si leggevano; adesso si leggono, e la distinta completa resta in
  testa al documento. La fascia in fondo alla pagina torna da 94 a 68 punti e
  quello spazio va al disegno.

- **Il taglio fra una colonna e l'altra cade dove non passa nessun pezzo**,
  quando si può: il punto ideale si sposta fino alla prima riga sgombra
  vicina. Se un pezzo va spezzato per forza, la sua parte si disegna in tutte
  e due le colonne — se no sparirebbe materiale dal disegno — ma il **nome si
  scrive una volta sola**, nella colonna dove sta il suo centro: due etichette
  uguali vorrebbero dire due pezzi. Il cerchio tagliato smette di essere un
  cerchio e diventa la sua sagoma, se no mezzo cerchio si ridisegnerebbe
  intero.

- **Tutte le colonne alla stessa scala.** I tagli non cadono a distanze
  uguali — si spostano per non spezzare i pezzi — e lasciando che ogni colonna
  si scalasse da sé lo stesso pezzo sarebbe venuto più grande in una colonna
  che in quella accanto.

- **I nomi non si stampano più sopra la misura.** «PANNELLO 11» usciva come
  «PANNELL» con la «O» stampata sulla riga della misura: il motore delle
  etichette misurava i caratteri a media (0,58 del corpo l'uno), e «PANNELLO»
  di media ne misura 0,62 — la cassa veniva stretta e pdfmake la riga la
  mandava a capo da sé. Adesso i caratteri si pesano **uno per uno, con le
  larghezze misurate sui file veri del font**, presi al più largo fra tondo e
  neretto: sui nomi da cantiere la stima viene larga dallo 0,4 al 3,3 per
  cento, e larga vuol dire una scritta un filo più piccola, mai una scritta
  che sborda. Lo stesso conto serve a mandare a capo i nomi lunghi, che adesso
  escono più grandi: righe strette di lettere strette non vengono più trattate
  come righe di maiuscole.

- **Il sottotitolo del foglio non va più a capo.** Con tre ritagli buoni da
  dichiarare, la coda — «e 236×1.477 mm» — finiva su una seconda riga, che il
  disegno (appoggiato a una quota fissa) copriva. Adesso la riga si misura
  prima: se non ci sta si rimpicciolisce fino a sette punti, e solo se nemmeno
  così ci sta si tronca.

## 1.65.0 — La didascalia non finisce più sulla pagina dopo

- **L'elenco dei pezzi di una lastra si stampava sopra il titolo di quella
  successiva.** Sotto ogni disegno c'è la lista dei suoi pezzi, appoggiata a
  una posizione ASSOLUTA — subito sotto il disegno, perché una lastra bassa e
  larga non lasci mezza pagina bianca. Ma un blocco assoluto che non ci sta
  pdfmake non lo taglia: lo fa continuare sulla pagina dopo, e lì casca
  sull'intestazione della lastra successiva.

  Misurato con pdfmake sul foglio vero: la didascalia di diciotto pannelli è
  550 caratteri, e sotto un disegno a tutta altezza restavano **dodici punti**
  — una riga. Il documento usciva con una pagina in più e con l'elenco di una
  lastra stampato sopra il titolo di un'altra.

  Adesso lo spazio si conta prima e il testo si fa stare: quello che non ci
  sta diventa «…e altri N». Non si perde niente di essenziale — ogni pezzo
  porta il suo nome scritto dentro, nel disegno, e la distinta completa sta in
  testa al documento. Sul lavoro del cantiere: **da 13 pagine a 12**, e nessun
  testo sopra l'intestazione.

- **Più aria sotto il disegno**: la fascia in fondo alla pagina passa da 76 a
  94 punti, cioè da una riga di didascalia a due o tre. Il disegno perde il
  2,7% di altezza.

- **Quanto ci sta si conta pesando i caratteri, non a media.** Su Roboto un
  carattere va da 0,20 del punto a 0,89 della W: tarato sulla media si sfonda
  su un nome tutto maiuscolo, tarato sulla W si tronca a metà di tutto. Ogni
  classe di caratteri ha il suo peso, misurato sul font vero e arrotondato per
  eccesso — stimare largo fa perdere una voce, stimare stretto manda l'elenco
  nella pagina dopo. Provato con pdfmake su 360 combinazioni di nomi (da una
  lettera a quarantasei, comprese le W di fila), pagine in piedi e coricate,
  disegni da un decimo a tutta altezza: **nessuna trabocca**.

- **Anche la didascalia dice le misure della forma**, come la distinta dalla
  1.64.0: un trapezio porta tutte e due le altezze invece della sola sinistra.

## 1.64.0 — Le gemelle speculari: la distinta le fa leggere, e l'abbondanza zoppa si dice

- **Due gemelle speculari finivano in distinta con numeri diversi.** Stessa
  base, stesse due altezze scambiate, stesso ingombro — e nella lista del PDF
  una era `860 × 1130` e l'altra `860 × 1610`. La colpa erano i due campi
  grezzi del pezzo: su un trapezio rettangolo `altezza` è l'altezza SINISTRA, e
  quale delle due sia la sinistra dipende solo da come il pezzo è stato girato.
  Può benissimo essere la più corta, e allora la distinta nasconde proprio la
  misura che comanda l'ingombro e quindi il materiale.

  Adesso la distinta scrive quello che scrive il disegno — `860×1130|1610`,
  base e tutte e due le altezze — e le due pagine dello stesso PDF dicono la
  stessa cosa. Corretta anche la lista di quando si spostano pezzi da
  un'essenza all'altra, che aveva lo stesso difetto.

- **L'abbondanza messa su un lato solo adesso si dice.** Il contorno
  tratteggiato sulla foto non la distingue: il modello dell'abbondanza è a
  quattro numeri — sinistra, destra, sopra, sotto — e su ogni asse disegna
  quella del lato che comanda l'ingombro, anche dalla parte che non ce l'ha.
  Misurato: una finestra sotto falda con l'abbondanza solo sull'altezza lunga
  disegna un contorno **identico** a quella abbondata bene. La dimenticanza si
  scopre in posa, quando non c'è niente da rifilare.

  Il disegno resta com'è — cambiarlo vorrebbe dire rifare il modello — ma
  sotto l'interruttore «Mostra abbondanze» compare l'elenco dei pezzi che hanno
  l'abbondanza su un lato e non sul suo opposto, con il lato detto a parole.
  Non è marcato come errore: a volte un lato va davvero a filo, contro un muro
  o dentro una guida. È una cosa da guardare.

- **Il nesting, intanto, fa la cosa giusta — ed è il punto.** Misurato su due
  gemelle, una abbondata bene e una con cento millimetri dimenticati su un
  lato: la seconda ha un'area minore di 155.000 mm² (esattamente la striscia
  che manca), si incastra un filo meglio e consuma **10 cm di bobina in meno**.
  Il piano di taglio taglia fedelmente un pezzo corto. Quei 10 cm risparmiati
  sono i 10 cm che mancheranno in posa.

## 1.63.0 — La partita doppia: un piano impossibile non passa più

- **Una resa sopra il 100% non è un piano stretto: è un piano impossibile.**
  La somma delle aree dei pezzi appoggiati su un foglio non può superare
  l'area del foglio; se la supera c'è del materiale contato due volte, cioè
  due pezzi nello stesso posto. Non c'è disegno, tolleranza o forma strana che
  lo giustifichi.

  Adesso il piano tiene **due libri**, e devono tornare tutti e due. Il primo è
  la geometria: le sagome a due a due, e fra loro deve passare la lama. Il
  secondo è l'aritmetica, che di poligoni non sa niente e guarda solo le aree.
  Si coprono a vicenda: la geometria vede due pezzi che si sfiorano di un
  millimetro, dove l'aritmetica non si accorge di niente; l'aritmetica vede
  tre pezzi impilati nello stesso punto anche se il conto delle distanze
  avesse un difetto proprio lì.

- **E se non tornano, la questione si risolve.** Dire «attenzione, questi pezzi
  si sovrappongono» e lasciare lì il piano non serve a chi deve tagliare
  stasera. Se il piano a sagoma reale non regge il controllo, il programma lo
  **rifà sugli ingombri**: ogni sagoma dentro il suo rettangolo. Due
  rettangoli che non si toccano non possono contenere due sagome che si
  toccano, quindi quel piano è tagliabile per costruzione. Costa materiale —
  sul lavoro delle funivie 16,02 m invece di 15,54 — ed è scritto in chiaro in
  cima al piano, perché è una rinuncia, non una scelta. Meglio un piano più
  largo che un piano che non si può tagliare.

- **L'allarme dice il numero.** Se un foglio non torna, l'avviso rosso nomina
  il segmento, la resa impossibile e le coppie di pezzi coinvolte: una lista
  che si fotografa e si manda.

- Misurato: su centoventi lavori sani più i quattro veri (funivie, treno,
  trapezi, misto su lastra) il ripiego **non scatta mai** e le rese restano
  identiche. Un ripiego che parte per niente sarebbe materiale buttato in
  silenzio, che è esattamente il difetto che questo controllo deve impedire.

## 1.62.0 — Prima le sagome: 41 cm di bobina sul lavoro delle funivie

- **L'ordine con cui i pezzi entrano decide chi si prende i vuoti.** Il motore
  prova tutti i versi che vuole, ma li infila sempre dal più lungo al più
  corto — e i vuoti buoni li fanno le sagome. Sotto la falda di un trapezio ci
  sta un altro trapezio; se quando arriva il suo turno quel posto se l'è già
  preso un rettangolo alto, l'incastro è perso per sempre.

  Misurato sul lavoro vero delle funivie (bobina 91,5 cm, tre trapezi e otto
  rettangoli): l'incastro che mancava valeva **477 mm**, e il piano ne buttava
  via 410 in tutto. Adesso il motore prova anche l'ordine **sagome prima,
  rettangoli dopo**, e tiene il migliore dei due: **da 15,81 m a 15,54 m**,
  resa dall'88,4% all'89,9%.

  Su venti lavori a caso con sagome e rettangoli mescolati: nessuno peggiora,
  tre migliorano. Sul lavoro del treno e sul giro di trapezi non cambia
  niente, perché lì non c'era niente da cambiare. Costa un pacco in più solo
  quando ci sono sagome E rettangoli insieme.

- Nota di geometria, per chi guarda il piano: **due trapezi specchiati non si
  possono incastrare**, per quanto li si giri. `860×1130|1610` e
  `860×1610|1130` hanno le falde che pendono al contrario, e il programma i
  pezzi li gira ma non li ribalta. Metterli uno dietro l'altro a distanza di
  lama è il massimo possibile.

## 1.61.7 — Il primo tocco ribalta il pezzo, da dovunque parta

- **Il giro dei versi partiva dall'inizio di un elenco**, quindi quello che
  usciva al primo tocco dipendeva da dove il motore aveva messo il pezzo:
  stesso tocco, stesso pezzo, risultati diversi in lavori diversi. E il mezzo
  giro — che è quello che si vuole guardando un trapezio puntato dalla parte
  sbagliata — arrivava quando capitava. Misurato su un trapezio 860×1260|715:
  su bobina da 152 il primo tocco dava un quarto di giro, su bobina da 90 ne
  dava un altro ancora.

  Adesso la regola è una sola: **il primo tocco ribalta il pezzo**, mezzo giro
  rispetto a com'è adesso. Dal secondo in poi si cammina nell'elenco, che ora
  è ordinato per utilità — dritto, mezzo giro, quarti, e solo dopo gli appoggi
  obliqui; finito il giro il vincolo si toglie e il pezzo torna a farsi mettere
  dal calcolo. Se il mezzo giro non esiste (un rettangolo ha solo dritto e
  quarto) si propone comunque l'altro verso, invece di non fare niente.

- **Il pezzo dice come sta.** Toccare un pezzo e vederlo cambiare senza sapere
  dove è arrivato vuol dire indovinare. Adesso ogni pezzo si presenta come
  «dritto», «mezzo giro», «un quarto di giro» o «appoggiato su un lato (37°)»,
  e se il verso è stato messo a mano lo dice.

- La regola del giro adesso è una funzione sua (`prossimoVerso`), con le sue
  prove: prima era scritta dentro la pagina e non la provava nessuno.

## 1.61.6 — Il piano si controlla da solo

- **Se due pezzi si sovrappongono, adesso lo dice il piano.** Due pezzi uno
  sopra l'altro sono l'errore più caro che questo programma possa fare: al
  disegno due sagome incastrate e due sagome accavallate si somigliano, e la
  differenza si scopre al banco, col materiale già tagliato. È successo due
  volte, da due cause lontane fra loro — il riaccostamento dopo il nesting e
  la caduta dei pezzi in fondo al blocco — e tutte e due le volte le prove
  erano verdi, perché guardavano il motore e non il piano che si vede.

  Adesso il controllo guarda il **risultato**: i fogli davvero disegnati,
  segmenti compresi. Se fra due pezzi la lama non ci passa compare un avviso
  rosso, in cima, con i nomi dei due pezzi, di quanto sono vicini e in che
  segmento stanno — una lista che si può fotografare e mandare. Costa un pugno
  di confronti per lastra, perché le coppie lontane si scartano guardando i
  rettangoli d'ingombro prima di misurare le sagome.

  Il controllo sa la differenza fra due sagome **incastrate** e due sagome
  **accavallate**: due trapezi testa-coda hanno i rettangoli d'ingombro
  sovrapposti per mezzo metro e stanno benissimo, ed è tutta la ragione per
  cui il motore a sagome esiste. Un allarme che suona su quelli sarebbe
  peggio di nessun allarme.

## 1.61.5 — Il giro dei versi non offre più versi impossibili

- **Toccare un pezzo per girarlo non deve farlo sparire dal piano.** Un
  trapezio da 86 cm di base e 126 di altezza, su una bobina larga 90, al primo
  tocco faceva un quarto di giro: diventava largo 126 cm, cioè più del rotolo,
  e finiva fra i pezzi che non entrano. Chi lo toccava voleva il **mezzo
  giro** — che di larghezza resta 86 — e se lo trovava dietro un verso che
  nessuno poteva usare.

  Adesso i versi che si possono scegliere sono solo quelli in cui il pezzo
  **ci sta davvero**, con lo stesso conto che fa il motore quando decide se un
  verso è piazzabile: utile del supporto meno margine e abbondanza, e
  l'ingombro preso sul pezzo davvero ruotato (un rombo appoggiato su un lato è
  più stretto del suo diamante, non è lo scambio di larghezza e altezza).

  Sul caso del cantiere: il quarto di giro non viene più offerto, il primo
  tocco dà il mezzo giro, il pezzo resta nel piano e la resa sale da 88,2% a
  89,3%. Prima, lo stesso tocco lasciava 4 pezzi su 5 con l'avviso «1 pezzo
  non entra nella bobina».

- **Un pezzo con un verso solo non si accende più.** Se dopo il filtro resta
  un'orientazione sola non c'è niente da scegliere, e il pezzo non si presenta
  come toccabile: un pulsante che non fa niente è peggio di un pulsante che
  non c'è.

## 1.61.4 — I trapezi sovrapposti: non era il nesting, era il segmento

- **Il piano di taglio poteva uscire con due pezzi uno dentro l'altro.** Non
  dal nesting — che era sano, e l'ho verificato su oltre seicento lavori a
  caso senza trovare una sola violazione — ma dal passo DOPO: la divisione
  del rotolo in blocchi maneggiabili al banco.

  Dentro ogni blocco i pezzi vengono fatti **cadere in fondo**: non cambia il
  taglio, cambia la forma dello sfrido, che così resta un ritaglio unico
  invece di due corti. Quella caduta era scritta per conto suo e guardava una
  cosa sola: se i rettangoli d'ingombro si accavallavano in x. Sbagliava in
  due modi, tutti e due silenziosi:

  - due pezzi **affiancati**, con gli ingombri che si sfiorano ma non si
    accavallano, risultavano indipendenti: uno scendeva scorrendo lungo
    l'altro fino a incollarglisi, e lì la lama non passa;
  - con le **sagome** l'ingombro non è la sagoma: due trapezi incastrati
    testa-coda hanno gli ingombri completamente accavallati, e venivano
    scaricati in fondo uno addosso all'altro.

  Misurato: su seicento lavori a caso con sagome, **sei piani rotti**, due dei
  quali con due pezzi a distanza **zero**. Adesso zero.

- **Una regola sola per gli spostamenti** (`src/geometry/scorrimento.ts`). I
  pezzi si muovono in due momenti — quando si riaccostano dopo il nesting e
  quando cadono in fondo al segmento — e la stessa domanda era scritta due
  volte in due modi diversi. Una delle due era sbagliata. Adesso è scritta una
  volta, e dice: fra due pezzi la lama deve passare su **almeno un asse**, e
  quando c'è di mezzo una sagoma si guarda la sagoma vera, non l'ingombro.

- **Far cadere i pezzi è un miglioramento, e un miglioramento che rompe il
  piano si butta.** Il segmento adesso controlla le disposizioni che si
  inventa e scarta quelle in cui la lama non passa, tenendosi quella di
  partenza. Costa un pugno di confronti per segmento ed è l'unica cosa che sta
  fra un errore di calcolo e il materiale tagliato.

## 1.61.3 — Sotto una falda i pezzi arrivano a toccarla

- **Il vuoto sotto il lato in pendenza.** Il riaccostamento della 1.61.2
  lavorava sui RETTANGOLI D'INGOMBRO, e fra due rettangoli va benissimo: il
  vuoto è per forza orizzontale o verticale, e l'ingombro dice la verità.
  Sotto una falda no. Il rettangolo d'ingombro del trapezio arriva già sotto
  il pezzo che gli sta accosto, e la regola dell'ingombro dichiara «fermo»
  quando di strada ce n'è ancora.

  Misurato su una bobina da 25 m — ed è la LUNGHEZZA che conta, perché è lei
  a far crescere la cella della griglia, che a 25 m arriva a **quattro
  centimetri**: un pezzo restava fino a **97 mm** sotto il punto in cui
  poteva stare. Su una bobina da 5 m lo stesso lavoro non lo mostra: la cella
  è di 8 mm e il difetto non si vede.

  Adesso, quando il pezzo o il suo vicino non sono rettangoli, si scorre
  sulla **sagoma vera** fino al punto esatto in cui le due sagome arrivano a
  distanza di lama. Fra due rettangoli si tiene il conto sull'ingombro, che
  dà la stessa identica risposta e non costa niente. Dopo: **zero** millimetri
  di scorrimento rimasto, su tutti i pezzi e su tutte le lunghezze di bobina.

  In materiale, sul giro di trapezi e falde: **da 12,13 m a 11,90 m** di
  bobina, 228 mm recuperati. Su un lavoro misto con cerchi, triangoli e
  rombi: da 12,50 m a 12,29 m. Sui lavori di soli rettangoli non cambia
  niente, perché non c'era niente da cambiare.

- **Il cerchio resta un cerchio.** La distanza da un cerchio è quella dal
  centro meno il raggio, esatta. Approssimarlo con un poligono sarebbe stato
  sbagliato in tutti e due i versi: inscritto lo fa sembrare più piccolo di
  com'è e la lama passa dentro il pezzo, circoscritto tiene lontani gli altri
  pezzi per niente. Ed è anche la ragione per cui il conto esatto costa poco:
  il riaccostamento di un lavoro misto è passato da 524 a **44 ms**.

- **La misura con cui si giudicano i piani era sbagliata, e diceva di sì.**
  La distanza fra due sagome è un conto che sembra banale: il minimo fra le
  distanze dei lati. Non lo è, e sbagliarlo non fa fallire niente — fa
  passare tutto. Due lati INCROCIATI non hanno nessun estremo vicino
  all'altro lato, e il minimo torna allegramente dieci centimetri mentre i
  pezzi si accavallano; due lati COLLINEARI e staccati (due pezzi appoggiati
  alla stessa riga del margine) hanno tutti i prodotti vettoriali a zero e un
  test di incidenza scritto in fretta li dichiara a distanza zero; un pezzo
  finito tutto dentro un altro non ha nessun lato che tagli niente. Adesso il
  conto sta in `src/geometry/distanzaPoligoni.ts`, da solo, con diciotto
  prove sue — perché è il metro con cui si giudica se fra due pezzi passa la
  lama, e un metro sbagliato non si accorge di niente.

## 1.61.2 — I vuoti che nessuno aveva impostato

- **Basta un pezzo non rettangolare e fra tutti i pezzi comparivano vuoti di
  otto-dieci millimetri.** Non erano la lama e non li aveva chiesti nessuno.
  Una sagoma nell'elenco fa passare TUTTO il materiale dal motore a
  rettangoli a quello a sagoma reale, che appoggia i pezzi su una griglia di
  qualche millimetro: quella griglia si vedeva nel piano, su ogni pezzo,
  anche sui rettangoli che con le sagome non c'entravano niente.

  Misurato sul lavoro del treno, su bobina da 122 × 500 cm: vuoto mediano fra
  due pezzi incolonnati **8 mm, con il novantesimo percentile a 10 mm**, dove
  il motore a rettangoli lasciava 3 mm — la lama, e basta.

  Adesso, finito il piazzamento, i pezzi si **riaccostano in millimetri
  veri**: prima tutti in su, poi tutti a sinistra, ognuno fino a toccare a
  distanza di lama quello che ha davanti. Stesso lavoro, stesse lastre,
  stessa resa: vuoto mediano **3 mm, p90 3 mm**, uguale al motore a
  rettangoli.

  La regola che si rispetta è che due pezzi abbiano il passaggio della lama
  su ALMENO UNO dei due assi — non «non si sovrappongono in x», che al
  secondo passaggio avvicinava due pezzi sotto la lama. Su trenta lavori a
  caso, con lame da 2, 3 e 5 mm, lastre e bobine, cerchi, triangoli, rombi e
  trapezi, la distanza fra le SAGOME VERE non scende mai sotto la lama, e
  nell'ottanta per cento abbondante dei casi c'è almeno una coppia che si
  tocca esattamente a lama.

  I pezzi restano nell'ordine in cui il piano li numera: riaccostarli non li
  rinomina.

## 1.61.1 — Le regole da dare al modello, e il nome che resta quello detto

- **`docs/REGOLE-LISTA-PEZZI.md`**: il testo da incollare nelle istruzioni
  del progetto dell'assistente vocale, perché la lista che esce dalla
  chiacchierata in cantiere sia già nel formato che l'app legge. Formato
  della riga, misure sempre in centimetri, quantità sempre `N pz`,
  nomenclatura costante nel tempo, titoli, forme, verso, e le cose da non
  fare. Un documento così invecchia in silenzio, quindi c'è una prova che
  prende l'esempio DAL FILE e lo fa passare dal lettore vero: se un domani
  non tornasse più, si rompe.

- **La parola di forma resta nel nome quando non dichiara la forma.**
  «TRAP. DX – TRIANGOLO SOTTO» perdeva la parola TRIANGOLO — veniva tolta
  come parola di servizio — e in cantiere quel pezzo non si riconosceva più.
  Adesso si toglie solo quando apre la riga, cioè quando è un'etichetta
  («triangolo 400x300») e non un nome. In seconda posizione è un aggettivo:
  «vetrata triangolare» si chiama così.

## 1.61.0 — Finita una bobina se ne apre un'altra

- **La bobina non è più una sola.** Prima il rotolo era uno e quello che non
  ci stava finiva fra i pezzi scartati: per lavorarci bisognava spostare a
  mano gli avanzi in un'altra essenza e rifare l'impaginazione da capo. In
  laboratorio non funziona così — finito un rotolo se ne monta un altro — e
  per ordinare il materiale serve la somma: venticinque metri pieni più nove
  fa trentaquattro. Adesso i rotoli si aprono come le lastre.

- **Quello che si vede, e quello che si taglia.** A schermo compaiono i metri
  usati IN TUTTO, quante bobine servono e quanto resta sull'ultima — quella
  ancora buona. Il PDF e i file di taglio escono un rotolo alla volta,
  intitolati «Bobina 1 di 2», perché è così che si lavora: si monta il primo
  rotolo, si taglia, si monta il secondo.

- **L'avviso dei pezzi rimasti fuori dice la verità.** Prima recitava «o sono
  più larghi del rotolo, o i metri non bastano». I metri adesso non c'entrano
  più: se un pezzo resta fuori è perché è più largo della fascia, in tutti e
  due i versi.

## 1.60.0 — L'importazione di una lista vera, e una lastra in meno

Da un lavoro vero: tre vagoni di un treno, settantacinque righe, centotrenta
pezzi, su pellicola in lastre da 122 cm per 5 metri. Adesso è un banco di
prova nel codice.

- **Un titolo con un numero o un trattino è un titolo.** «VAGONE 1», «PIANO
  2», «VAGONE – TESTA»: righe così venivano buttate in silenzio fra le
  ignorate, e tutti i pezzi sotto finivano nell'essenza precedente — da cui
  il lavoro di rifare le essenze a mano. Si arriva a quel controllo solo
  quando la riga NON contiene misure leggibili, quindi una cifra non è un
  motivo per scartarla: si scarta invece quello che è fatto di numeri, cioè
  una misura scritta male. Il trattino non conta più da solo: a distinguere
  «VAGONE – TESTA» da «Progetto cucina — lista tagli» sono le parole. E un
  titolo può arrivare a otto parole invece di cinque.

- **La forma si dichiara in testa alla riga, non si pesca dal nome.**
  «TRAP. DX – TRIANGOLO SOTTO — 155 × 70» diventava un triangolo perché la
  parola compariva nel nome — ma di misure ne porta due, cioè un rettangolo,
  e quel pezzo si chiama così perché in cantiere sta sotto ed è fatto a
  triangolo. Su settantacinque righe quei due andavano ritrovati a mano. Ora
  la parola vale dove si dichiara una forma: all'inizio della riga
  («triangolo 400x300») o su una riga sua («Trapezi:»). In mezzo a un nome è
  una descrizione, e comandano le misure — che la forma sanno dirla da sole
  quando c'è davvero: tre lati che chiudono sono un triangolo comunque sia
  scritto il nome, e una parola tonda con una misura sola è un diametro.

- **Una lastra in meno sul vagone centrale.** L'euristica piazza dal pezzo
  più grande al più piccolo, e quell'ordine è uno solo: se è quello sbagliato
  nessun raffinamento dopo lo recupera. Adesso si riparte anche da tre ordini
  «scossi» — un piccolo strappo ai pesi che rimescola chi viene prima fra
  pezzi di taglia simile — e si tiene una ripartenza a una condizione sola:
  che tolga una lastra. Sul treno il vagone centrale passa da otto lastre a
  sette, e la resa del lavoro dal 76,1% all'80,5%. Il conto costa una
  cinquantina di millisecondi in più per essenza.

  La condizione è stretta perché misurata: lasciando vincere le ripartenze su
  tutto il punteggio, su un lavoro fatto di pezzi tutti larghi uguali
  prendevano un ritaglio appena più grande coricando ventitré pezzi di
  traverso — il conto ci guadagnava di un soffio e il piano era peggiore. Una
  lastra in meno, invece, non è mai un soffio.

## 1.59.1 — «Nuovo piano di taglio» ne apriva uno vecchio

Un piano di taglio dato per salvato e poi introvabile. Tre difetti, tutti
sulla stessa strada.

- **«Nuovo piano di taglio» riapriva l'ultimo lavoro invece di cominciarne
  uno.** Nell'indirizzo, «nuovo» non era una bandiera: si deduceva dalla
  cartella. Nella radice dell'archivio la cartella non c'è, e l'indirizzo
  finiva per essere lo stesso della bozza corrente — cioè il lavoro aperto
  per ultimo. Si toccava «Nuovo piano di taglio», compariva il piano di
  prima, si dava l'ok, e l'app diceva «salvato» col nome vecchio: di nuovo
  non era stato creato niente. Adesso «nuovo» è una bandiera per conto suo e
  `#/nesting/nuovo` esiste anche senza cartella.

- **«Salvato in archivio» mandava a cercarlo dove non è.** Un piano che sta
  dentro un sopralluogo non compare fra i lavori sciolti dell'archivio — si
  trova aprendo il sopralluogo — ed è scritto nel codice da sempre. Il
  messaggio però diceva «archivio», e chi andava a guardare lì concludeva
  che il salvataggio non fosse andato a buon fine. Adesso dice in quale
  sopralluogo è finito, col suo nome.

- **Il primo salvataggio da dentro un sopralluogo perdeva il legame.** La
  funzione di salvataggio conosceva il progetto e non lo passava: un lavoro
  scritto per la prima volta da lì nasceva sciolto, e nel sopralluogo non
  compariva mai. Ora lo passa — ma solo quando lo conosce, perché un lavoro
  appena aperto non sa ancora di chi è e non deve cancellare un legame che
  non ha letto.

- **La spunta durante l'apertura scriveva il documento d'esempio sopra il
  lavoro vero.** Finché il lavoro arriva dal database, a schermo c'è il
  mobile di prova; il pulsante era già vivo. Adesso aspetta.

## 1.59.0 — Il piano di taglio parte anche da un foglietto di misure

- **Il piano di taglio nasce anche senza misure quotate.** Prima, su un
  sopralluogo senza forme quotate, il pulsante si fermava con un avviso e non
  creava niente: un vicolo cieco. Ma un lavoro comincia spesso dal foglietto
  delle misure prese a mano, o da quelle dettate al telefono, e i pezzi si
  incollano da testo DENTRO il piano. Adesso il piano si apre vuoto e l'avviso
  dice che cosa si è trovato sulle foto invece di sbarrare la strada. Sul
  piano vuoto c'è scritto da dove ricominciare: «Aggiungi», oppure «Incolla da
  testo», che legge misure, quantità e forme da un elenco libero.

- **L'SVG si esporta in scala, e la scala è scritta nel titolo.** 1:1 resta il
  valore di partenza, ed è il file che va alla macchina. Le riduzioni — fino a
  1:50 — servono a guardarlo o a stamparlo su un foglio e prenderci le misure
  sopra: si riduce il formato di stampa lasciando intatte le coordinate, che
  restano i millimetri veri del pezzo. La scala finisce nel tag `<title>` del
  disegno e nel nome del file, perché una misura presa da un disegno di cui
  non si sa la scala è una misura sbagliata. Il tratto si ingrossa quanto il
  disegno rimpicciolisce: a 1:10 una linea da un quarto di millimetro sarebbe
  diventata un quarantesimo, cioè niente.

- **I nomi dei pezzi vanno a capo.** «Fianco laterale destro mobile» su una
  riga sola obbligava a scegliere fra una scritta minuscola e un moncone con i
  puntini: ora si spezza fra le parole, e ci sta intero e più grande, perché
  righe più corte vogliono dire caratteri più larghi. Si prova una riga, due e
  tre, e vince il corpo più grande. Vale per il disegno a schermo, per il PDF
  e per l'SVG, che usano lo stesso motore di impaginazione — e adesso gli
  chiedono anche DOVE mettere le righe, così le tre cose coincidono davvero.
  Si tronca ancora, ma solo quando a capo non si può andare: una parola sola
  troppo lunga, o un pezzo troppo basso per due righe.

- **Lo zip degli SVG porta il nome del progetto.** Il nome del lavoro di
  nesting si scrive una volta, quando il piano nasce, e da lì non segue più
  niente: si può rinominare il piano, si può rinominare il sopralluogo, e i
  due nomi divergono. Uno zip che si chiama «prova» non si ritrova fra i
  download, e chi lo riceve non sa di che cantiere sia. Adesso, quando il
  piano è archiviato dentro un sopralluogo, i file escono col nome del
  progetto — e lo prendono vivo dal database, non da una copia vecchia.

- **La scelta della scala non esce dallo schermo.** Sette scale in fila fanno
  546 px contro i 350 di un telefono: le ultime due restavano fuori, senza
  modo di arrivarci. Adesso vanno a capo.

## 1.58.1 — Quello che il riordino aveva perso per strada

Una rilettura ostile del menù nuovo, e sei cose messe a posto.

- **«Metti dritto» allinea anche due punti.** Il vecchio Orizzontale/Verticale
  accettava «lato o 2 punti»: uno spigolo di un ingombro e un vertice della
  stanza, per esempio. La voce nuova prendeva solo un lato del perimetro. Ora
  il primo tocco su un punto di un oggetto apre il modo a due punti, e l'asse
  lo dicono i due punti, come per il lato.

- **«Stesso punto» torna nel gruppo Raddrizza.** Era «Coincidente (2 punti)»,
  e il riordino l'aveva tolto senza sostituto: agganciare lo spigolo di un
  mobile all'angolo della stanza non si poteva più.

- **Il perimetro rimasto su una foto vecchia si porta nella pianta.** Nel
  commit precedente ho scritto che ogni ramo del menù Schizzo era chiuso da
  `foto.ePianta`: non era vero, i comandi e i vincoli non lo erano, e sulle
  foto normali quella scheda funzionava davvero. Sulla foto, però, un poligono
  quotato è di regola un PEZZO (4 angoli, triangolo, spezzata), e un pezzo non
  si sposta. La stanza si riconosce dai segni che solo i suoi strumenti
  lasciano — snap angolare, vincoli, oggetti, origine — e solo lei ha il
  pulsante «Porta nella pianta», che la sposta nel documento dove ha i suoi
  strumenti, creandolo se non c'è.

- **Nove testi indicavano menù che non esistono più**: «Disegno → Mano
  libera», «Menu Schizzo», «Piano», «Schizzo:». Ora dicono Traccia →
  Perimetro a mano, Pianta, «4 angoli» nel pannello Calibrazione, Perimetro.

- **La barra del comando armato diceva «Vincolo dritto · tocca il lato».**
  Il nome grezzo del tipo. Ora «Metti dritto», con l'istruzione giusta.

- **`piantaDi` segue il cambio di foto di riferimento**: sostituendo lo
  sfondo di una pianta, la porta «Pianta della stanza» parte dalla foto nuova.

- **Un solo pulsante blu nella striscia** armando «Riferimento» dal pulsante
  rapido: prima si accendevano in due con la stessa parola.

## 1.58.0 — Il menu riordinato: due schede sulla foto, la pianta un documento

Settanta voci, ventisei icone. «Angolo» ne copriva sette da sola — Angolo,
Smusso, Angolo su vertice, il gruppo Vincoli, Perpendicolare, Snap 45° e
Snap 30° — e in dodici casi l'icona di un gruppo era identica a quella di una
sua voce. Un'icona che vale per sette cose non è un'icona: è decorazione.

- **108 icone, una per voce, nessuna uguale a un'altra.** Ogni voce del menu ha
  il suo disegno. Una prova legge il sorgente (non i tipi: due nomi possono
  puntare allo stesso disegno e il compilatore è contento) e non lascia
  passare né un doppione né un nome senza disegno.

- **Due schede sulla foto — Misure e Note — e basta.** Erano tre: la terza,
  «Schizzo», armava su una foto normale gli strumenti della costruzione
  parametrica, ma ogni ramo di quel codice è chiuso da `foto.ePianta`: i
  comandi c'erano e non facevano niente. La pianta è un DOCUMENTO a sé, con la
  sua barra, e sul suo documento non c'è nessuna scheda da scegliere.

- **Dal menu Pezzi si passa alla pianta, non si finge di averla.** «Pianta
  della stanza» apre il documento: se da questa foto ne è già nata una si torna
  su quella, se no se ne crea una ricalcata sopra, con la sua calibrazione.

- **La calibrazione è una striscia sotto l'intestazione, sempre a schermo.**
  Stava dentro il gruppo «Scala e piano», sepolta fra gli strumenti di disegno:
  per sapere se una foto era calibrata bisognava aprire un cassetto, e senza
  calibrazione nessuna misura calcolata vale niente. Adesso «Senza scala» si
  legge in giallo senza toccare nulla, e accanto c'è il modo più rapido di
  metterla a posto. Le sei voci per esteso su un telefono misurano 787 px
  contro 390 di schermo: gli altri modi stanno nel pannello, dove si aprono
  tutti gli altri strumenti, divisi fra SCALA (un segmento di lunghezza nota) e
  PIANO (una parete intera in prospettiva).

- **«Togli il piano» adesso esiste davvero.** Il comando era scritto nel codice
  ma nessuna voce di menu lo chiamava: si poteva mettere un piano prospettico e
  non toglierlo più.

- **Nomi che dicono l'esito, non il gesto.** «Rettangolo» era in tre gruppi e
  faceva tre cose diverse: adesso il pezzo quotato è «Rettangolo», il segno
  grafico è «Riquadro», l'ingombro di pianta è «Ingombro rett.». «In parallelo»
  diceva come è disegnata la catena, non che fa: adesso è «Da un'origine».

- **Tre voci diventate una: «Metti dritto».** Orizzontale, Verticale e
  Perpendicolare chiedevano all'utente di nominare un asse che il lato dice già
  da sé — è più orizzontale che verticale, o viceversa. In cantiere si dice
  «mettilo dritto», e adesso si fa così: l'app sceglie l'asse e risponde
  «Lato messo in bolla» o «Lato messo a piombo».

- **Tre voci diventate una: «Ortogonale».** 90°, snap 45° e snap 30° nel codice
  sono una riga sola con un parametro. Il passo si sceglie adesso in cima al
  pannello Raddrizza, dove si vede anche qual è quello in uso.

- **Etichette che non si troncano più a metà parola.** «Selezic», «Richiar»,
  «Detta misui»: la freccetta dei gruppi stava in riga con la parola e le
  toglieva 15 dei 47 px disponibili, e `text-overflow` non faceva niente perché
  quel blocco è un `inline-flex`. La freccetta è passata in alto a destra e due
  parole troppo lunghe per sei pulsanti su 390 px sono diventate «Scegli» e
  «Ripeti».

- **Due cose che NON sono state unite, e perché.** «Diagonale (2 vertici)» e
  «Distanza (2 punti)» sembrano la stessa voce ma scrivono record diversi, con
  usi diversi a valle: sono state rinominate perché si distinguano, non fuse.
  «Unisci lati dritti» e «Semplifica» restano due comandi: fonderli avrebbe
  richiesto una chiamata ricorsiva su uno stato non ancora salvato.

## 1.57.0 — Una panoramica impossibile si rifiuta, non si consegna a ventaglio

La cucitura è riuscita ma la foto era una raggiera di strisce, data per buona.
Misurando la schermata, le strisce convergono tutte in un punto DENTRO
l'immagine: è la firma di un'omografia che attraversa il proprio orizzonte.

- **Il controllo anti-infinito non poteva scattare.** Si guardava se i quattro
  angoli portati sulla tela erano numeri finiti. Ma dove il denominatore va a
  zero il conto restituisce l'ORIGINE invece di un infinito: il riquadro non
  esplodeva, si restringeva, e passava. E comunque quattro angoli non bastano —
  la retta d'orizzonte può passare in mezzo al fotogramma con tutti e quattro
  gli angoli sani. Adesso si guarda il SEGNO del denominatore ai quattro
  angoli e al centro: se cambia, metà scatto finisce dietro l'obiettivo e
  l'immagine non ha più confini. Non ha soglie: o il segno è concorde o no.

- **E quel controllo non veniva mai fatto sulle omografie che arrivano davvero
  alla tela.** Si verificava solo la trasformazione fra DUE scatti vicini, dove
  ognuna può ingrandire fino a quattro volte restando accettabile. Sulla tela
  ci arriva la composizione di più anelli, e quattro anelli da quattro volte
  fanno duecentocinquanta: nessuno guardava il risultato. Adesso ogni scatto
  composto deve essere ancora convesso, nel verso giusto, e non attraversare
  l'orizzonte.

- **L'aggiustamento d'insieme accettava qualunque ritocco finito.** I minimi
  quadrati accontentano i punti che hanno: su una fascia sottile possono
  ribaltare o piegare tutto il resto del fotogramma senza accorgersene. Ora un
  ritocco che rovina il riquadro non viene tenuto.

- **La seconda passata disegnava in un riquadro che l'omografia non aveva mai
  visto.** Ogni foto si apre due volte — una per cercare i punti, una per
  disegnare — e le omografie sono tarate sulle misure della PRIMA. Se la
  seconda decodifica torna più piccola (succede quando la memoria si stringe,
  e la seconda passata gira dopo aver allocato la tela grande) lo scatto
  finiva altrove. Adesso si disegna sempre nel riquadro di taratura.

- **E soprattutto: c'è un limite geometrico che va DETTO.** Una panoramica
  piana si apre a ventaglio ai bordi: su una ripresa vera gli scatti di testa
  occupano il 20% della tela ciascuno e quelli di mezzo il 2% — ed è ancora
  buona. Ma la tela la dimensionano i bordi stirati, e continuando ad allargare
  il giro quello che sta in mezzo — la parte che si misura — si schiaccia fino
  a sparire. Adesso l'app se ne accorge e lo dice: «il giro è troppo largo per
  una foto piana, falla in DUE panoramiche più corte». Prima consegnava il
  ventaglio dichiarando «riuscita».

## 1.56.0 — La panoramica non dipende più da come il telefono apre le foto

Il difetto era vero e aveva tre cause insieme, tutte invisibili dal computer:
sul portatile la panoramica riusciva, sul telefono no. Sono state trovate
riproducendo il guasto — non leggendo il codice — e la stessa prova, fatta
girare sul codice di prima, dà **parola per parola** il messaggio che
compariva sul telefono.

- **Una tela troppo grande non dà errore: resta vuota.** Le foto di un iPhone
  recente sono da 24,5 milioni di pixel; su iOS il limite dell'area di una
  tela sta più in basso. L'app ne creava tre di quella misura — per
  raddrizzare la foto, per sfumarne i bordi, e per la panoramica finita — e su
  quel telefono restavano nere, senza che nessuno protestasse. Una foto nera
  non ha spigoli, e l'app diceva che il secondo scatto non si agganciava al
  primo: la cosa più lontana dalla verità che potesse dire. **Adesso il tetto
  si MISURA** su quel dispositivo — si prova una tela, ci si scrive un pixel
  nell'angolo più lontano, e lo si rilegge — e non si supera mai. Un numero
  fisso sarebbe stato indovinare due volte: il limite cambia col modello e con
  la versione.

- **E quel raddrizzamento lo faceva SOLO il telefono.** Il computer applica da
  sé l'etichetta di orientamento quando apre la foto, quindi quel pezzo di
  codice, sul banco di prova, non veniva mai eseguito. Ora la rotazione e il
  rimpicciolimento si fanno in un passaggio solo, in una tela sotto il tetto.

- **E si guarda la FORMA, non le misure esatte.** Per sapere se il browser ha
  già girato la foto si confrontavano i pixel con quelli scritti nel file. Ma
  un telefono a corto di memoria decodifica le foto grandi già rimpicciolite,
  e allora non combacia più niente: si finiva per girare una foto già girata.
  Se capita su ALCUNI scatti e non su altri, quelli restano coricati rispetto
  ai compagni e non si agganciano più. La forma sopravvive al
  rimpicciolimento; le misure no.

- **Rimpicciolire in un colpo solo lo fa bene chi vuole.** Da 5712 px a 1050
  c'è un fattore cinque e mezzo, e lì i browser si comportano in modo diverso:
  chi fa la media dei pixel e chi ne prende uno e butta gli altri. Il secondo
  non «sfoca di più»: INVENTA struttura, e gli spigoli cadono su artefatti che
  non si ripetono nello scatto accanto. Misurato sulle stesse cinque foto, il
  legame più povero passava da 38 abbinamenti a 63 secondo il modo. Adesso si
  dimezza per gradi — l'unico passo che ogni browser fa bene — e il risultato
  è lo stesso dappertutto.

- **E un legame buono non si butta più perché i punti stanno in una fascia.**
  Il controllo sulla dispersione misurava il raggio della macchia di punti: una
  fascia stesa su metà della larghezza ma alta un decimo dava un raggio piccolo
  e veniva bocciata. Ma è proprio la forma che ha una foto di panorama, dove il
  cielo e l'acqua non hanno spigoli e tutto quello a cui aggrapparsi sta nella
  striscia della riva. Su cinque scatti veri quella coppia stava a 0,074 contro
  una soglia di 0,080: passava o no secondo il browser. Adesso si chiedono le
  due cose che servono davvero — che i punti ARRIVINO da una parte all'altra in
  almeno un verso, e che non siano una riga — e i casi che devono restare
  rifiutati lo restano, perché a fermarli erano già altri due controlli.

## 1.55.0 — La panoramica si fa anche con le foto del rullino, e si mettono in fila da sole

- **«Rullino» adesso si vede.** La panoramica da foto già scattate si poteva
  già fare, ma il pulsante compariva SOLO se la fotocamera non si apriva: un
  ripiego nascosto dentro un messaggio d'errore. Se la fotocamera funzionava —
  cioè sempre — non c'era modo di arrivarci. Ora sta in chiaro nel mirino, in
  basso a sinistra, e la fotocamera continua ad aprirsi subito come prima:
  nessun passaggio in più per chi scatta sul momento.

- **Le foto prese dal rullino si rimettono in fila da sole.** Il telefono le
  consegna nell'ordine in cui le hai TOCCATE, non in quello in cui le hai
  fatte: basta sbagliare un tocco e la cucitura si rifiuta dicendo che la
  seconda non si aggancia alla prima — e da fuori non c'è modo di capire che
  il difetto era l'ordine. L'ora dello scatto è scritta dentro ogni foto, e
  per una panoramica l'ordine del tempo è l'ordine della fila.

- **Ma solo se ce l'hanno tutte.** Se anche una sola foto non porta l'ora, non
  si tocca niente: mescolare foto datate e foto senza data è il modo migliore
  per rompere una fila che era già giusta.

- Il lettore dell'etichetta EXIF è provato su file costruiti apposta, nei due
  versi di ordine dei byte e seguendo il rimando al secondo blocco — che è
  dove sta l'ora, ed è il punto in cui un lettore scritto a occhio sbaglia.

## 1.54.0 — Mezza foto di cielo non deve più far fallire la cucitura

- **La quota dei punti non si butta più.** Per non ammucchiare tutti gli
  spigoli sullo stesso mattone, l'inquadratura si divide a caselle e da ognuna
  se ne tengono pochi. Ma in una foto vera metà inquadratura è CIELO — o
  acqua, o asfalto — e lì di spigoli non ce n'è: la quota di quelle caselle
  andava persa, e il conto teneva la metà dei punti che gli erano stati
  chiesti. Adesso quello che avanza si ridistribuisce a giro fra le caselle
  che hanno qualcosa da mostrare.

- **Su una panoramica vera è la differenza fra cucire e non cucire.** Misurato
  su cinque scatti di montagna e lago, con il 55-62% di sovrapposizione — cioè
  scattati bene:

  | | punti tenuti | abbinamenti buoni della coppia più povera |
  |---|---|---|
  | prima | 1037 su 2000 | 30 |
  | adesso | 2000 su 2000 | 49 |

  Trenta è sul filo: sotto quella soglia il cucito si rifiuta, e bastava un
  decodificatore JPEG leggermente diverso per finirci sotto. Le altre coppie
  sono passate da 68 a 107, da 107 a 179, da 132 a 188. Quelle cinque foto
  adesso si cuciono: 5409×3697 px, giunzioni entro 1,2 px.

- **L'orientamento della foto non dipende più dal browser.** Un telefono
  tenuto in verticale non gira i pixel: li scrive orizzontali e mette
  un'etichetta «questa va girata di un quarto». Alcuni browser la applicano
  quando l'app apre la foto, altri no — e la stessa panoramica usciva dritta
  di qua e coricata di là, con le sfumature dei bordi sui lati sbagliati.
  Adesso l'etichetta la legge l'app, la confronta con quello che il browser ha
  effettivamente fatto, e raddrizza solo se serve.

## 1.53.0 — Panoramiche lunghe: fino a 24 scatti, e la sovrapposizione si controlla mentre si scatta

- **Il tetto passa da 8 a 24 scatti.** Il numero non veniva dalla geometria:
  veniva dalla memoria, perché si aprivano tutte le foto insieme e ci si
  restava dentro fino alla fine — con otto scatti da dodici megapixel sono già
  trecento megabyte, e il telefono chiude la scheda senza dire niente. Adesso
  si apre uno scatto per volta: entra, lascia la sua copia ridotta per la
  ricerca, e si richiude. Alla cucitura si riapre uno alla volta.

- **E la tela si allunga con la fila.** Con venti scatti su seimila pixel
  restavano trecento pixel di roba nuova per scatto, e su quelli non si misura
  niente: il lato massimo adesso cresce col numero di scatti.

- **SI PUÒ CAMMINARE davanti a una facciata piatta.** L'app diceva di girare
  sui piedi senza spostarsi, ed era una mezza verità: vale quando
  nell'inquadratura c'è roba vicina e roba lontana insieme. Davanti a un muro
  PIATTO lo spostamento laterale è esatto, e le omografie si rimettono
  d'accordo perfettamente. È il caso del capannone lungo ripreso da un cortile
  stretto, dove indietro non si può andare e girando sui piedi si finirebbe a
  inquadrare il muro di sbieco.

- **La sovrapposizione si misura appena scattato, non a cucitura finita.** È
  la cosa che conta di più, e la prova lo dice senza appello: dodici scatti
  sovrapposti a metà derivano di 41 px all'estremità, gli stessi dodici
  sovrapposti a due terzi di 10, a quattro quinti di meno di 2. Adesso dopo
  ogni scatto compare un avviso — «Buona sovrapposizione (72%)», «60%: stringi
  il passo», «40%: torna indietro di mezzo passo» — mentre si è ancora lì col
  telefono in mano, che è l'unico momento in cui si può rimediare.

- **Gli scatti si legano in rete, non più solo in catena.** Una catena non ha
  ridondanza: ogni anello si fida solo del precedente, e il piccolo errore del
  primo fa da leva su tutti quelli dopo — nella prova ogni anello sbagliava
  meno di mezzo pixel e la fila arrivava lo stesso a 41. Adesso, quando la
  sovrapposizione è larga, si aggancia anche lo scatto di DUE posti indietro:
  quel legame chiude un triangolo, e un triangolo non si deforma senza che
  qualcuno protesti. Poi tutte le omografie si rimettono d'accordo fra loro
  invece di accodarsi.

- **Ma un controvento si tiene solo se ha la presa larga**, ed è una cosa
  imparata sbagliando: i legami fra scatti lontani hanno l'errore di
  riproiezione più BASSO dei vicini — meno punti e più sparsi da accontentare —
  eppure coprono un quinto di fotogramma invece di metà, e pesati su
  quell'errore peggioravano la panoramica invece di raddrizzarla. Adesso
  contano per quanto fotogramma tengono, e sotto un terzo non entrano. Il
  tentativo stesso si fa solo dove può riuscire: abbinare due scatti è il
  conto più caro di tutto il cucito, e pagarlo per un legame che non c'è
  raddoppierebbe il tempo per niente.

## 1.52.0 — La stanza intera: tre pareti, il pavimento e il soffitto

- **Cinque piani nella stessa foto, e stanno insieme.** Fino a ieri il modello
  reggeva le pareti; appena si aggiungeva il pavimento andava fuori equilibrio
  — muri che si allungavano a dismisura, spigoli dove non c'erano, righe verdi
  che tagliavano la foto in diagonale. Adesso un bagno, un corridoio, un
  ripostiglio si quotano per intero: tre pareti più pavimento e soffitto.

- **Le pareti opposte non si confondono più.** Era il guaio grosso, ed era
  geometria, non distrazione: la parete di destra e quella di sinistra sono
  parallele e — se si sta più o meno in mezzo alla stanza, come si sta in un
  bagno — alla stessa distanza dall'obiettivo. Una piastrella di destra, letta
  con la prospettiva di sinistra, viene fuori con le misure ESATTE: il raggio
  che la tocca, prolungato oltre l'obiettivo, cade sulla parete di sinistra nel
  punto simmetrico, e la simmetria rispetto a un punto non cambia le lunghezze
  di niente. Nessuna misura di lunghezza potrà mai distinguerle. Quello che
  cambia è il VERSO: sul piano specchiato la forma gira al contrario. Adesso
  l'app guarda quel segno, e con quello le due pareti restano due. Lo stesso
  vale per pavimento e soffitto.

- **La forma nuova bussa, e la porta si guarda dalle due parti.** Per decidere
  se una forma quotata sta sulla stessa parete delle altre non si rifà più il
  conto con lei dentro: quattro angoli in più sono otto lati in più, e
  un'omografia ha otto gradi di libertà — con due sole forme il conto torna
  sempre, anche se le due forme stanno su due muri diversi. Adesso è il piano
  del gruppo com'è a doverla riconoscere, e lei a dover riconoscere il gruppo.

- **Le pareti arrivano da terra al soffitto.** Il riquadro verde non è più
  quel poco che tengono dentro le due finestre: col pavimento sotto e il
  soffitto sopra si estende fino a dove finisce il muro davvero, perché adesso
  c'è qualcosa che glielo dice. Nella prova su una stanza di 2400 × 2400 × 2500
  le tre pareti vengono alte 2509, 2524 e 2511 mm — meno dell'1% di scarto,
  ricavato dalle sole forme quotate. E dove finisce non si tira più a indovinare
  allungandosi lungo lo spigolo: quel tentativo serviva quando non c'era nessuno
  a dirlo, ed era proprio lui a far partire i muri.

- **Il vertice di giunzione si forma in tutti gli angoli della stanza.** Anche
  dove si incontrano in tre — parete di fondo, parete di sinistra e pavimento:
  una maniglia sola, condivisa, che si tira una volta per tutti.

- **Le righe degli spigoli si disegnano solo dove lo spigolo c'è.** Uno spigolo
  è una retta, e una retta non finisce mai: la riga fra il pavimento e la
  parete di sinistra continuava oltre l'angolo della stanza e andava a tagliare
  in due la parete di fondo. Con due pareti non si notava; in una stanza intera
  diventava una ragnatela. Adesso ogni riga si ferma dove i due riquadri si
  affacciano davvero, e la foto torna leggibile.

## 1.51.0 — Torna la proiezione in griglia, e adesso vale per ogni piano

- **«Proietta in griglia» è tornata, dentro la scheda della parete**: 1×1 ·
  3×3 · 5×5 · 7×7 · 9×9. Il piano si estende ATTORNO al riferimento tenendo la
  stessa identica prospettiva — la cella di partenza resta il metro di tutto —
  e la vista si allarga da sola sulla griglia intera.
- **Serve a due cose, tutte e due importanti.** Su un muro piastrellato o a
  corsi di mattoni si vede subito se le celle continuano a cadere sui giunti:
  se dopo tre file scappano, la prospettiva è sbagliata, e lo si vede a occhio
  senza misurare niente. E gli angoli del piano proiettato sono LONTANI dal
  riferimento, dove un grado di errore vale centimetri: tirandoli si aggiusta
  la prospettiva molto più fine che con i quattro angoli del riferimento,
  tutti vicini fra loro.
- **Prima si poteva fare solo dentro la procedura del «Riferimento auto»**, e
  solo prima di salvare il piano: da un piano già creato — a mano, o ricavato
  dalle forme — non ci si arrivava più. Adesso si proietta qualunque piano, in
  qualunque momento, e si torna a 1×1 quando si vuole.
- La proiezione non tocca la prospettiva: c'è una prova che misura le stesse
  due distanze prima e dopo, a 3×3, 5×5 e 7×7, e le vuole identiche.

## 1.50.0 — La parete si prende in mano, e da lì si fa tutto

- **Via il pulsante dal menu.** Toccando una parete sulla foto la si prende in
  mano, e sotto compaiono i due soli comandi che le servono: le sue
  **impostazioni** e il **cestino**. È dove uno li cerca — sull'oggetto — non
  in un menu.
- **La scheda della parete** ha il suo nome (con più muri è l'unico modo per
  capire di quale si parla), le sue misure reali — cioè la calibrazione, che
  da qui si corregge senza rifare il piano — e le suddivisioni della griglia
  di verifica. Con più pareti si passa dall'una all'altra con le frecce, senza
  doverle cercare sulla foto.
- **Si toglie UNA parete per volta.** Prima l'unico comando buttava tutti i
  piani insieme: con quattro muri in una foto, sbagliarne uno voleva dire
  rifarli tutti. Adesso se ne toglie uno e gli altri restano a misurare.
- **Accendere la griglia è entrare nell'ambiente del piano**: la prima parete
  è già in mano e i suoi comandi ci sono subito. Serve perché su un muro
  coperto di forme non ci sarebbe dove toccare per prenderlo — il tocco
  prenderebbe la forma, ed è giusto che lo faccia. Spegnendo la griglia si
  molla tutto.
- Corretto anche un difetto che avevo appena introdotto: il pulsante del
  gruppo «Scala e piano» prendeva l'icona del cestino, perché la voce-comando
  fingeva di essere lo strumento «seleziona».

## 1.49.4 — Il piano si toglie da dove si mette, e l'oscuramento si spiega

- **«Togli il piano» adesso è nel menu «Scala e piano».** C'era già un modo per
  rimuoverlo, ma stava sepolto nella scheda delle NOTE della foto: nessuno
  cerca lì il modo di togliere una prospettiva, e infatti non si trovava. Ora
  sta accanto ai comandi che il piano lo creano, e compare solo se un piano
  c'è. Stesso trattamento per «Togli la scala».
- **L'area sfumata era l'oscuramento automatico dei volti**, e l'app non lo
  diceva. È una funzione di privacy accesa di serie: cerca i volti nelle foto
  importate e li sfuma, e ogni tanto prende un abbaglio — in un bagno può
  scambiare per faccia un sanitario. Adesso, quando succede, lo scrive:
  «un'area è stata oscurata per privacy, toglila dall'editor col pulsante 👤».
  Vale per le foto importate e per le panoramiche.
- Il pulsante 👤 in alto (con il pallino verde quando ci sono aree oscurate)
  apre la modalità Volti: da lì i riquadri si tolgono e si aggiungono. Chi non
  vuole l'oscuramento automatico lo spegne in Impostazioni → Foto.

## 1.49.3 — Si aggancia molto più giù: dal 62% al 39% di sovrapposizione

- **«Lo scatto 3 non si aggancia al 2» era un limite mio, non un errore tuo.**
  Misurato al calare della sovrapposizione fra due scatti: si cuciva fino al
  62%, e sotto no. Al 51% l'app trovava un'omografia sbagliata di 8,8 px e la
  rifiutava (giustamente); al 39% sbagliava di 35 px.
- **La causa non era l'algoritmo: gli davo pochi punti.** Portando gli angoli
  cercati da 900 a 2000 e abbassando la soglia da 18 a 10, gli stessi due
  scatti al 51% passano a 2,8 px e al 39% a 4,4. Adesso si cuce **fino al 39%
  di sovrapposizione**, e al 25% si rifiuta ancora — perché lì l'omografia
  esce davvero sbagliata di dieci pixel, e cucire storto è peggio che non
  cucire.
- E non costa di più: l'abbinamento confronta tutti con tutti, ed è il conto
  più pesante del cucito. Lo facevo **due volte** — una per trovare il
  migliore di qua, una per quello di là. Adesso una volta sola, e i punti in
  più stanno nel tempo che c'era.
- **Una ricerca a due punti prima di quella a quattro.** RANSAC pesca a caso e
  spera che il campione sia tutto buono: con una coppia giusta su otto,
  pescarne quattro giuste capita una volta su diecimila. Pescarne due, una su
  settanta. Si comincia allora con una similitudine da due sole coppie, che
  serve solo a capire QUALI coppie sono buone, e sui superstiti si risolve
  l'omografia vera.
- **E si controlla che i punti d'accordo siano sparsi.** Venti punti tutti in
  un angolo si spiegano con mille omografie diverse: quella scelta è giusta lì
  e sbagliata dappertutto altrove, e l'errore di riproiezione — misurato su
  quei venti punti — resta piccolo e non lo dice.
- Quando una giunzione non si aggancia, adesso l'app dice anche cosa fare:
  scattare a metà strada fra i due e rimetterlo in fila.

## 1.49.2 — Il teleobiettivo dice il suo ingrandimento vero

- **«2×» era una bugia.** Sul 16 Pro il teleobiettivo è 5×, su altri modelli
  2× o 3×, e il sistema non lo dichiara. Scrivere un numero a caso è peggio
  che non scriverne nessuno: chi misura si fida dei numeri che l'app stampa.
- **Prima si chiede al telefono.** Alcuni dispositivi espongono
  l'ingrandimento fra le capacità della fotocamera: quando c'è, quello è, e
  non si chiede niente a nessuno.
- **Se il telefono non lo dice, lo chiede a te — una volta sola.** La prima
  volta che scegli il teleobiettivo compare una riga: «Quanto ingrandisce
  questo obiettivo?» con 2× · 2,5× · 3× · 5× · 10×. Un tocco, e da lì in poi
  la fila dice il numero giusto. C'è anche «Non lo so»: resta «Tele», che è
  vero.

## 1.49.1 — Un obiettivo per obiettivo, e la fotocamera si accende piano

- **Basta 1× ripetuti.** Il telefono non elenca le sue tre fotocamere: elenca
  anche quelle FINTE che le combinano — «posteriore», «posteriore doppia»,
  «posteriore tripla» — e sono tutte grandangolo. Prenderle per buone riempiva
  la fila di numeri identici e inutili: 0,5× 1× 1× 1× 1× 2×. Adesso si
  raggruppa per ruolo e di ogni ruolo resta una voce sola: **0,5× · 1× ·
  Tele**.
- **E per il 1× si prende l'obiettivo FISICO, non la fotocamera automatica.**
  La voce generica («Fotocamera posteriore») è la fotocamera virtuale che
  cambia obiettivo da sola secondo luce e distanza: in una panoramica
  cambierebbe focale fra uno scatto e l'altro senza dire niente, e i pezzi non
  avrebbero più la stessa scala.
- **Il teleobiettivo si chiama «Tele», non «2×».** Sul 16 Pro è 5×, su altri
  modelli 2× o 3×, e il sistema non lo dice: scriverci un numero sarebbe una
  bugia comoda.
- **La fotocamera si accende a definizione moderata e sale dopo.** Chiedere
  dodici megapixel nell'istante in cui la fotocamera si accende è il momento
  peggiore per farlo. Adesso si apre a 1920, e appena la preview è in piedi si
  chiede il massimo: la definizione finale resta scritta in basso.
- **E se la pagina riparte, l'ambiente si riapre da solo.** La prima volta che
  si concede il permesso, iOS può ricaricare la pagina — in un'app sulla
  schermata Home sembra un crash. Non si può impedire, ma adesso non costa il
  gesto: alla ripartenza la panoramica si riapre. Una volta sola, per non
  rischiare un ciclo.

## 1.49.0 — Scegli l'obiettivo, e sposta i lati del ritaglio

- **La fila degli obiettivi sul mirino**, come sull'app fotocamera del
  telefono: 0,5× · 1× · 2×. L'app chiede al sistema quali fotocamere
  posteriori ci sono, le riconosce dai nomi (ultra-grandangolo, grandangolo,
  teleobiettivo) e le mette in fila dalla più larga alla più stretta. Se il
  dispositivo ne espone una sola, la fila non compare: non ci sarebbe niente
  da scegliere.
- **L'obiettivo si sceglie PRIMA del primo scatto, e poi si blocca.** Mescolare
  un ultra-grandangolo e un teleobiettivo nella stessa panoramica si cucirebbe
  lo stesso — le due viste restano legate da un'omografia — ma un pezzo di
  foto verrebbe da un decimo dei pixel dell'altro, e in quel pezzo le misure
  varrebbero un decimo. Meglio impedirlo che spiegarlo dopo.
- **Nel ritaglio adesso ci sono due gesti diversi, e si vedono diversi.**
  I quattro **angoli** (tondi, blu) mettono la prospettiva: portali sugli
  spigoli del muro e quel muro lo vedi di fronte. I quattro **lati** (verdi,
  schiacciati nel verso in cui si muovono) non la toccano: allargano o
  stringono l'inquadratura.
- Un lato non si sposta trascinandone i due vertici: il quadrilatero è
  l'immagine di un rettangolo, il dito si legge NELLE COORDINATE di quel
  rettangolo, là si sposta il bordo e si torna indietro. Così il lato scivola
  **seguendo la fuga** — resta parallelo in prospettiva, non sullo schermo — e
  gli altri tre restano esattamente sulle rette di prima. C'è una prova che lo
  verifica anche sui punti di fuga: non si spostano di mezzo pixel.

## 1.48.1 — La fotocamera si chiede mentre il dito è ancora sul vetro

- **Su iPhone il permesso risultava negato senza che nessuno avesse chiesto
  niente.** Su iOS il permesso della fotocamera si può chiedere solo finché
  l'attivazione dell'utente è viva — cioè dentro il tocco. La mia richiesta
  partiva da un effetto di React, che gira DOPO che la schermata è stata
  disegnata: a quel punto l'attivazione è scaduta e il sistema rifiuta in
  silenzio. Adesso la richiesta parte dal tocco sul pulsante «Panoramica».
- **E se il permesso è già stato negato una volta, c'è come rimediare.** Il
  messaggio dice esattamente dove: su iPhone «aA» nella barra dell'indirizzo →
  Impostazioni sito web → Fotocamera → Consenti; e se l'app è sulla schermata
  Home, dove il permesso si chiede una volta sola, togliere l'icona e
  riaggiungerla. C'è anche il pulsante **Riprova**, che questa volta parte da
  un tocco vero.
- **Una via d'uscita che funziona comunque: «Dalla galleria».** Se la
  fotocamera non si apre — permesso negato, dispositivo senza fotocamera,
  fotocamera occupata da un'altra app — si scelgono gli scatti fatti con
  l'app fotocamera del telefono e la panoramica si fa lo stesso, con lo stesso
  ambiente di scelta e lo stesso ritaglio.
- Il messaggio distingue i casi: permesso negato, nessuna fotocamera,
  fotocamera occupata, connessione non sicura. Dire «non disponibile» e basta
  non aiuta nessuno.

## 1.48.0 — La panoramica si fa dalla fotocamera, e si ritaglia

- **Niente più galleria.** «Panoramica» apre la fotocamera dentro l'app: si
  scatta quello che serve, uno dietro l'altro, senza uscire e rientrare. Sotto
  il mirino compaiono le miniature di quello che hai già preso, e in basso è
  scritta la risoluzione con cui il telefono sta scattando.
- **Poi si sceglie cosa tenere.** Alla chiusura della fotocamera si vedono gli
  scatti in fila: si tocca quelli da escludere e si conferma. Gli scatti
  scartati non vengono salvati da nessuna parte — non sono mai entrati
  nell'archivio, quindi non c'è niente da cancellare dopo.
- **E alla fine si ritaglia e si raddrizza.** Sulla panoramica cucita
  compaiono quattro maniglie: portandole sugli spigoli del muro, quel muro
  viene visto di fronte; lasciandole dove sono è un semplice ritaglio. **Le
  misure restano valide in tutti e due i casi**, perché comporre un'omografia
  con un'altra dà ancora un'omografia: le righe dritte restano dritte e il
  piano prospettico continua a funzionare.
- Il ritaglio parte già dal **rettangolo più grande che sta dentro la parte
  coperta** dagli scatti, senza cunei di fondo. Trovarlo a occhio non basta:
  la prima versione stringeva «il lato messo peggio» e su una panoramica a
  farfalla finiva con una striscia di 44 px d'altezza. Adesso il rettangolo
  massimo si calcola esatto.
- E la parte coperta si sa per GEOMETRIA, non dal colore: riconoscere il fondo
  «perché è scuro» faceva passare per buco l'interno di una finestra o
  un'ombra sotto la gronda, e il ritaglio le evitava.

## 1.47.0 — Panoramiche da più scatti

- **Una vetrina lunga adesso ci sta in una foto sola.** «Panoramica» nel
  progetto: si scelgono da due a otto scatti in ordine, e l'app li rimette
  insieme. Il serramento resta grande sullo schermo, e le misure si prendono
  come sempre.
- **Il cucito è PIANO, non cilindrico, ed è la ragione per cui esiste.** La
  modalità panorama del telefono proietta su un cilindro: le righe dritte si
  incurvano, è bellissima da guardare e inutilizzabile per misurare, perché su
  un'immagine così non esiste nessuna prospettiva che riporti il muro in piano
  — e tutta la calibrazione dell'app si regge su quella. Qui invece ogni scatto
  viene riproiettato sul piano di uno di essi: il risultato è ancora l'immagine
  che avrebbe fatto una macchina fotografica sola, con un sensore più largo.
  Quote, piano prospettico, spigoli fra pareti, pannellizzazione: tutto
  funziona sulla panoramica come su una foto normale.
- **Come lavora.** Cerca gli angoli marcati in ogni scatto (FAST), li descrive
  con 256 confronti di luminosità girati secondo l'orientamento del punto,
  abbina quelli che si somigliano scartando gli abbinamenti dubbi, e trova a
  tentativi la prospettiva che ne mette d'accordo il maggior numero. Misurato
  su una facciata di prova: giunzioni entro **0,6 px** su una panoramica di
  2319×1287 da tre scatti, cucita in 15 secondi.
- **Le differenze di luce si fondono.** Il telefono cambia esposizione fra uno
  scatto e l'altro; i bordi che si toccano vengono sfumati, e il gradino
  sparisce (provato con 12% di differenza fra gli scatti).
- **Se non riesce, lo dice.** Due scatti che non si sovrappongono abbastanza
  non vengono cuciti a caso: l'app dice quale scatto non si aggancia. Un muro
  perfettamente ripetitivo — mattoni tutti uguali, senza grana — viene
  rifiutato invece di produrre una panoramica sfalsata di un mattone.
- **Va scattata girando sui piedi**, senza spostarsi di lato, con almeno un
  terzo di sovrapposizione: la scheda che si apre prima di scegliere gli scatti
  lo spiega, e spiega anche perché.

## 1.46.1 — Nella lente solo la croce, non la freccia

- **La misura che stai puntando non si disegna più dentro la lente.** La sua
  freccia finisce esattamente sotto il dito, cioè al centro della lente:
  proprio sul pixel che stai mirando. Si apriva la lente per vedere il punto e
  ci si trovava la punta della freccia. Vale sia quando si posa il secondo
  punto di una quota nuova, sia quando si ritocca l'estremo di una già fatta.
- Le altre annotazioni restano visibili nella lente: servono a capire dove si
  è, e non stanno sotto il dito.

## 1.46.0 — Calibra solo l'originale, non le misure richiamate

- **Le misure richiamate non calibrano più la prospettiva.** Una misura
  richiamata (A1.2, A1.3…) si porta dietro la FORMA dell'originale e viene
  posata dove serve il codice: su un'altra campata, più lontano, di sbieco.
  Quel quadrilatero non è più l'immagine di un rettangolo visto da lì, e
  darlo in pasto all'omografia vuol dire chiedere alla prospettiva di
  assecondare una forma che nella foto non esiste. Calibra l'ORIGINALE
  (A1.1), che è la misura presa sul posto con gli angoli puntati lì.
- Le copie «solo etichetta» non entravano già prima, perché non hanno quote
  proprie. Adesso cadono anche quelle che le quote se le portano dietro —
  dati vecchi, o due forme raggruppate dopo.
- **Se l'originale non sta in questa foto, di quella famiglia non calibra
  nessuno.** Meglio un riferimento in meno che uno sbagliato: le forme
  rilevate in questa foto continuano a calibrare come sempre.

## 1.45.0 — Adesso le pareti si uniscono davvero

- **Il vertice di giunzione non si formava quasi mai.** Due pareti si uniscono
  quando i loro riquadri hanno un angolo in COMUNE: allora la maniglia diventa
  verde e tirandola si muovono tutte e due. Ma non bastava che i due bordi
  cadessero sulla stessa riga: appoggiavano sullo spigolo per tratti diversi —
  le finestre delle due pareti non stanno quasi mai alla stessa quota — e i
  loro angoli finivano a decine di pixel l'uno dall'altro. Sembravano uniti,
  non lo erano: la maniglia tornava gialla appena si mollava il dito.
- **Adesso le due pareti si prendono lo stesso filo.** Al vero spigolo di un
  fabbricato i due muri cominciano e finiscono insieme, e l'aggancio fa così:
  il riquadro più corto si allunga fino a coprire lo stesso tratto di spigolo
  dell'altro. Misurato: gli angoli passano da 37–93 px di distanza a meno di
  mezzo pixel, su foto da 1600, 3024 e 4032 px e con riquadri fino a cinque
  volte uno dell'altro.
- **Il difetto peggiorava con la risoluzione.** La soglia con cui due angoli si
  considerano lo stesso punto è in pixel dell'immagine: su uno scatto da 4032
  px valeva un quarto di quello che vale su uno da 1600, e sulle foto vere non
  si univa mai niente. Le prove ora girano su tutti e tre i formati.
- L'allungamento è solo ESTENSIONE del riquadro: la prospettiva non cambia di
  un millesimo, e nessuna misura si sposta.

## 1.44.0 — La riga dello spigolo passa per il vertice di giunzione

- **Lo spigolo segue l'angolo che hai in mano.** Finora la riga era solo
  *ricavata* dalle due prospettive — l'unica dove i due muri misurano uguale —
  e tirando il vertice di giunzione se ne andava per conto suo: le due pareti
  si leggevano come separate proprio nel punto in cui sono unite. Adesso dove
  i riquadri si toccano c'è un angolo che è di tutte e due, e la riga ci passa
  sempre. Con due angoli in comune la riga è tutta loro; con uno solo la
  posizione è sua e l'inclinazione la dà il filo dei due lati che si affacciano
  lì. Misurato dopo un ritocco a mano di 30 px: prima una delle due pareti
  restava larga 88 px dalla riga, ora il distacco è 31 px e distribuito fra le
  due.
- **La riga non sparisce più.** Dopo un ritocco a mano deciso le due
  prospettive possono non avere più nessuna riga in comune, e lo spigolo
  spariva dallo schermo proprio mentre lo si stava spostando. Ora lo spigolo
  fra due pareti unite c'è sempre: la sua inclinazione la danno i riquadri.
- **L'aggancio, il taglio dei riquadri e l'assegnazione delle misure usano la
  stessa riga che si vede.** Una sola verità: quello che tagli, quello che
  misuri e quello che disegni non possono dire tre cose diverse.
- **Quando le prospettive non reggono più, la riga diventa arancione.** Il
  disaccordo si mostra invece di nasconderlo disegnando altrove. La soglia è il
  2% della diagonale della foto — la precisione dello spigolo ricavato,
  misurata: sotto quella è rumore del conto, e un avviso che suona sempre non
  serve a niente. Un ritocco fino a ~40 px su una foto da 1600×1000 resta
  verde; uno strappo che manda via le prospettive diventa arancione.

## 1.43.0 — Un mirino che non sparisce mai

- **La croce della lente prende il colore complementare di ciò che
  attraversa.** Finora era un filetto bianco con l'alone nero: leggibile quasi
  sempre, ma «quasi» non basta quando un pixel di lente sono millimetri veri
  sul serramento. Adesso il filetto legge, tratto per tratto, i pixel che sta
  coprendo — foto e annotazioni comprese — e per ognuno usa il complementare:
  tinta ruotata di 180°, luminosità dalla parte opposta. Sul bianco va scuro,
  sul nero va chiaro, sul rosso diventa ciano. Misurato su tutta la gamma dei
  colori, il contrasto peggiore resta 3,8:1 (la soglia per la grafica non
  testuale è 3:1); nella lente vera, sopra una banda rossa, 5,4:1.
- **Croce continua, senza cerchietto.** I due filetti si incrociano: il punto è
  esattamente dove si toccano, e non c'è più il vuoto centrale che obbligava a
  immaginare dove cadesse. I due bracci vengono campionati PRIMA che se ne
  disegni uno, altrimenti il verticale, all'incrocio, leggerebbe il colore del
  mirino stesso e proprio il pixel centrale uscirebbe sbagliato.
- **Il mirino si parametrizza** in Impostazioni → «Mirino di precisione»:
  colore (complementare o fisso), spessore del filetto, vuoto al centro,
  cerchietto, dimensione e ingrandimento della lente. Con un riquadro di prova
  a bande — bianco, grigio, nero e tinte sature — per vedere subito l'effetto
  senza uscire dalle impostazioni.
- **Si torna indietro con un pulsante.** «Torna al mirino classico» rimette
  esattamente il filetto di prima (bianco, alone, vuoto e cerchietto);
  «Ripristina il predefinito» rimette il nuovo.

## 1.42.0 — Non tutti gli incroci sono angoli

- **L'incrocio a T non taglia più il muro.** Un tramezzo che tocca la parete
  nel mezzo fa uno spigolo vero, ma la parete CONTINUA dall'altra parte: prima
  il riquadro veniva tagliato e agganciato là, e una delle finestre restava
  fuori. Adesso l'app guarda da che parte stanno le forme: se una parete ne ha
  di qua e di là, quella riga non è un confine — lo spigolo si vede lo stesso,
  ma non taglia, non aggancia e non decide più a chi appartiene una misura.
- **L'aggancio è un ritocco, non uno stiramento.** Se per arrivare allo
  spigolo il bordo dovesse fare più di mezzo riquadro, le due pareti non si
  toccano in questa foto — una sta dietro l'altra, o l'angolo cade lontano — e
  si lascia perdere. E un aggancio non può mai portare fuori dal riquadro una
  forma della sua parete.
- **Le pareti di scorcio non scappano più dall'inquadratura.** Un muro ripreso
  quasi di taglio ha l'orizzonte a due passi dalle sue forme: allargare il
  riquadro di un quarto poteva portarne gli angoli a migliaia di pixel, e sullo
  schermo si vedevano righe verdi che scappavano da tutte le parti. Ora il
  riquadro resta nei paraggi delle forme da cui nasce.

## 1.41.0 — Le pareti unite, e il vertice di giunzione

- **Lo spigolo è verde**, come le pareti a cui appartiene: stessa famiglia di
  segni, una riga più marcata della griglia.
- **Le pareti nascono unite.** Il riquadro dell'una finisce dove comincia
  quello dell'altra, sulla riga dello spigolo: niente più bordi che si
  scavalcano, e le due griglie si toccano dove si tocca il fabbricato.
  L'aggancio ritocca solo l'ESTENSIONE del riquadro — la prospettiva non
  cambia di un millesimo — e vale sempre: alla nascita, quando il piano si
  rifà da solo, e dopo ogni aggiustata a mano.
- **Il vertice di giunzione si tira in due.** Sull'angolo del fabbricato le
  due pareti hanno lo stesso vertice, e adesso è una maniglia sola — verde e
  più grande delle altre. Tirandola si muovono tutte e due le prospettive
  insieme: l'angolo resta l'angolo, e le pareti non si staccano.

## 1.40.0 — Il piano segue le forme

- **Acceso il piano, comandano le forme.** Correggi la misura di una finestra
  o sposti l'angolo di un rettangolo quotato, e la prospettiva si rifà da
  sola: con lei tutte le misure calcolate. Non c'è più niente da ridare a
  mano — il piano è figlio di quelle forme, e le segue.
- Cambia **solo la parete che c'entra**: correggere una finestra del fronte
  non tocca il fianco.
- **Il riquadro verde resta dov'è**, anche se l'hai allargato tirando un lato:
  cambia la prospettiva, non fin dove arriva la griglia.
- **Una prospettiva aggiustata a mano non si tocca più.** Se hai spostato un
  vertice guardando la foto, quella correzione vale più del conto: da lì in
  poi il piano non si ricalcola da solo. Per rifarlo dalle forme basta ridare
  «Piano dalle forme».
- Quotando due forme su un muro che prima non c'era, **la sua parete compare
  da sé**. E un piano calibrato a mano, che di forme non ne ha, resta com'è.
- Il ricalcolo aspetta mezzo secondo di quiete: mentre trascini un angolo
  arrivano venti modifiche al secondo, e rifare i conti venti volte non
  servirebbe a niente.

## 1.39.0 — Il riquadro del piano si tira e si aggiusta

- **Ogni parete si disegna a casa sua.** Con più muri nella stessa foto i
  riquadri verdi si accavallavano oltre lo spigolo, e si vedevano due griglie
  sovrapposte su un muro solo. Ora ognuna si ferma allo spigolo: quello che
  vedi su un muro è la prospettiva di quel muro, e basta.
- **Tirando un LATO si allarga il riquadro, la prospettiva non si tocca.** Le
  maniglie quadrate verdi a metà di ogni lato servono a coprire più parete —
  per portare la griglia fin dove serve guardarla — e le misure restano
  identiche al millesimo: sotto, il riquadro cresce nelle coordinate del muro
  e torna sulla foto con la stessa identica omografia.
- **Spostando un VERTICE si aggiusta la prospettiva.** Le maniglie tonde gialle
  agli angoli sono la regolazione fine: si guarda la griglia e la si fa
  combaciare con quello che si vede — i corsi dei pannelli, il filo dei
  serramenti — finché il piano non dice il vero.
- **Le forme del sopralluogo non si muovono mai.** Aggiustare il piano cambia
  soltanto le misure CALCOLATE; le quote scritte a mano restano quelle, e
  nessun disegno si deforma.
- Con più pareti, si prende in mano quella che serve toccandola: le maniglie
  si spostano lì. Il riquadro completo della parete in mano resta tratteggiato
  anche oltre lo spigolo, così si vede fin dove arriva.

## 1.38.0 — Facciate a più svolte

- **Tre, quattro, cinque pareti nella stessa foto.** Un capannone coi
  risvolti, un terrazzo a tre lati, una casa a fisarmonica: le forme quotate
  si dividono da sole in tante pareti quanti sono i muri, ognuna con le sue
  finestre, e ogni misura ritrova il muro suo — anche presa a venti
  centimetri da una svolta.
- **Niente spigoli inventati.** Due muri che non si toccano si incrociano
  comunque, in geometria: il primo e il terzo di una facciata a zig-zag hanno
  una retta d'intersezione, che però non è uno spigolo che si vede. Prima
  veniva disegnata in mezzo alla foto; adesso l'app guarda se fra le due
  pareti ne cade in mezzo un'altra, e in quel caso lascia perdere. Restano le
  svolte vere, una per ogni angolo inquadrato.
- Due muri **paralleli** — quelli alterni di una fisarmonica — non fanno
  spigolo e nessuna riga compare. Una svolta che cade **fuori dall'inquadratura**
  non si disegna: là comanda di nuovo la parete più vicina.
- Il conto è anche più svelto, perché le coppie che non si toccano non
  vengono nemmeno calcolate: cinque pareti si sistemano in una ventina di
  millisecondi, e il risultato resta in memoria finché non si ricalibra.

## 1.37.0 — Lo spigolo fra due pareti

- **Si vede dove finisce un muro e comincia l'altro.** Con più pareti sulla
  stessa foto compare lo *spigolo*: la riga bianca dove le due prospettive si
  incontrano. Non è disegnata a occhio — si ricava dalle due pareti, perché
  un punto dello spigolo appartiene a tutte e due e lì, e solo lì, le due
  prospettive misurano la stessa cosa. L'app cerca proprio quella riga.
- **E lo spigolo comanda.** Vicino all'angolo «la parete con la forma più
  vicina» è un lancio di moneta: una quota presa venticinque centimetri oltre
  lo spigolo poteva finire sull'altro muro. Adesso decide lo spigolo, ed è la
  stessa riga che vedi disegnata — quello che guardi è quello che l'app usa.
- Il conto si fa dentro l'immagine, dove le prospettive valgono: mezzo pixel
  di errore nel puntare gli angoli sposta lo spigolo di una trentina di pixel
  su un'immagine da milleduecento, il 2%. Due pareti parallele — che spigolo
  non ne fanno — non producono nessuna riga: l'app se ne accorge e non
  inventa niente.
- Con tre pareti gli spigoli sono tre, uno per ogni coppia che si incontra.

## 1.36.0 — Due pareti, due piani

- **Una foto di tre quarti inquadra due muri.** Il box di cantiere ripreso
  d'angolo ha le finestre del fianco e quelle del fronte nella stessa foto:
  sono due piani, e una prospettiva sola non può descriverli entrambi. Messe
  tutte nello stesso conto ne usciva una griglia che attraversava lo spigolo e
  non era giusta da nessuna delle due parti.
- Ora «Piano dalle forme» **riconosce da sé le pareti**: parte dalla forma più
  grande, aggiunge quelle che reggono la stessa prospettiva e chiude il gruppo
  quando nessun'altra ci sta più. La scheda le elenca — «A1 A2 A3 · 3 forme ·
  3,7 mm», «A4 A5 · 2 forme · 1,3 mm» — e le applichi tutte insieme o solo
  quelle che vuoi.
- **La foto tiene più piani insieme.** Ogni misura usa la parete più vicina:
  una quota presa sul fianco legge il fianco, una presa sul fronte legge il
  fronte, anche a due dita dallo spigolo. La griglia di verifica si disegna su
  ciascuna, e si vede subito dove finisce una parete e comincia l'altra.
- Il confronto con la calibrazione di prima usa la stessa regola, forma per
  forma: se la foto era già calibrata a due pareti, la scheda non dice più che
  il piano di adesso è pessimo solo perché stava misurando il fianco col piano
  del fronte.
- Le foto con un piano solo non cambiano di una virgola: è lo stesso piano di
  sempre, che vale su tutta la foto.

## 1.35.0 — Il piano ricavato da tutte le forme quotate

- **Le misure dimenticate si prendono dopo, sulla foto.** Ogni quadrilatero
  che quoti È già un riferimento prospettico: quattro angoli puntati e le
  misure vere prese sul posto. Finora ne serviva uno solo, scelto apposta, e
  la precisione del piano era quella di quell'unico riquadro — piccolo o in
  un angolo, sbagliava dappertutto.
- Nuovo comando in **Quotature → Scala e piano → «Piano dalle forme»**: prende
  TUTTE le forme quotate a mano e ne ricava un piano solo, che le mette
  d'accordo. Più sono sparse sulla foto, più il piano tiene anche dove non hai
  quotato niente: su una prova con cinque forme sparse su una parete di
  4 × 2,6 m, l'errore su una misura da un metro presa a caso è passato da
  **28 mm a 2,7 mm**.
- **Non cambia niente da solo.** Il comando calcola e apre una scheda che dice
  quante forme ha trovato, quanto sbaglia il piano che hai adesso, quanto
  sbaglia quello nuovo e su quale forma va peggio. Applicare è una tua scelta,
  e se il piano nuovo fosse peggiore te lo dice.
- Lo *scarto* mostrato è la differenza fra la misura che hai scritto su un
  lato e quella che il piano legge sullo stesso lato: qualche millimetro è
  normale, ma una forma che sballa da sola quasi sempre ha una quota sbagliata
  — così la scheda serve anche a trovare gli errori di battitura del rilievo.
- Le forme quotate DAL piano restano fuori dal conto: una misura calcolata non
  può correggere la calibrazione che l'ha prodotta.

## 1.34.0 — Le abbondanze a vista sulla foto

- **Un interruttore per vedere il pezzo da tagliare.** L'abbondanza è scritta
  nei lati e non si vedeva da nessuna parte: la foto diceva la misura a vista
  e basta. In *Opzioni → Abbondanze a vista* ora c'è **Mostra / Nascondi**: da
  acceso, ogni forma abbondata porta il contorno verde tratteggiato del pezzo
  che esce dalla macchina — lo stesso segno dell'ambiente di pannellizzazione,
  così il linguaggio è uno solo.
- L'interruttore sta **sulla foto**, non sull'app: puoi tenerlo acceso dove
  serve e spento dove no. E comanda anche il **PDF** e le immagini condivise:
  quello che vedi è quello che stampi.
- Segue la forma vera, non il riquadro: su una finestra sotto falda
  l'abbondanza corre parallela all'obliquo; su un cerchio col margine diventa
  un cerchio più grande; su un triangolo o un pezzo a cinque lati ogni lato si
  sposta di quanto dice la sua quota.

## 1.33.1 — I teli arrivano al taglio con la loro forma

- **Il telo di una falda non è più un rettangolo nel nesting.** Portando il
  sopralluogo nel piano di taglio, una forma divisa in teli entrava come i
  suoi teli — giusto — ma ognuno **senza la sua sagoma**: nel disegno del
  nesting si vedeva il rettangolo d'ingombro, e il file di taglio seguiva
  quello. Adesso ogni telo porta con sé la forma che ha (`1525×2000|3016.7`),
  si incastra con gli altri e si taglia com'è.
- Vale per il piano creato dal sopralluogo e per quello allegato al report.
  I **piani già salvati** non cambiano da soli: rifai «Crea piano di taglio»
  dal sopralluogo, oppure scegli la forma nella riga del pezzo.

## 1.33.0 — La falda si divide come una falda

- **Basta col rettangolo in prospettiva.** Aprendo «Dividi in teli» su una
  finestra sotto falda, l'ambiente disegnava un RETTANGOLO deformato dalla
  prospettiva: l'obliquo si vedeva solo perché era il contorno della foto, ma
  il modello sotto era sempre un rettangolo. La giunzione finiva così a un
  terzo della base invece che a metà, e i teli erano riquadri.
- Ora l'ambiente parte dai **quattro angoli veri del vetro**: la giunzione
  cade dove dicono i centimetri, la linea gialla si ferma sulla falda invece
  di sparare sopra il tetto, e il contorno verde di ogni telo è il trapezio
  che esce dalla macchina, abbondanze comprese.
- Sotto «Pezzi da tagliare» un telo obliquo porta **due misure di traverso**,
  una per capo — `167,5 × 212 | 323,7` — perché è così che si scrive sul telo
  prima di posarlo. Sono gli stessi numeri della distinta di taglio: quello
  che si guarda e quello che si taglia sono lo stesso pezzo.
- Stessa correzione **sulla foto del sopralluogo** e nel PDF: le giunzioni
  verdi, i lembi di sormonto e i codici dei teli seguivano il rettangolo
  d'ingombro, adesso seguono la sagoma.
- Sotto, una sola regola per tutti: la forma di un quadrilatero — falda,
  trapezio isoscele, finestra fuori squadro — si legge in un posto solo, e da
  lì passano il disegno, l'ambiente dei teli e il piano di taglio.

## 1.32.0 — La misura speculare

- **Due finestre affacciate, un rilievo solo.** Sotto il colmo di un tetto le
  finestre vanno a coppie: stesse misure, falda che sale da una parte e
  dall'altra. Ora si richiama la misura come sempre, si tocca la copia e
  compare **⇋ Specula**: il codice prende il segno `%` (B1.1 la dritta, B1.2%
  la gemella) e nel piano di taglio nasce un **pezzo a sé**, con la falda
  dall'altra parte.
- Non è la stessa cosa che girarlo: un trapezio rettangolo ruotato di mezzo
  giro ha la falda sempre dallo stesso lato. Montare uno al posto dell'altro
  vuol dire buttarlo, ed è per questo che in distinta sono due voci separate —
  due dritte e una specchiata fanno «2 +1», non «3».
- Vale per tutte le forme che ne hanno bisogno: la falda scambia le due
  altezze, il triangolo storto e il quadrilatero fuori squadro si specchiano
  sui vertici. Rettangolo, cerchio, rombo e trapezio isoscele sono simmetrici
  e restano quello che sono.
- Se la forma è divisa in **teli**, si specchiano anche quelli: il primo
  diventa l'ultimo e ognuno prende la sua forma ribaltata, così i codici a/b/c
  seguono il verso in cui si posa.
- Il pulsante compare solo sulle copie richiamate: l'originale è la misura, e
  ribaltare lui vorrebbe dire ribaltare tutta la famiglia.

## 1.31.0 — Pannellizzare la finestra sotto falda

- **I teli seguono la falda.** La pannellizzazione divideva sempre in teli
  RETTANGOLARI, anche quando l'elemento non lo era: su una finestra sotto
  falda ogni telo veniva alto quanto il punto più alto, quindi si buttava il
  triangolo che avanza e in posa il telo non copriva dove serviva. Ora ogni
  telo è ritagliato dalla sagoma vera — il pezzo di trapezio compreso fra le
  sue due giunzioni — e arriva nel piano di taglio come trapezio rettangolo
  con le SUE due altezze.
- Le giunzioni non cambiano: restano posizioni sull'asse, decise sul vetro
  nell'editor come prima. Cambia solo la forma che se ne ricava.
- Vale anche per la fascia orizzontale e per il quadrilatero fuori squadro:
  il telo è sempre il ritaglio della sagoma, e quando non è un trapezio
  rettangolo viaggia coi suoi vertici.
- **Correzione:** un rettangolo quotato su tutti e quattro i lati era
  diventato un quadrilatero storto, preso dalla pendenza del disegno. Lati
  opposti uguali a due a due vuol dire parallelogramma, e senza una diagonale
  non c'è modo di sapere se è dritto o storto: resta rettangolo, come ha
  sempre fatto l'app. Con la diagonale quotata invece la forma è determinata
  e si segue.

## 1.30.1 — Le etichette non escono più dal pezzo

- Sul quadrilatero storto il nome usciva dalla sagoma. Spostare la scritta sul
  baricentro non bastava: lo SPAZIO dichiarato era ancora quello del riquadro
  d'ingombro, e su un pezzo sbieco il riquadro è molto più grande del pezzo —
  la scritta girata veniva lunga quanto il riquadro e sbordava.
- Ora si calcola il **riquadro più grande che sta davvero dentro** la sagoma,
  centrato sul baricentro: per un poligono convesso ogni lato è un semipiano,
  e un rettangolo ci sta tutto se ci sta il suo angolo peggiore. Chi impagina
  riceve una misura di cui può fidarsi nei due versi, dritto e girato, in
  pagina come nel PDF e nel file per la macchina.
- Verificato sul disegno vero, non a occhio: ventitré etichette, nessuna fuori
  dal proprio pezzo.

## 1.30.0 — Il quadrilatero storto

- **La finestra fuori squadro non è più un rettangolo.** Un quadrilatero con
  tutti e quattro i lati quotati — nessuna coppia uguale, quindi né rettangolo
  né trapezio — entrava nel piano di taglio col suo rettangolo d'ingombro, di
  cui NESSUN lato corrispondeva a una misura presa sul posto. Ora entra con la
  sua forma: si nesta, si disegna e si taglia per quello che è, e l'etichetta
  dice i suoi quattro lati.
- **Come si ricostruisce, e cosa è misurato.** Quattro lati non bastano a
  determinare un quadrilatero: tenendoli tutti uguali la figura si deforma
  come un telaio snodato. Serve un quinto numero, la diagonale. Se una
  diagonale è quotata la forma è **esatta** (due triangoli per tre lati
  ciascuno); se non c'è, la diagonale si prende dal quadrilatero **disegnato**
  sulla foto, riportato in scala sui lati misurati. I quattro lati restano
  quelli presi sul posto — il pezzo tagliato ha le misure giuste — e a essere
  stimata è solo la pendenza della figura, la stessa cosa che l'app già ricava
  dal disegno quando una quota manca. Per averla esatta basta quotare anche
  una diagonale.
- Un quadrilatero **concavo** resta un rettangolo d'ingombro: la griglia del
  motore conta su forme convesse, e forzarla sarebbe un errore silenzioso.
- Nella lista il quadrilatero mostra il suo ingombro e non si modifica a mano
  (quattro lati non stanno in tre caselle) e non si può nemmeno sceglierlo dal
  menù delle forme: arriva dal rilievo, che è l'unico posto dove quei numeri
  esistono.
- **Il tocco torna a girare la sola copia toccata.** Il verso comune a tutta
  la famiglia lo cerca già il motore da solo, quindi il tocco serve a
  correggere il singolo pezzo, non a rifare il pacco.

## 1.29.0 — Il verso delle famiglie, scelto a catena

- **Chi pesa di più detta la disposizione.** Sulla lista di prova del cantiere
  — dieci copie di rettangolo, cerchio, trapezio, triangolo e rombo su bobina
  da 152 — girare i pezzi a mano batteva il calcolo di quasi il 5%. Il motivo:
  il pacco buono vuole i trapezi per lungo **e** i rombi appoggiati, decisi
  INSIEME, e provare una famiglia alla volta non lo trova. Ora il motore fissa
  il verso della famiglia che occupa più materiale, poi — tenendo quello fermo
  — il verso della seconda: otto pacchi invece dei sedici che servirebbero a
  provarle tutte, e la combinazione si trova lo stesso. È lo stesso ragionamento
  che si fa a mano: prima si sistema il pezzo grosso, poi il successivo.
- Fra gli appoggi si provano **tutti quelli che pareggiano** col più stretto:
  un rombo ne ha quattro con lo stesso identico riquadro, e quale impacchetti
  meglio non si sa guardando il pezzo. Su questa lista fra il primo e il
  migliore ballava mezzo metro di bobina, deciso da un pareggio rotto a caso.
- Quanto vale: la lista del cantiere passa da **11,89 a 11,20 m** (resa 79,3 →
  84,1%), il misto da 7,37 a **7,01 m**. Nessuna lista del banco peggiora, e
  ora nessuna rotazione a mano batte più il calcolo su quella lista.

## 1.28.0 — Un tocco gira tutte le copie

- **Il tocco gira la famiglia, non la singola copia.** Due rombi appoggiati sul
  lato tassellano solo se restano PARALLELI: girarne uno alla volta vuol dire
  passare per dieci disposizioni peggiori prima di arrivare a quella buona, e
  con dieci copie sono dieci tocchi per una cosa sola. Ora un tocco su un pezzo
  porta tutte le sue copie al verso successivo, e il giro completo le rimette
  tutte in automatico.
- Provata e **scartata perché non paga**: una passata «mista», con l'appoggio
  unico dato solo ai pezzi a cui conviene (i rombi sì, i triangoli no) e gli
  altri liberi. Sulle tredici liste del banco guadagna **zero** e costa il 20%
  di tempo in più. Il criterio per riconoscere quei pezzi (quanto riempiono il
  proprio riquadro appoggiati contro in piedi) funzionava; è la passata in più
  che non serviva, perché quella parallela già li copre.

## 1.27.0 — I rombi tassellano

- **Il difetto che teneva fermi gli incastri.** Il controllo «il pezzo deve
  starci dentro» era calcolato sull'ingombro NON ruotato: per un rombo
  appoggiato su un lato usava la larghezza del diamante (754) invece di quella
  vera (591). Risultato: il pezzo dopo non poteva mai arrivare accanto al
  primo, e l'incastro che si vede a occhio non nasceva. Adesso l'ingombro si
  prende sul pezzo davvero ruotato.
- **Copie parallele.** Un rombo appoggiato su un lato è un parallelogramma:
  affiancato a sé stesso tassella senza buchi, ma solo se le copie restano
  parallele — basta che la scansione ne giri una di novanta gradi e l'incastro
  salta. C'è quindi una passata in cui ogni pezzo ha UN solo appoggio, quello
  col riquadro più stretto, più il suo mezzo giro (che serve ai trapezi per
  accoppiarsi testa-coda). Come sempre si tiene il pacco migliore.
- Quanto vale, misurato: dieci rombi su bobina da 122 passano da **3,24 a
  2,38 m** (resa 57 → 78%); dodici falde piccole da **3,71 a 3,18 m** (69 →
  80,5%); la lista di cantiere con rombi, trapezi e rettangoli da **6,37 a
  5,63 m**. Sulle dodici liste del banco la perdita media scende dal 28,8 al
  **26,7%**, e nessuna lista peggiora.

## 1.26.0 — Girare i pezzi: angoli veri e un tocco

- **Non solo quarti di giro.** I quarti sono un'ipotesi da rettangoli: un
  rombo o un triangolo storto, girati a mano, si appoggiano su un LORO LATO,
  ed è così che due pezzi combaciano lungo il fianco. Ora il motore calcola
  proprio quegli angoli — per ogni lato del pezzo, la rotazione che lo porta
  in basso — e fa un pacco intero a quarti e uno intero ad angoli obliqui,
  tenendo il migliore. Quattro rombi 754×597 passano da 1,64 a **1,51 m** di
  lastra, cinque falde con tre fasce da 4,63 a **4,26 m** di bobina.
  (Gli angoli non si possono mescolare agli altri dentro lo stesso pacco:
  provati tutti insieme peggiorano di tre punti, perché il primo pezzo si
  affeziona a un verso storto e il resto si arrangia.)
- **Un tocco sul pezzo lo gira.** Niente pulsante: si tocca il pezzo nel
  disegno e passa al verso successivo fra quelli sensati — per un rettangolo
  il mezzo giro, per una sagoma i suoi appoggi di lato. Finito il giro il
  vincolo si toglie da solo e il pezzo torna a farsi mettere dal calcolo. Con
  la venatura resta bloccato: lì comanda la fibra.
- Due angoli che danno lo stesso pezzo appoggiato non contano due volte: un
  rombo ha sei versi veri, non dodici, e un quadrato uno solo. Meno tocchi a
  vuoto e meno lavoro per il motore.
- **Le etichette stanno nel pezzo.** Erano piazzate al centro del riquadro
  d'ingombro: sul triangolo finivano nella metà vuota, sopra il pezzo accanto.
  Ora vanno sul baricentro della sagoma, larghe quanto il pezzo è largo a
  quell'altezza — in pagina, nel PDF e nel file per la macchina.

## 1.25.0 — La resa, misurata

- **I pezzi lunghi entrano per primi.** Con la scansione dal basso chi arriva
  prima si prende il fondo, e una fascia arrivata tardi non trova più dove
  stendersi. Ordinando dal lato più lungo invece che per area: misurato su
  undici liste di cantiere non perde mai, e sulla lista che aveva fatto venire
  fuori il problema dei triangoli accorcia il rotolo di **16 cm**. Costa uguale.
- **Rete di sicurezza sulla resa.** Le stesse undici liste sono diventate un
  test con la resa minima da non scendere: d'ora in poi una modifica al motore
  che spreca materiale fa fallire la build, anche se non rompe niente altro.
  Un test di correttezza non se ne sarebbe accorto — mezzo metro di rotolo in
  più non è un errore, è solo pellicola buttata.
- Provate e **scartate perché non pagano**, misurate alla mano: più ordini di
  inserimento (+0,7 punti per il triplo del tempo), griglia quattro volte più
  fine (+0,4 per otto volte il tempo), rotazioni intermedie a 45° (peggiora di
  3 punti: il greedy si affeziona a un verso storto e rovina il pacco) e una
  passata di compattazione (guadagno zero — la scansione aveva già messo tutti
  nel punto più basso raggiungibile).

## 1.24.0 — Il triangolo dei tre lati

- **Il triangolo non è più un rettangolo.** Un triangolo quotato sui suoi tre
  lati diventa una sagoma vera anche quando è storto: prima serviva che fosse
  isoscele, e uno qualunque finiva nel piano di taglio come rettangolo
  d'ingombro, buttando via metà del materiale sotto l'ipotenusa. Tre lati
  misurati sono già la forma — non c'è niente da inventare. Su una lista di
  prova (2 rettangoli, 2 rombi, 6 triangoli su bobina da 122) il rotolo
  consumato passa da **5,24 m a 3,37 m**, la resa dal 56% al 66%.
- Nella lista c'è la forma **«Triangolo (3 lati)»** con i tre campi Lato A / B
  / C; l'incolla da testo capisce `triangolo 800/700/500`. Tre numeri che non
  chiudono un triangolo non diventano un pezzo: la riga resta in vista fra
  quelle ignorate, o il pezzo fra quelli con misure incomplete.
- **Il giro di partenza.** Due triangoli storti uguali si incastrano lungo il
  fianco obliquo solo se il primo è già girato di mezzo giro, e il primo non
  poteva saperlo. Ora il pacco si rifà anche partendo da 180° e si tiene il
  migliore (solo quando in lista c'è una forma che gira davvero).
- Un pezzo largo **esattamente quanto l'utile** — una fascia a tutta bobina —
  non viene più dichiarato «non entra» per un arrotondamento della griglia.
- Sul rotolo un pezzo **impossibile** (più largo del rotolo, o col verso
  bloccato) non si porta più dietro pezzi che entravano benissimo.

## 1.23.0 — Nesting a forma reale

- I pezzi del piano di taglio possono avere una **forma vera**: rettangolo,
  cerchio (Ø), triangolo isoscele, rombo, trapezio isoscele (B/b×h) e
  **trapezio rettangolo** (base + altezza sinistra + altezza destra — la
  finestra sotto falda).
- Quando nella lista c'è almeno una sagoma, il calcolo passa a un **motore a
  griglia conservativo**: le forme si incastrano davvero (4 finestre sotto
  falda 600×400×800 entrano tutte su una lastra 1300×1250, dove a rettangoli
  ce ne stavano 2), la distanza minima fra i pezzi resta la lama, e la resa è
  calcolata sull'area geometrica vera. Le liste di soli rettangoli continuano
  a usare il motore di sempre.
- In ogni riga della lista c'è un **selettore di forma**, con i campi che
  cambiano di conseguenza (un solo Ø per il cerchio, tre misure per i
  trapezi). I pezzi con misure incomplete **non spariscono**: un avviso dice
  quanti sono stati esclusi dal calcolo.
- Le sagome arrivano da sole **dal sopralluogo**: un quadrilatero quotato con
  base e due altezze laterali diverse diventa un trapezio rettangolo nel piano
  di taglio (mai inventando la terza misura quando non è stata quotata).
- Anteprima, PDF e SVG per il plotter disegnano le sagome sui **vertici
  veri** (poligoni e cerchi), non sul rettangolo d'ingombro.
- «Incolla da testo» riconosce anche le forme: `cerchio Ø300`,
  `trapezio 500/300x200`, `base 1200, h sx 900, h dx 1400`, e le sezioni
  («Trapezi:») che valgono per le righe sotto.

## 1.22.0 — Quote corte

- Su una misura corta il numero si può portare **fuori dalle linee di
  estensione**, con la linea di quota che si prolunga fino a lui
  (comando «◀ Fuori · In mezzo · Fuori ▶»).

## 1.21.x — Pannellizzazione e condivisione

- **Pannellizzazione**: gli elementi troppo grandi per la bobina si dividono
  in teli con sormonto, disegnati in prospettiva sulla foto (codici A1.a,
  A1.b…). La divisione avviene sul vetro reale e le abbondanze, anche
  asimmetriche, finiscono nei teli di bordo. Nel piano di taglio vanno i teli,
  non l'elemento intero.
- La foto si può **condividere anche senza le quote** (i volti censurati
  restano censurati in entrambi i casi).
- Nei quadrilateri la **base è il lato in basso** e l'altezza quella laterale,
  sempre, con il comando «Scambia base e altezza» per i casi particolari.
- Le misure di un piano di taglio si possono **trasferire fra materiali**
  (bobine 91,5 / 122 / 152 cm) senza reinserirle.
- Pulsante **«Aggiorna all'ultima versione»** in Impostazioni.
