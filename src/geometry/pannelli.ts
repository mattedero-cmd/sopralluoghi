/**
 * PANNELLIZZAZIONE — un telo più grande del supporto, diviso in più pezzi.
 *
 * Una parete di 5 m non esiste in bobina: si taglia in teli affiancati che in
 * opera si sovrappongono di un paio di centimetri. Quel poco di sovrapposizione
 * è il SORMONTO, e non è un dettaglio: è materiale in più da tagliare, decide
 * dove cade la giunzione a vista e da che parte va il lembo che sta sopra.
 *
 * Il modello vive in un'unità sola — quella del pezzo o della forma quotata —
 * e non sa niente di millimetri, di foto o di bobine: sa dividere una lunghezza
 * in pannelli e dire quanto è largo ciascuno.
 *
 * Convenzioni:
 * - l'asse dice DOVE cade il taglio: «verticale» = giunzioni verticali, si
 *   divide la larghezza; «orizzontale» = giunzioni orizzontali, si divide
 *   l'altezza;
 * - SI DIVIDE IL VETRO, non il foglio. Le misure e le giunzioni sono quelle
 *   dell'elemento finito: una giunzione «al centro» deve cadere al centro di
 *   quello che si vede, non al centro del materiale;
 * - le abbondanze stanno ATTORNO al vetro e finiscono nei teli di bordo. Se
 *   sono asimmetriche — due centimetri ai lati e dieci sotto — i teli
 *   risultano di misure diverse, ed è giusto così: il vetro resta diviso
 *   dove serve;
 * - i giunti sono le linee di giunzione a vista, misurate dal LATO DI
 *   RIFERIMENTO (sinistra per l'asse verticale, alto per quello orizzontale);
 * - il sormonto si aggiunge attorno al giunto secondo il verso.
 */

import {
  fasciaDiPoligono,
  formaDi,
  ingombroForma,
  misureDelRitaglio,
  contornoSagoma,
  type MisureForma
} from './sagome';

/** dove cadono le linee di giunzione */
export type AssePannelli = 'verticale' | 'orizzontale';

/**
 * Da che parte va il lembo di sormonto rispetto alla linea di giunzione.
 *
 * «avanti»: sormonta il pannello che viene dopo — il suo lembo torna indietro
 * a coprire quello prima. «indietro»: il contrario. «centro»: metà per uno.
 * In opera decide quale telo si vede sopra: si sceglie quasi sempre in base
 * alla luce che entra dalla finestra, perché il bordo che sta sopra si nota.
 */
export type VersoSormonto = 'avanti' | 'indietro' | 'centro';

export interface Pannellizzazione {
  asse: AssePannelli;
  /** sovrapposizione fra due pannelli contigui, nell'unità della forma */
  sormonto: number;
  verso: VersoSormonto;
  /** linee di giunzione dal lato di riferimento, in ordine crescente */
  giunti: number[];
}

/** il sormonto che si usa quasi sempre: 1 cm, qui in millimetri */
export const SORMONTO_PREDEFINITO_MM = 10;

/**
 * Quanto deve restare largo un pannello perché abbia senso tagliarlo.
 *
 * Non può essere un numero fisso: «1» è un millimetro su un pezzo in mm e un
 * METRO su una parete misurata in metri, e in metri butterebbe via quasi tutte
 * le giunzioni. Si prende un millesimo del pezzo — mezzo centimetro su una
 * parete di cinque metri, comunque la si misuri.
 */
export function pannelloMinimo(totale: number): number {
  return Math.max(1e-9, Math.abs(totale) / 1000);
}

/**
 * Le abbondanze attorno al vetro, viste dall'asse di divisione.
 *
 * `inizio` e `fine` stanno ai due capi dell'asse e finiscono ciascuna nel suo
 * telo di bordo; quelle di traverso entrano invece nella misura di TUTTI i
 * teli, perché ogni telo arriva da un bordo all'altro.
 */
export interface AbbondanzeTelo {
  inizio: number;
  fine: number;
  trasversaleInizio: number;
  trasversaleFine: number;
}

