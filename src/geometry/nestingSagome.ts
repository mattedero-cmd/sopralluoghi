/**
 * NESTING A SAGOMA REALE.
 *
 * Il motore rettangolare (geometry/nesting.ts) conosce solo ingombri: un
 * trapezio occupa il rettangolo che lo contiene e il triangolo mancante è
 * sprecato. Questo motore rasterizza la SAGOMA VERA di ogni pezzo su una
 * griglia — con inflazione conservativa di (lama+abbondanza)/2 per lato: una
 * cella è occupata se interseca la sagoma gonfiata, mai sotto-copertura,
 * quindi mai sovrapposizioni reali — e la appoggia con scansione bottom-left
 * su una bitmap di occupazione. Le rotazioni provate sono 0/90/180/270 dove
 * consentite: è il 180° che fa incastrare trapezi e triangoli testa-coda.
 *
 * Produce lo stesso EsitoNesting del motore rettangolare: ogni piazzamento
 * mantiene x/y/larghezza/altezza = INGOMBRO del pezzo (abbondanza compresa,
 * lama esclusa, come nell'altro motore), così segmenti, avanzi, PDF e SVG
 * continuano a funzionare senza saperne niente. In più porta i VERTICI della
 * sagoma, relativi al piazzamento: chi disegna li usa, chi sposta il
 * piazzamento lungo il rotolo (trasla, cadono) non deve toccarli.
 *
 * Punti da NON cambiare, pagati con bug veri nella messa a punto:
 * - il criterio di scelta a parità di posizione (`mk.h < best.mask.h`) è
 *   stato scelto confrontando cinque politiche su sei scenari reali: è quello
 *   che riduce le lastre sui giri di trapezi e falde. Politiche apparentemente
 *   più furbe («appoggia il lato pieno al fronte») peggioravano il caso reale
 *   di una lastra intera. Non sostituirlo a intuito.
 * - la normale di ogni lato in `mascheraSagoma` è orientata verso l'esterno
 *   tramite il centroide (i poligoni non hanno winding garantito) e la
 *   rasterizzazione assume poligoni CONVESSI (span unico per riga).
 */

import {
  calcolaNestingMigliore,
  type EsitoNesting,
  type LastraNesting,
  type OpzioniRicerca,
  type ParametriNesting,
  type PezzoNesting,
  type Piazzamento
} from './nesting';
import { haSagome } from './sagome';
import { sagomaDi, type Sagoma } from './distanzaPoligoni';
import { corsaLibera, eRettangolo, fermata } from './scorrimento';
import { pianoRotto } from './controlloPiano';
import {
  areaForma,
  formaDi,
  ingombroForma,
  mascheraSagoma,
  misureComplete,
  contornoSagoma,
  poligonoDiPiazzamento,
  poligonoSagoma,
  orientazioniPer,
  rotazioniPer,
  versiParalleli,
  versiStretti,
  improntaForma,
  ruotaPunti,
  sagomaDiTaglio,
  type MascheraSagoma
} from './sagome';

/**
 * IL MOTORE GIUSTO PER LA LISTA, in un posto solo.
 *
 * L'anteprima, il PDF e l'SVG per la macchina ricalcolano il nesting ognuno
 * per conto suo: se scegliessero il motore ognuno a modo suo, quello che si
 * guarda a schermo non sarebbe quello che si taglia. Con almeno una sagoma
 * lavora il motore a forme vere; con soli rettangoli il MaxRects, che sui
 * rettangoli rende di più (prova strategie, criteri e versi).
 */
export function calcolaNestingAuto(
  par: ParametriNesting,
  pezzi: PezzoNesting[],
  opzioni?: OpzioniRicerca
): EsitoNesting {
  if (!haSagome(pezzi)) {
    const { pezzi: lista, oltre } = entroIlTetto(pezzi, MASSIME_COPIE_RETT);
    const piano = calcolaNestingMigliore(par, lista, opzioni);
    return oltre ? { ...piano, oltreLimite: oltre, tetto: MASSIME_COPIE_RETT } : piano;
  }
  const e = calcolaNestingSagome(par, pezzi);
  if (!lastreRotte(e, par)) return e;
  // IL PIANO NON REGGE: SI RIPIEGA SUGLI INGOMBRI.
  //
  // Dire «attenzione, questi pezzi si sovrappongono» e lasciare lì il piano
  // non serve a chi deve tagliare stasera. Il motore a rettangoli lavora sui
  // rettangoli d'ingombro, e due rettangoli che non si toccano non possono
  // contenere due sagome che si toccano: spreca materiale — è il motivo per
  // cui il motore a sagome esiste — ma un piano tagliabile lo dà sempre.
  //
  // Meglio un piano più largo che un piano che non si può tagliare.
  const { pezzi: lista, oltre } = entroIlTetto(pezzi.map(aIngombro), MASSIME_COPIE_RETT);
  const ripiego = calcolaNestingMigliore(par, lista, opzioni);
  return {
    ...ripiego,
    ripiego: 'ingombri',
    ...(oltre ? { oltreLimite: oltre, tetto: MASSIME_COPIE_RETT } : {})
  };
}