export const SENZA_ABBONDANZE: AbbondanzeTelo = {
  inizio: 0,
  fine: 0,
  trasversaleInizio: 0,
  trasversaleFine: 0
};

export interface Pannello {
  /** progressivo dal lato di riferimento, da 1 */
  indice: number;
  /**
   * Bordi del MATERIALE lungo l'asse, nelle coordinate del vetro: sormonto e
   * abbondanze compresi. Il primo telo comincia in negativo quando c'è
   * un'abbondanza a sinistra (o in alto), perché il materiale sborda dal vetro.
   */
  inizio: number;
  fine: number;
  /** misura di taglio lungo l'asse di divisione */
  larghezza: number;
  /** misura di taglio nell'altro verso: uguale per tutti i teli */
  altezza: number;
  /** parte a vista, quella che resta scoperta una volta posato il vicino */
  vistaInizio: number;
  vistaFine: number;
}

/**
 * Di quanto un pannello sborda oltre le sue giunzioni, secondo il verso.
 *
 * `inizio` vale sulla giunzione che ha alle spalle, `fine` su quella davanti.
 * La somma fa sempre un sormonto: è la stessa sovrapposizione vista dai due
 * pannelli che la condividono.
 */
export function sbordo(p: Pick<Pannellizzazione, 'sormonto' | 'verso'>): {
  inizio: number;
  fine: number;
} {
  const s = Math.max(0, p.sormonto);
  if (p.verso === 'avanti') return { inizio: s, fine: 0 };
  if (p.verso === 'indietro') return { inizio: 0, fine: s };
  return { inizio: s / 2, fine: s / 2 };
}

/** i giunti buoni: dentro il pezzo, in ordine, senza pannelli inconsistenti */
export function giuntiValidi(giunti: number[], totale: number): number[] {
  const minimo = pannelloMinimo(totale);
  const puliti = giunti
    .filter((g) => Number.isFinite(g) && g >= minimo && g <= totale - minimo)
    .sort((a, b) => a - b);
  const tenuti: number[] = [];
  for (const g of puliti) {
    const precedente = tenuti[tenuti.length - 1];
    if (precedente === undefined || g - precedente >= minimo) tenuti.push(g);
  }
  return tenuti;
}

/**
 * I pannelli che escono da una pannellizzazione.
 *
 * `totale` e `trasversale` sono le misure DEL VETRO lungo e di traverso
 * all'asse; le abbondanze stanno attorno e si aggiungono ai teli di bordo.
 * Senza giunti validi torna un pannello solo: la forma intera, abbondanze
 * comprese.
 */
export function pannelliDi(
  totale: number,
  trasversale: number,
  p: Pannellizzazione,
  abbondanze: AbbondanzeTelo = SENZA_ABBONDANZE
): Pannello[] {
  const ab = abbondanze;
  // ogni telo va da un bordo all'altro: le abbondanze di traverso ci sono su
  // tutti, non solo sul primo e sull'ultimo
  const altezza = trasversale + ab.trasversaleInizio + ab.trasversaleFine;
  const tagli = giuntiValidi(p.giunti, totale);
  if (tagli.length === 0) {
    return [
      {
        indice: 1,
        inizio: ab.inizio === 0 ? 0 : -ab.inizio,
        fine: totale + ab.fine,
        larghezza: totale + ab.inizio + ab.fine,
        altezza,
        vistaInizio: 0,
        vistaFine: totale
      }
    ];
  }
  const sb = sbordo(p);
  const bordi = [0, ...tagli, totale];
  const pannelli: Pannello[] = [];
  for (let i = 0; i < bordi.length - 1; i++) {
    const primo = i === 0;
    const ultimo = i === bordi.length - 2;
    // ai capi del vetro non c'è niente da sormontare: c'è l'abbondanza
    const inizio = primo ? (ab.inizio === 0 ? 0 : -ab.inizio) : bordi[i] - sb.inizio;
    const fine = ultimo ? totale + ab.fine : bordi[i + 1] + sb.fine;
    pannelli.push({
      indice: i + 1,
      inizio,
      fine,
      larghezza: fine - inizio,
      altezza,
      vistaInizio: bordi[i],
      vistaFine: bordi[i + 1]
    });
  }
  return pannelli;
}