/**
 * LA LISTA ENTRO IL TETTO DI CALCOLO.
 *
 * Una misura scritta per sbaglio nel campo della quantità — 597720 copie — si
 * provava a piazzarla tutta, a ogni tasto battuto: la pagina restava ferma per
 * minuti e il telefono chiudeva l'app. Oltre il tetto restano i pezzi più
 * grandi, che sono i primi a cercare posto, e quante copie mancano si dice.
 */
function entroIlTetto(pezzi: PezzoNesting[], tetto: number): { pezzi: PezzoNesting[]; oltre: number } {
  const copie = (p: PezzoNesting) => Math.max(0, Math.round(p.quantita) || 0);
  const totale = pezzi.reduce((n, p) => n + copie(p), 0);
  if (totale <= tetto) return { pezzi, oltre: 0 };
  const grande = (p: PezzoNesting) => {
    const ing = ingombroForma(p);
    return { lato: Math.max(ing.larghezza, ing.altezza), area: ing.larghezza * ing.altezza };
  };
  const perGrandezza = pezzi
    .map((p, i) => ({ i, q: copie(p), ...grande(p) }))
    .sort((a, b) => b.lato - a.lato || b.area - a.area);
  const tenute = new Array<number>(pezzi.length).fill(0);
  let posto = tetto;
  for (const { i, q } of perGrandezza) {
    tenute[i] = Math.min(q, posto);
    posto -= tenute[i];
  }
  return { pezzi: pezzi.map((p, i) => ({ ...p, quantita: tenute[i] })), oltre: totale - tetto };
}

/** il pezzo ridotto al suo rettangolo d'ingombro, forma dimenticata */
export function aIngombro(p: PezzoNesting): PezzoNesting {
  if (formaDi(p) === 'rett') return p;
  const ing = ingombroForma(p);
  const { forma, misura3, vertici, ...resto } = p as PezzoNesting & {
    misura3?: number;
    vertici?: unknown;
  };
  void forma;
  void misura3;
  void vertici;
  return { ...resto, larghezza: ing.larghezza, altezza: ing.altezza };
}

/**
 * Il piano regge?
 *
 * Per l'aritmetica si guarda il TRATTO OCCUPATO, non il foglio intero: su una
 * bobina da cinquanta metri la resa calcolata sul rotolo sarebbe sempre
 * bassissima e non vedrebbe niente. Il tratto occupato è anche il metro più
 * stretto possibile che resti onesto — i pezzi ci stanno tutti dentro per
 * definizione, quindi senza sovrapposizioni la somma delle loro aree non può
 * superarlo.
 */
function lastreRotte(e: EsitoNesting, par: ParametriNesting): boolean {
  for (const l of e.lastre) {
    if (!l.piazzamenti.length) continue;
    const alta = Math.max(...l.piazzamenti.map((p) => p.y + p.altezza));
    if (pianoRotto(l, par.lama, par.lastra.larghezza, alta)) return true;
  }
  return false;
}

/** oltre questo numero di copie il calcolo si tronca, e lo si dice */
const MASSIME_COPIE = 600;
/** coi soli rettangoli il conto è più leggero, e il tetto più alto */
const MASSIME_COPIE_RETT = 2000;

export interface EsitoSagome extends EsitoNesting {
  /** copie escluse perché il pezzo non ha le misure che la sua forma richiede */
  incompleti: number;
  /** copie oltre il tetto di calcolo, non provate */
  oltreLimite: number;
  /** lato della cella raster usata (mm): la precisione del calcolo */
  cella: number;
}

interface Istanza {
  chiave: string;
  pezzo: PezzoNesting;
  /** ingombro finito del pezzo (per ordinamento e scarti) */
  ingL: number;
  ingA: number;
}

/** la bitmap di occupazione di una lastra: parole Uint32 per riga */
interface Foglio {
  occ: Uint32Array;
  /** dove sta ogni pezzo, in celle; i piazzamenti si costruiscono alla fine */
  posti: Posto[];
  fallite: Record<string, 1>;
  celleLibere: number;
}

interface Posto {
  it: Istanza;
  cx: number;
  cy: number;
  rot: number;
  mask: MascheraSagoma;
}

/**
 * RIACCOSTA i pezzi dopo il piazzamento sulla griglia.
 *
 * Il piazzamento lavora su celle di qualche millimetro, e quella cella si vede
 * nel piano: fra due pezzi resta un filo di vuoto che nessuno ha impostato —
 * non è la lama, è l'arrotondamento del calcolo. Qui i pezzi si riaccostano in
 * millimetri veri: prima tutti in su, poi tutti a sinistra, uno alla volta e
 * in ordine, ciascuno fino a toccare a distanza di lama quello che ha davanti.
 * Nessuno scavalca nessuno, quindi l'ordine non cambia; e siccome ci si muove
 * solo verso l'origine, il materiale occupato non può che calare.
 *
 * LA CONDIZIONE DA RISPETTARE è che due pezzi siano distanti almeno una lama
 * su ALMENO UNO dei due assi: è quello che serve perché il taglio passi. Va
 * scritta così, e non «si sovrappongono in x», se no la seconda passata
 * combina guai: spostando un pezzo a sinistra lo si porta in colonna con uno
 * che prima gli stava di fianco, e la distanza verticale che andava benissimo
 * quando erano in due colonne diverse diventa di colpo un taglio impossibile.
 *
 * SOTTO UNA FALDA L'INGOMBRO NON BASTA. Fra due rettangoli il vuoto è per
 * forza orizzontale o verticale, e i rettangoli d'ingombro dicono la verità.
 * Sotto un lato in pendenza no: il rettangolo d'ingombro del trapezio arriva
 * fin sotto il pezzo che gli sta accosto, e la regola dell'ingombro dichiara
 * «non ci si può muovere» quando in realtà di strada ce n'è ancora — su una
 * bobina da 25 m, dove la cella della griglia arriva a quattro centimetri,
 * misurati fino a NOVE centimetri di strada buttata via, e si vedono.
 *
 * Quindi: quando il pezzo o il suo vicino non sono rettangoli si scorre sulla
 * SAGOMA VERA, cercando il punto esatto in cui le due sagome arrivano a
 * distanza di lama. Fra due rettangoli si tiene il conto sull'ingombro, che
 * dà la stessa identica risposta e non costa niente.
 *
 * Il conto esatto si appoggia a un fatto: la distanza fra due convessi, quando
 * uno trasla lungo una retta, è una funzione CONVESSA dello spostamento. Si
 * cerca il minimo per sezione aurea e, se scende sotto la lama, si bisseca il
 * primo contatto. Senza la convessità un passo a tentoni potrebbe scavalcare
 * il punto di contatto e appoggiare due pezzi uno dentro l'altro.
 */