/** quanto materiale serve in più rispetto alla forma intera */
export function sormontoTotale(p: Pannellizzazione, totale: number): number {
  return giuntiValidi(p.giunti, totale).length * Math.max(0, p.sormonto);
}

export interface OpzioniGiunti {
  /**
   * Larghezza massima di un pannello: la fascia utile del supporto. È il
   * vincolo vero — il telo non può essere più largo del rotolo.
   */
  massimo?: number | null;
  /** quanti pannelli si vogliono; senza indicazione li conta il massimo */
  numero?: number | null;
  /**
   * «fascia» sfrutta tutta la larghezza utile e lascia il resto all'ultimo
   * pannello: meno giunzioni, meno sfrido. «uguali» divide in parti uguali:
   * più ordinato a vista, e a volte è quello che chiede il cliente.
   */
  modo: 'fascia' | 'uguali';
  sormonto: number;
  verso: VersoSormonto;
  /** le abbondanze attorno al vetro: entrano nei teli di bordo */
  abbondanze?: AbbondanzeTelo;
}

/**
 * Quanti pannelli servono come minimo.
 *
 * Ogni giunzione costa un sormonto in più di materiale, quindi il conto non è
 * `totale / massimo`: n pannelli coprono `n·massimo − (n−1)·sormonto`.
 */
export function numeroMinimo(
  totale: number,
  massimo: number | null | undefined,
  sormonto: number,
  abbondanze: AbbondanzeTelo = SENZA_ABBONDANZE
): number {
  if (!massimo || !(massimo > 0)) return 1;
  // il materiale da coprire è il vetro più le abbondanze dei due capi
  const materiale = totale + abbondanze.inizio + abbondanze.fine;
  if (materiale <= massimo) return 1;
  const s = Math.max(0, sormonto);
  // un sormonto largo quanto la fascia non coprirebbe mai niente di nuovo
  if (massimo - s <= 0) return 1;
  return Math.max(1, Math.ceil((materiale - s) / (massimo - s)));
}

/**
 * I giunti proposti dal programma.
 *
 * A «fascia» i primi pannelli prendono tutta la larghezza utile e l'ultimo si
 * tiene quello che avanza. A «uguali» tutti i pannelli hanno la stessa misura
 * di taglio, sormonti compresi.
 */
/** la larghezza di taglio del telo più largo, dividendo il vetro in parti uguali */
function piuLargoInParti(
  n: number,
  totale: number,
  sb: { inizio: number; fine: number },
  ab: AbbondanzeTelo
): number {
  const passo = totale / n;
  // i teli di bordo portano l'abbondanza al posto di mezzo sormonto
  const bordo = Math.max(ab.inizio + sb.fine, sb.inizio + ab.fine);
  return passo + (n > 2 ? Math.max(bordo, sb.inizio + sb.fine) : bordo);
}

export function giuntiAutomatici(totale: number, o: OpzioniGiunti): number[] {
  const s = Math.max(0, o.sormonto);
  const ab = o.abbondanze ?? SENZA_ABBONDANZE;
  const sb = sbordo({ sormonto: s, verso: o.verso });
  const n = Math.max(1, Math.round(o.numero ?? numeroMinimo(totale, o.massimo, s, ab)));
  if (n <= 1 || totale <= 0) return [];
  /**
   * IN PARTI UGUALI, MA CHE CI STIANO TUTTE. Il numero minimo si calcola sul
   * materiale totale, la divisione si fa sul vetro: i teli di bordo hanno in
   * più la loro abbondanza, e su una parete appena sotto il limite uscivano
   * qualche millimetro — o centimetro — più larghi della bobina. Se il più
   * largo non ci sta se ne fa uno in più. Un numero scelto a mano non si tocca.
   */
  let inParti = n;
  if (o.numero == null && o.massimo && o.massimo > 0) {
    while (inParti < 500 && piuLargoInParti(inParti, totale, sb, ab) > o.massimo + 1e-6) inParti++;
    if (inParti === 500) inParti = n; // le abbondanze da sole non ci stanno: non è questione di teli
  }

  const giunti: number[] = [];
  if (o.modo === 'fascia' && o.massimo && o.massimo > s) {
    /**
     * A FASCIA PIENA, FINCHÉ L'ULTIMO TELO CI STA.
     *
     * I teli prendono tutta la larghezza utile e l'ultimo si tiene quello che
     * avanza. Il primo e l'ultimo però non sono come quelli in mezzo: portano
     * l'abbondanza di bordo invece di mezzo sormonto, e di vetro ne coprono
     * meno. Riempiendo da sinistra senza guardare la coda, l'ULTIMO telo
     * poteva uscire più largo della fascia — su una parete da 400 con due
     * centimetri attorno e una bobina da 137 ne venivano tre, e il terzo era
     * da 136: un telo che dal rotolo non esce. Il programma lo diceva pure,
     * «un pannello supera la larghezza utile», ma lo proponeva lo stesso.
     *
     * Adesso si riempie finché quello che resta entra in una fascia. Se non
     * entra più, a fascia piena non si può fare: si divide in PARTI UGUALI
     * nel numero minimo che ci sta — che è il conto che `numeroMinimo` ha già
     * fatto, e che tiene conto delle abbondanze dei due capi.
     */
    const passo = o.massimo - s;
    /** quanto VETRO può coprire l'ultimo telo, che porta l'abbondanza di coda */
    const coda = o.massimo - sb.inizio - ab.fine;
    const pieni: number[] = [];
    let g = o.massimo - ab.inizio - sb.fine;
    let sano = coda > 0 && passo > 0 && g > 0;
    while (sano && g < totale) {
      pieni.push(g);
      if (totale - g <= coda) break; // dopo questo giunto la coda ci sta
      g += passo;
      if (pieni.length > 500) sano = false;
    }
    let ultimo = pieni[pieni.length - 1];
    if (sano && ultimo !== undefined) {
      // un telo di coda da mezzo millimetro non è un telo: sparirebbe, e il
      // penultimo si ritroverebbe più largo della bobina. Gli si lascia il
      // minimo che si può tagliare, e il penultimo si stringe di quel filo
      const minimo = pannelloMinimo(totale) * 1.001;
      if (totale - ultimo < minimo && totale - minimo > (pieni[pieni.length - 2] ?? 0) + minimo) {
        ultimo = totale - minimo;
        pieni[pieni.length - 1] = ultimo;
      }
    }
    if (sano && ultimo !== undefined && totale - ultimo <= coda) {
      return giuntiValidi(pieni, totale);
    }
    for (let i = 1; i < inParti; i++) giunti.push((totale * i) / inParti);
  } else {
    // PARTI UGUALI SUL VETRO: è quello che si guarda. Le abbondanze rendono
    // poi diversi i teli di bordo, ed è giusto — la giunzione resta dov'era
    for (let i = 1; i < inParti; i++) giunti.push((totale * i) / inParti);
  }
  return giuntiValidi(giunti, totale);
}

/** una pannellizzazione nuova, già divisa come si dividerebbe a mano */
export function pannellizzazioneAutomatica(
  totale: number,
  o: OpzioniGiunti & { asse: AssePannelli }
): Pannellizzazione {
  return {
    asse: o.asse,
    sormonto: Math.max(0, o.sormonto),
    verso: o.verso,
    giunti: giuntiAutomatici(totale, o)
  };
}

/**
 * Sposta una giunzione, senza lasciarle scavalcare le vicine.
 *
 * Serve sia al campo numerico sia al trascinamento sul disegno: il limite è
 * lo stesso, e sta in un posto solo perché le due strade non possano dare
 * risultati diversi.
 */