export function accosta(lastre: LastraNesting[], lama: number, margine: number): LastraNesting[] {
  const scivola = (piazzamenti: Piazzamento[], verso: 'x' | 'y'): Piazzamento[] => {
    // si scorre dal più vicino all'origine — chi sta davanti si è già fermato —
    // ma si scrive al POSTO SUO: l'ordine dei piazzamenti è l'ordine in cui il
    // piano li numera, e riordinarlo qui rinominerebbe i pezzi sul disegno
    const fuori = [...piazzamenti];
    const ordine = fuori.map((_, i) => i).sort((a, b) => fuori[a][verso] - fuori[b][verso]);
    // le sagome si costruiscono una volta sola e si rifanno solo per il pezzo
    // che si è mosso: rifarle a ogni confronto è il grosso del conto
    const sagome: Array<Sagoma | null> = fuori.map((q) => (eRettangolo(q) ? null : sagomaDi(q)));
    for (const i of ordine) {
      const p = fuori[i];
      const corsa = corsaLibera(p, fuori, verso, -1, lama, p[verso] - margine, {
        propria: sagome[i],
        altrui: sagome
      });
      fuori[i] = { ...p, [verso]: fermata(p[verso], corsa, -1) };
      if (sagome[i]) sagome[i] = sagomaDi(fuori[i]);
    }
    return fuori;
  };
  return lastre.map((l) => ({ piazzamenti: scivola(scivola(l.piazzamenti, 'y'), 'x') }));
}

function entraAt(
  occ: Uint32Array,
  wpr: number,
  mask: MascheraSagoma,
  cx: number,
  cy: number
): boolean {
  for (let j = 0; j < mask.rows.length; j++) {
    const sp = mask.rows[j];
    if (!sp) continue;
    const x0 = cx + sp[0];
    const x1 = cx + sp[1];
    const base = (cy + j) * wpr;
    const w0 = x0 >> 5;
    const w1 = x1 >> 5;
    if (w0 === w1) {
      if (occ[base + w0] & ((0xffffffff >>> (31 - (x1 - x0))) << (x0 & 31))) return false;
    } else {
      if (occ[base + w0] & (0xffffffff << (x0 & 31))) return false;
      for (let wi = w0 + 1; wi < w1; wi++) if (occ[base + wi]) return false;
      if (occ[base + w1] & (0xffffffff >>> (31 - (x1 & 31)))) return false;
    }
  }
  return true;
}

function segnaAt(
  occ: Uint32Array,
  wpr: number,
  mask: MascheraSagoma,
  cx: number,
  cy: number
): void {
  for (let j = 0; j < mask.rows.length; j++) {
    const sp = mask.rows[j];
    if (!sp) continue;
    const x0 = cx + sp[0];
    const x1 = cx + sp[1];
    const base = (cy + j) * wpr;
    const w0 = x0 >> 5;
    const w1 = x1 >> 5;
    if (w0 === w1) {
      occ[base + w0] |= (0xffffffff >>> (31 - (x1 - x0))) << (x0 & 31);
    } else {
      occ[base + w0] |= 0xffffffff << (x0 & 31);
      for (let wi = w0 + 1; wi < w1; wi++) occ[base + wi] = 0xffffffff;
      occ[base + w1] |= 0xffffffff >>> (31 - (x1 & 31));
    }
  }
}

/** bottom-left: prima posizione libera scandendo per righe (y, poi x) */
function cercaPosto(
  occ: Uint32Array,
  wpr: number,
  gridW: number,
  gridH: number,
  mask: MascheraSagoma,
  limiteY: number
): { cx: number; cy: number } | null {
  const maxCy = Math.min(gridH - mask.h, limiteY);
  const maxCx = gridW - mask.w;
  if (maxCx < 0 || maxCy < 0) return null;
  for (let cy = 0; cy <= maxCy; cy++) {
    for (let cx = 0; cx <= maxCx; cx++) {
      if (entraAt(occ, wpr, mask, cx, cy)) return { cx, cy };
    }
  }
  return null;
}

/**
 * Lato della cella raster.
 *
 * Sulle lastre è la formula originale del motore (griglia ≤ ~640 celle per
 * lato, ~220k in totale). La BOBINA di quest'app però è una striscia che può
 * essere lunga cinquanta metri: con quei tetti la cella verrebbe di otto
 * centimetri e lo spazio fra i pezzi diventerebbe sfrido. Sul rotolo i tetti
 * si allargano (la scansione parte comunque dal fondo già pieno, il costo
 * resta gestibile) — è un adattamento a questa app, non una miglioria del
 * criterio originale.
 */
function latoCella(bW: number, bH: number, bobina: boolean): number {
  const budgetDim = bobina ? 1600 : 640;
  const budgetArea = bobina ? 500_000 : 220_000;
  return Math.max(
    1,
    Math.ceil(Math.max(Math.max(bW, bH) / budgetDim, Math.sqrt((bW * bH) / budgetArea)) * 2) / 2
  );
}

export function calcolaNestingSagome(
  par: ParametriNesting,
  pezzi: PezzoNesting[]
): EsitoSagome {
  const { lama, abbondanza, margine } = par;
  const utileL = par.lastra.larghezza - 2 * margine;
  const utileA = par.lastra.altezza - 2 * margine;
  const esito: EsitoSagome = { lastre: [], scartati: [], incompleti: 0, oltreLimite: 0, cella: 0 };

  // PIÙ LUNGO DELLA DIAGONALE: non ci sta in nessun verso, e si dice subito.
  // Lasciandolo al calcolo lo si disegnava tutto sulla griglia, a ogni giro e
  // a ogni verso: bastava uno zero di troppo su un trapezio — centoventi metri
  // invece di dodici — e la pagina restava ferma, a ogni tasto battuto.
  const diagonale = utileL > 0 && utileA > 0 ? Math.hypot(utileL, utileA) + 1 : -1;
  const possibili: PezzoNesting[] = [];
  const impossibili: PezzoNesting[] = [];
  for (const p of pezzi) {
    if (!misureComplete(p)) {
      // misure che non bastano per la forma: fuori dal calcolo, MAI in silenzio
      esito.incompleti += Math.max(0, Math.round(p.quantita) || 0);
      continue;
    }
    const ing = ingombroForma(p);
    (Math.max(ing.larghezza, ing.altezza) > diagonale ? impossibili : possibili).push(p);
  }
  // le copie, con l'identità stabile `idPezzo#indice` (come l'altro motore:
  // gli avvisi per riga e gli scarti la usano per risalire al pezzo)
  const copieDi = (lista: PezzoNesting[]): Istanza[] => {
    const entro = entroIlTetto(lista, MASSIME_COPIE);
    if (entro.oltre) {
      esito.oltreLimite += entro.oltre;
      esito.tetto = MASSIME_COPIE;
    }
    return entro.pezzi.flatMap((p) => {
      const ing = ingombroForma(p);
      const q = Math.max(0, Math.round(p.quantita) || 0);
      return Array.from({ length: q }, (_, i) => ({
        chiave: `${p.id}#${i}`,
        pezzo: p,
        ingL: ing.larghezza,
        ingA: ing.altezza
      }));
    });
  };
  const istanze = copieDi(possibili);
  const fuori = copieDi(impossibili).map((it) => scarto(it));
  if (!istanze.length) {
    esito.scartati = fuori;
    return esito;
  }

  const pad = (lama + abbondanza) / 2;
  const bW = utileL + lama;
  const bobina = par.massimoLastre === 1;

  // Sul rotolo non si rasterizzano cinquanta metri: si lavora su una finestra
  // stimata dal materiale che serve, e la si allarga (fino al rotolo intero)
  // solo se qualcosa resta fuori. La stima abbondante costa poco; una griglia
  // da milioni di celle costerebbe a ogni battuta di tastiera.
  let bH = utileA + lama;
  if (bobina) {
    let areaPack = 0;
    let piuAlto = 0;
    for (const it of istanze) {
      areaPack += (it.ingL + 2 * pad) * (it.ingA + 2 * pad);
      piuAlto = Math.max(piuAlto, Math.max(it.ingL, it.ingA) + 2 * pad);
    }
    const stima = (areaPack / Math.max(1, bW)) * 1.6 + piuAlto + 2 * margine;
    bH = Math.min(bH, Math.max(stima, piuAlto * 2));
  }

  /**
   * L'ORDINE IN CUI SI APPOGGIANO I PEZZI: prima il LATO PIÙ LUNGO, poi
   * l'area d'ingombro gonfiata.
   *
   * Con una scansione bottom-left chi entra per primo si prende il fondo, e
   * un pezzo lungo arrivato tardi non trova più una fascia libera dove
   * stendersi. Misurato contro l'ordine per sola area su undici liste di
   * cantiere: non perde mai, e sulla lista che ha fatto venire fuori il
   * problema dei triangoli accorcia il rotolo di sedici centimetri. Costa
   * uguale — è solo un confronto diverso.
   *
   * Le soglie di resa di quelle liste stanno in __tests__/resaNesting.test.ts:
   * se una modifica qui spreca materiale, lì si vede.
   */
  const perArea = (a: Istanza, b: Istanza) =>
    (b.ingL + 2 * pad) * (b.ingA + 2 * pad) - (a.ingL + 2 * pad) * (a.ingA + 2 * pad);
  istanze.sort((a, b) => Math.max(b.ingL, b.ingA) - Math.max(a.ingL, a.ingA) || perArea(a, b));
  const daProvare = istanze;

  const limiteMassimo = utileA + lama;
  /**
   * IL GIRO DI PARTENZA.
   *
   * La scansione bottom-left appoggia il primo pezzo con la prima rotazione
   * che entra, e da lì in poi il pacco è deciso. Due triangoli storti uguali
   * si incastrano lungo il fianco obliquo SOLO se il primo è già girato di
   * mezzo giro — e il primo non può saperlo. Si rifà quindi il pacco partendo
   * da 180° e si tiene il migliore: è una ricerca ATTORNO al motore, non un
   * cambio del criterio di scelta interno, che è tarato (vedi in testa).
   * Si prova solo se c'è almeno un pezzo con quattro rotazioni: sui
   * rettangoli non cambierebbe niente e costerebbe il doppio.
   */
  const conGiro = daProvare.some((it) => rotazioniPer(it.pezzo).length === 4);
  /**
   * GLI ANGOLI OBLIQUI.
   *
   * I quarti di giro sono un'ipotesi da rettangoli: un rombo o un triangolo
   * storto, girati a mano, si mettono con UN LATO per terra, ed è così che
   * due pezzi combaciano lungo il fianco. Quegli angoli però non si possono
   * dare in pasto alla scansione insieme agli altri: provati tutti insieme
   * peggiorano il pacco di tre punti, perché il primo pezzo si affeziona a
   * un verso storto e il resto si arrangia. Si fa quindi un pacco INTERO a
   * quarti e uno INTERO ad angoli obliqui, e si tiene il migliore.
   */
  const conAngoli = daProvare.some((it) => {
    const f = formaDi(it.pezzo);
    return rotazioniPer(it.pezzo).length > 1 && f !== 'rett' && f !== 'cerchio';
  });

  // Si tiene il tentativo MIGLIORE, non l'ultimo. Allargare la finestra
  // ingrossa la cella, e basta un pezzo impossibile — più largo del rotolo, o
  // col verso bloccato — per far ritentare fino in fondo: alla cella grossa
  // finirebbero fuori anche pezzi che al primo giro entravano.
  /** un pacco completo, con la finestra del rotolo allargata se serve */
  const pacco = (
    modo: 'quarti' | 'obliqui' | 'parallelo',
    seme: number,
    blocchi: Record<string, number> | null,
    lista: Istanza[] = daProvare
  ): Giro => {
    let finestra = bH;
    let meglio: Giro | null = null;
    for (let tentativo = 0; ; tentativo++) {
      const e = unGiro(par, lista, pad, bW, finestra, bobina, seme, modo, blocchi);
      if (!meglio || meglioDi(e, meglio)) meglio = e;
      // sul rotolo, se la finestra stimata non è bastata, si allarga e si
      // rifà: quello che non entra dev'essere un fatto del materiale, non
      // della stima
      if (bobina && e.scartati.length > 0 && finestra < limiteMassimo - 1e-6 && tentativo < 4) {
        finestra = Math.min(limiteMassimo, finestra * 2);
        continue;
      }
      return meglio;
    }
  };

  let migliore: Giro | null = null;
  const prova = (g: Giro) => {
    if (!migliore || meglioDi(g, migliore)) migliore = g;
  };
  prova(pacco('quarti', 0, null));
  if (conGiro) prova(pacco('quarti', 1, null));

  /**
   * PRIMA LE SAGOME, POI I RETTANGOLI.
   *
   * L'ordine d'inserimento è uno solo — pezzo più lungo per primo — e attorno
   * a quello il motore prova tutti i versi che vuole. Ma l'ordine decide chi
   * si prende i vuoti, e i vuoti buoni li fanno le SAGOME: sotto la falda di
   * un trapezio ci sta un altro trapezio, e se quando arriva il suo turno il
   * posto se l'è già preso un rettangolo, quell'incastro è perso per sempre.
   *
   * Misurato sul lavoro delle funivie (bobina 915, tre trapezi e otto
   * rettangoli): l'ordine per lunghezza infila un rettangolo alto sotto la
   * falda del trapezio grosso, e il trapezio che sarebbe entrato lì finisce
   * più avanti, di fianco a un pezzo con cui non si incastra. Quarantun
   * centimetri di bobina, su quindici metri.
   *
   * Si prova solo con sagome E rettangoli insieme: se sono tutte sagome
   * l'ordine non cambia, e se sono tutti rettangoli qui non ci si arriva.
   */
  const sagome = daProvare.filter((it) => formaDi(it.pezzo) !== 'rett');
  if (sagome.length > 0 && sagome.length < daProvare.length) {
    const rettangoli = daProvare.filter((it) => formaDi(it.pezzo) === 'rett');
    prova(pacco('quarti', 0, null, [...sagome, ...rettangoli]));
    if (conGiro) prova(pacco('quarti', 1, null, [...sagome, ...rettangoli]));
  }

  if (conAngoli) {
    prova(pacco('obliqui', 0, null));
    prova(pacco('parallelo', 0, null));

    /**
     * I VERSI DELLE FAMIGLIE PESANTI, scelti a catena.
     *
     * Chi occupa più materiale detta la disposizione: se le sue copie restano
     * parallele tassellano, e il resto si sistema attorno. Quale appoggio però
     * non si sa guardando il pezzo — i quattro appoggi di un rombo hanno lo
     * stesso identico riquadro — e nemmeno una famiglia alla volta basta: su
     * una lista vera il pacco buono voleva i trapezi a 90 E i rombi a 218
     * INSIEME, e ognuno dei due da solo rendeva meno.
     *
     * Provare tutte le coppie sarebbe sedici pacchi. Si sceglie invece a
     * catena: si fissa il verso migliore della famiglia più pesante, poi —
     * tenendo quello fermo — il verso migliore della seconda. Otto pacchi, e
     * la combinazione si trova lo stesso. È anche il modo in cui si ragiona a
     * mano: prima si sistema il pezzo grosso, poi il successivo.
     */
    const peso = new Map<string, { peso: number; pezzo: PezzoNesting }>();
    for (const it of daProvare) {
      const f = formaDi(it.pezzo);
      if (f === 'rett' || f === 'cerchio' || rotazioniPer(it.pezzo).length <= 1) continue;
      const gia = peso.get(it.pezzo.id);
      peso.set(it.pezzo.id, {
        peso: (gia?.peso ?? 0) + areaForma(it.pezzo),
        pezzo: it.pezzo
      });
    }
    // oltre la seconda famiglia il guadagno non ripaga il tempo di calcolo
    const pesanti = [...peso.entries()].sort((a, b) => b[1].peso - a[1].peso).slice(0, 2);
    const scelti: Record<string, number> = {};
    for (const [id, { pezzo }] of pesanti) {
      let vinto: { verso: number; giro: Giro } | null = null;
      for (const verso of versiStretti(pezzo)) {
        const g = pacco('quarti', 0, { ...scelti, [id]: verso });
        prova(g);
        if (!vinto || meglioDi(g, vinto.giro)) vinto = { verso, giro: g };
      }
      if (vinto) scelti[id] = vinto.verso;
    }
  }

  // LA GRIGLIA SI TOGLIE DI MEZZO ALLA FINE.
  //
  // Il piazzamento lavora su celle di qualche millimetro, e quella cella si
  // vede nel piano: fra due pezzi resta un filo di vuoto che nessuno ha
  // impostato — non è la lama, è l'arrotondamento del calcolo. Qui i pezzi si
  // riaccostano in millimetri veri, ognuno fino a toccare a distanza di lama
  // quello che ha davanti. Si muovono per INGOMBRO, che è la cosa prudente:
  // se non si toccano i rettangoli non si toccano nemmeno le sagome dentro.
  esito.lastre = accosta(migliore!.lastre, lama, margine);
  esito.scartati = [...fuori, ...migliore!.scartati];
  esito.cella = migliore!.cella;
  return esito;
}