export function spostaGiunto(
  p: Pannellizzazione,
  indice: number,
  posizione: number,
  totale: number
): Pannellizzazione {
  const giunti = [...p.giunti];
  if (indice < 0 || indice >= giunti.length) return p;
  const passo = pannelloMinimo(totale);
  const minimo = (giunti[indice - 1] ?? 0) + passo;
  const massimo = (giunti[indice + 1] ?? totale) - passo;
  if (massimo < minimo) return p;
  giunti[indice] = Math.min(massimo, Math.max(minimo, posizione));
  return { ...p, giunti };
}

/**
 * Rimette a posto una pannellizzazione letta da un salvataggio.
 *
 * I documenti vecchi e i file scambiati fra dispositivi possono contenere di
 * tutto: qui si scarta il non-numero e si riporta il resto dentro i limiti,
 * senza mai buttare via il lavoro dell'utente.
 */
export function normalizzaPannellizzazione(
  grezzo: unknown,
  totale: number
): Pannellizzazione | null {
  if (!grezzo || typeof grezzo !== 'object') return null;
  const g = grezzo as Record<string, unknown>;
  const giunti = Array.isArray(g.giunti)
    ? g.giunti.filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
    : [];
  const validi = giuntiValidi(giunti, totale);
  if (validi.length === 0) return null;
  const sormonto =
    typeof g.sormonto === 'number' && Number.isFinite(g.sormonto) && g.sormonto >= 0
      ? g.sormonto
      : 0;
  return {
    asse: g.asse === 'orizzontale' ? 'orizzontale' : 'verticale',
    sormonto,
    verso: g.verso === 'avanti' || g.verso === 'indietro' ? g.verso : 'centro',
    giunti: validi
  };
}

/** «1/3», «2/3»… come si scrive su un telo prima di arrotolarlo */
export function etichettaPannello(indice: number, totale: number): string {
  return `${indice}/${totale}`;
}

/**
 * I TELI DI UN PEZZO, CON LA LORO FORMA VERA.
 *
 * `pannelliDi` divide una lunghezza e dice quanto è largo ogni telo: basta
 * finché il pezzo è un rettangolo. Un telo di un trapezio sotto falda, però,
 * NON è un rettangolo — è il pezzo di trapezio compreso fra le sue due
 * giunzioni — e tagliarlo squadrato vuol dire buttare il triangolo che avanza
 * e ritrovarsi in posa un telo che non copre.
 *
 * Qui la sagoma vera si ritaglia fascia per fascia, e ogni fetta si ripresenta
 * nella lingua più semplice che la descrive: «base × h sx | h dx» quando resta
 * un trapezio rettangolo, i vertici quando è un quadrilatero qualunque.
 *
 * Si divide sempre il RIQUADRO della sagoma: su un trapezio rettangolo
 * l'altezza del pezzo è il lato sinistro, che è più corto del riquadro quando
 * la falda sale. Vuoto se non c'è niente da dividere.
 */
export function teliDelPezzo(pezzo: MisureForma, pann: Pannellizzazione): MisureForma[] {
  const verticale = pann.asse === 'verticale';
  const ing = ingombroForma(pezzo);
  const lungo = verticale ? ing.larghezza : ing.altezza;
  const traverso = verticale ? ing.altezza : ing.larghezza;
  const teli = pannelliDi(lungo, traverso, pann);
  if (teli.length <= 1) return [];
  // il rettangolo resta la strada di sempre: la sua fetta è un rettangolo.
  // Per tutto il resto comanda il CONTORNO VERO, rientranze comprese: è lui
  // che si taglia, ed è dividendolo che i teli di un muro col gradino tornano
  // forme buone
  const poly = formaDi(pezzo) === 'rett' ? null : contornoSagoma(pezzo);
  const asse: 0 | 1 = verticale ? 0 : 1;
  return teli.map((t) => {
    if (poly) {
      const fetta = fasciaDiPoligono(poly, asse, t.inizio, t.fine);
      const m = fetta.length >= 3 ? misureDelRitaglio(fetta) : null;
      if (m) return m;
    }
    return {
      forma: 'rett' as const,
      larghezza: verticale ? t.larghezza : t.altezza,
      altezza: verticale ? t.altezza : t.larghezza
    };
  });
}