function scarto(it: Istanza) {
  return {
    id: it.pezzo.id,
    chiave: it.chiave,
    nome: it.pezzo.nome,
    larghezzaFinita: it.ingL,
    altezzaFinita: it.ingA
  };
}

type Giro = { lastre: EsitoNesting['lastre']; scartati: EsitoNesting['scartati']; cella: number };

/** quanto materiale occupa in lungo il risultato, sommando le lastre */
function estensione(e: Giro): number {
  let totale = 0;
  for (const l of e.lastre) {
    let piuGiu = 0;
    for (const pc of l.piazzamenti) piuGiu = Math.max(piuGiu, pc.y + pc.altezza);
    totale += piuGiu;
  }
  return totale;
}

/** a è meglio di b? meno scarti, poi meno lastre, poi più corto, poi più fine */
function meglioDi(a: Giro, b: Giro): boolean {
  if (a.scartati.length !== b.scartati.length) return a.scartati.length < b.scartati.length;
  if (a.lastre.length !== b.lastre.length) return a.lastre.length < b.lastre.length;
  const ea = estensione(a);
  const eb = estensione(b);
  if (Math.abs(ea - eb) > 1e-6) return ea < eb;
  return a.cella < b.cella;
}

function unGiro(
  par: ParametriNesting,
  istanze: Istanza[],
  pad: number,
  bW: number,
  bH: number,
  bobina: boolean,
  seme: number,
  /**
   * quali versi provare per ogni pezzo:
   * - 'quarti': i quattro quarti di giro, come da sempre;
   * - 'obliqui': anche gli appoggi di lato, scelti dalla scansione;
   * - 'parallelo': UN SOLO appoggio per pezzo, quello che stringe di più il
   *   riquadro, più il suo mezzo giro. Tutte le copie restano parallele fra
   *   loro, ed è così che i rombi tassellano;
   */
  modo: 'quarti' | 'obliqui' | 'parallelo',
  /**
   * le FAMIGLIE bloccate su un verso solo (id del pezzo → gradi): tutte le
   * copie di quel pezzo restano parallele, il resto della lista è libero. È
   * la mossa che si fa a mano quando si vogliono far tassellare i rombi senza
   * toccare gli altri.
   */
  blocchi: Record<string, number> | null
): Giro {
  const { lama, abbondanza, margine } = par;
  const cs = latoCella(bW, bH, bobina);
  // La griglia copre anche l'ULTIMA cella, quella parziale: con Math.floor la
  // coda (bW mod cs) spariva, e un pezzo largo esattamente quanto l'utile —
  // una fascia a tutta bobina — veniva scartato ogni volta che la cella non
  // divideva la larghezza, cioè quasi sempre. Il vincolo vero non è a celle
  // ma in millimetri, ed è applicato pezzo per pezzo qui sotto (limX/limY).
  const gridW = Math.ceil(bW / cs - 1e-9);
  const gridH = Math.ceil(bH / cs - 1e-9);
  if (gridW < 1 || gridH < 1) {
    return { lastre: [], scartati: istanze.map((it) => scarto(it)), cella: cs };
  }
  const wpr = (gridW + 31) >> 5;
  const massimoFogli = par.massimoLastre ?? Infinity;

  const cache = new Map<string, MascheraSagoma>();
  const maschera = (p: PezzoNesting, rot: number): { chiave: string; m: MascheraSagoma } => {
    const chiave = `${improntaForma(p)}|${rot}`;
    let m = cache.get(chiave);
    if (!m) {
      m = mascheraSagoma(p, rot, pad, cs);
      cache.set(chiave, m);
    }
    return { chiave, m };
  };

  // origine della griglia sulla lastra: il contenitore è allargato di una
  // lama, come nell'altro motore, così l'ultimo taglio non ruba area utile
  const gx0 = margine - lama / 2;
  const gy0 = margine - lama / 2;

  const fogli: Foglio[] = [];
  const scartati: EsitoNesting['scartati'] = [];

  type Maschere = Array<[number, { chiave: string; m: MascheraSagoma }, number, number]>;
  const cacheMaschere = new Map<string, Maschere>();
  /** le maschere di un pezzo, con fin dove può arrivare la cella d'appoggio */
  const maschereDi = (it: Istanza): Maschere => {
    const p = it.pezzo;
    const aMano = p.ruotabile ? par.orientamenti?.[it.chiave] : undefined;
    const forzato =
      typeof aMano === 'number' ? aMano : aMano === true ? 90 : aMano === false ? 0 : null;
    const chiaveP = `${improntaForma(p)}|${p.ruotabile}|${modo}|${forzato ?? ''}|${blocchi?.[p.id] ?? ''}`;
    // il cerchio non ha poligono: per lui l'ingombro è il diametro, e basta
    const poli = poligonoDiPiazzamento(p);
    const gia = cacheMaschere.get(chiaveP);
    if (gia) return gia;
    const fuori: Maschere = [];
    // i quarti di giro rispettano già venatura e cerchi: se il pezzo è
    // bloccato su un verso solo, non lo si sblocca allargando gli angoli
    const quarti = rotazioniPer(p);
    const forma = formaDi(p);
    // il verso messo a mano vince sul calcolo: si prova SOLO quello (con la
    // venatura non si lascia forzare, la fibra comanda — come nell'altro
    // motore)
    const versi =
      forzato !== null
        ? [forzato]
        : blocchi && blocchi[p.id] !== undefined && quarti.length > 1
          ? [blocchi[p.id]]
          : modo === 'quarti' || quarti.length <= 1 || forma === 'rett' || forma === 'cerchio'
            ? quarti
          : modo === 'obliqui'
              ? orientazioniPer(p)
              : versiParalleli(p);
    for (const r of versi) {
      const mk = maschera(p, r);
      // Fin dove può arrivare la cella d'appoggio. Il vincolo che conta è in
      // millimetri — il pezzo gonfiato deve stare dentro bW×bH — quello a
      // celle serve solo a non scrivere fuori dalla riga del bitmap: si
      // prende il più stretto dei due.
      //
      // L'ingombro va preso sul pezzo DAVVERO RUOTATO. Scambiare larghezza e
      // altezza vale per i quarti di giro e basta: un rombo appoggiato su un
      // lato è largo 591, non 754 come il suo diamante, e prendendo il numero
      // sbagliato il pezzo dopo non poteva arrivargli accanto — l'incastro
      // che si vede a occhio non nasceva mai.
      const ruotato = poli ? ruotaPunti(poli, r) : null;
      const rw = (ruotato ? Math.max(...ruotato.map((q) => q[0])) : it.ingL) + 2 * pad;
      const rh = (ruotato ? Math.max(...ruotato.map((q) => q[1])) : it.ingA) + 2 * pad;
      const limX = Math.min(gridW - mk.m.w, Math.floor((bW - rw) / cs + 1e-9));
      const limY = Math.min(gridH - mk.m.h, Math.floor((bH - rh) / cs + 1e-9));
      fuori.push([r, mk, limX, limY]);
    }
    cacheMaschere.set(chiaveP, fuori);
    return fuori;
  };

  for (const it of istanze) {
    const tutte = maschereDi(it);
    // il giro di partenza: con quattro rotazioni si può cominciare da mezzo
    // giro, e a parità di posizione cambia quale verso viene appoggiato per
    // primo — è lì che nasce (o non nasce) l'incastro testa-coda
    const mezzo = seme > 0 ? Math.floor(tutte.length / 2) : 0;
    const maschere =
      mezzo > 0 ? [...tutte.slice(mezzo), ...tutte.slice(0, mezzo)] : tutte;
    const entraDaSolo = maschere.some(([, , limX, limY]) => limX >= 0 && limY >= 0);
    if (!entraDaSolo) {
      scartati.push(scarto(it));
      continue;
    }

    let piazzato = false;
    const nAperti = fogli.length;
    for (let si = 0; si <= nAperti && !piazzato; si++) {
      let foglio: Foglio;
      if (si === nAperti) {
        if (nAperti >= massimoFogli) break;
        foglio = {
          occ: new Uint32Array(wpr * gridH),
          posti: [],
          fallite: {},
          celleLibere: gridW * gridH
        };
        fogli.push(foglio);
      } else {
        foglio = fogli[si];
      }

      let best: { cx: number; cy: number; rot: number; mask: MascheraSagoma } | null = null;
      for (const [rot, mk, limX, limY] of maschere) {
        if (limX < 0 || limY < 0) continue;
        if (foglio.fallite[mk.chiave]) continue;
        if (mk.m.cells > foglio.celleLibere) {
          foglio.fallite[mk.chiave] = 1;
          continue;
        }
        const limitato = best !== null;
        const pos = cercaPosto(
          foglio.occ,
          wpr,
          limX + mk.m.w,
          limY + mk.m.h,
          mk.m,
          limitato ? best!.cy : gridH
        );
        if (pos) {
          // A parità di posizione si preferisce l'orientamento che avanza meno
          // sul fronte di scansione: il pacco resta compatto e lo spazio libero
          // più utilizzabile. Criterio scelto confrontando più politiche su
          // scenari reali (giri di trapezi e falde): non sostituirlo a intuito.
          if (
            !best ||
            pos.cy < best.cy ||
            (pos.cy === best.cy && pos.cx < best.cx) ||
            (pos.cy === best.cy && pos.cx === best.cx && mk.m.h < best.mask.h)
          ) {
            best = { cx: pos.cx, cy: pos.cy, rot, mask: mk.m };
          }
        } else if (!limitato) {
          foglio.fallite[mk.chiave] = 1;
        }
      }

      if (best) {
        segnaAt(foglio.occ, wpr, best.mask, best.cx, best.cy);
        foglio.celleLibere -= best.mask.cells;
        foglio.posti.push({ it, cx: best.cx, cy: best.cy, rot: best.rot, mask: best.mask });
        piazzato = true;
      }
    }
    if (!piazzato) scartati.push(scarto(it));
  }

  const lastre = fogli.map((f) => ({
    piazzamenti: f.posti.map((posto) =>
      piazzamentoDi(
        posto.it.pezzo,
        posto.it.chiave,
        posto.rot,
        // posizione della sagoma FINITA sulla lastra (margine compreso)
        gx0 + posto.cx * cs + pad,
        gy0 + posto.cy * cs + pad,
        abbondanza
      )
    )
  }));
  return { lastre, scartati, cella: cs };
}

/**
 * Il piazzamento nel formato dell'altro motore: x/y/larghezza/altezza sono
 * l'INGOMBRO con l'abbondanza (lama esclusa) — è il contratto su cui contano
 * segmenti, avanzi e statistiche — e i vertici della sagoma finita viaggiano
 * RELATIVI al piazzamento, così spostarlo lungo il rotolo non li rompe.
 */
function piazzamentoDi(
  p: PezzoNesting,
  chiave: string,
  rot: number,
  fx: number,
  fy: number,
  abbondanza: number
): Piazzamento {
  const mezzaAbb = abbondanza / 2;
  const base: Piazzamento = {
    x: fx - mezzaAbb,
    y: fy - mezzaAbb,
    larghezza: 0,
    altezza: 0,
    larghezzaFinita: p.larghezza,
    altezzaFinita: p.altezza,
    nome: p.nome,
    tinta: p.tinta,
    ruotato: rot === 90 || rot === 270,
    chiave,
    forma: formaDi(p),
    misura3Finita: p.misura3,
    verticiFiniti: p.vertici,
    rotazione: rot,
    areaVera: areaForma(p)
  };
  if (formaDi(p) === 'cerchio') {
    base.larghezza = p.larghezza + abbondanza;
    base.altezza = p.larghezza + abbondanza;
    base.altezzaFinita = p.larghezza;
    return base;
  }
  const punti = ruotaPunti(poligonoDiPiazzamento(p)!, rot);
  let rw = 0;
  let rh = 0;
  for (const q of punti) {
    if (q[0] > rw) rw = q[0];
    if (q[1] > rh) rh = q[1];
  }
  base.larghezza = rw + abbondanza;
  base.altezza = rh + abbondanza;
  // i vertici relativi al piazzamento sono la sagoma DI TAGLIO: la finita
  // gonfiata di mezza abbondanza per lato, come il rettangolo di sempre
  base.punti = sagomaDiTaglio(punti, mezzaAbb, base.larghezza, base.altezza);
  /**
   * IL CONTORNO VERO, quando il pezzo rientra.
   *
   * Si è piazzato nel suo riquadro — i conti di distanza valgono fra
   * convessi — ma la lama deve seguire lo scanso, e nel piano lo scanso si
   * deve vedere. Senza, un muro col gradino nel controsoffitto si taglierebbe
   * squadrato e in posa avanzerebbe.
   */
  const vero = contornoSagoma(p);
  if (vero && !poligonoSagoma(p)) {
    base.contorno = sagomaDiTaglio(ruotaPunti(vero, rot), mezzaAbb, base.larghezza, base.altezza);
  }
  return base;
}
