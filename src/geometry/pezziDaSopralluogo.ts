/**
 * DAL SOPRALLUOGO ALLA DISTINTA DI TAGLIO.
 *
 * Le forme quotate sulle foto sono già i pezzi da produrre: qui diventano
 * rettangoli da impaginare, con la MISURA DI TAGLIO — quella reale più le
 * abbondanze inserite sulla foto — riportata in millimetri.
 *
 * Il nesting lavora su rettangoli: di ogni forma si prende l'ingombro, cioè
 * il rettangolo minimo che la contiene. Per un rettangolo è la forma stessa;
 * per un cerchio il quadrato del diametro di taglio; per un poligono il suo
 * ingombro reale, allungato dalle abbondanze dei lati.
 */

import type { Annotazione, Foto, Punto, QuotaPoligono, SegmentoQuota, Unita } from '../db/types';
import { abbondanzaTotale, segmentiPoligono, segmentoELato } from '../db/types';
import {
  abbondanzaAlVertice,
  diagonaliRomboTaglio,
  haAbbondanze,
  latiTriangoloTaglio,
  sbordiLati
} from './abbondanze';
import { misuraSegmento } from './calibrazione';
import { misureElemento } from './calibrazione';
import { nomeFormaPoligono, simboliPoligono } from './primitive';
import {
  contornoTaglioQuad,
  diagonaleQuadrilatero,
  formaQuadrilatera,
  latiQuadrilatero,
  pannelliDellaForma,
  sagomaDaLati
} from './formaQuadrilatera';
import {
  fasciaDiPoligono,
  misureDelRitaglio,
  sagomaSpeculare,
  type FormaPezzo,
  type MisureForma
} from './sagome';
import { ordinaQuad } from './punti';
import { sagomaPoligonoQuotato } from './poligonoQuotato';
import { codicePannello } from './nomenclatura';
import { inMillimetri } from '../utils/format';

export interface PezzoDaMisura {
  /** nome leggibile: etichetta o nota della forma, altrimenti il tipo */
  nome: string;
  /** misure DI TAGLIO in millimetri (reale + abbondanze): l'INGOMBRO */
  larghezza: number;
  altezza: number;
  quantita: number;
  /** vero se la forma aveva abbondanze inserite */
  conAbbondanze: boolean;
  /**
   * SAGOMA VERA del pezzo, quando le quote la descrivono per intero (mm di
   * taglio). Il nesting la usa per incastrare i pezzi invece di affiancarne
   * gli ingombri; assente = il pezzo è davvero un rettangolo, o le misure
   * non bastano a dire di più (e allora non si inventa niente).
   */
  sagoma?: SagomaTaglio;
  /** il materiale della forma (preset del lavoro): l'essenza in cui va tagliato */
  materialeId?: string;
  /**
   * Una misura manca («?») e quel lato è stato preso dal DISEGNO, in
   * proporzione: il pezzo c'è, ma prima di tagliarlo va misurato.
   */
  stimato?: boolean;
}

/** la forma con le sue misure, come la vuole il piano di taglio (mm) */
export interface SagomaTaglio {
  forma: FormaPezzo;
  /** d1: larghezza / Ø / base / diagonale maggiore / base maggiore */
  d1: number;
  /** d2: altezza / diagonale minore / h / altezza sinistra */
  d2: number;
  /** d3: base minore (trapezio isoscele) o altezza destra (trapezio rettangolo) */
  d3?: number;
  /** i vertici, quando la forma è un quadrilatero storto che tre misure non dicono */
  vertici?: Array<[number, number]>;
}


type CalibFoto = Pick<Foto, 'scala' | 'piano' | 'piani'>;

const mm = (v: number, u: Unita) => Math.round(inMillimetri(v, u) * 10) / 10;

/**
 * Ingombro reale di un poligono.
 *
 * Le misure di una forma vivono nelle QUOTE che ci si scrive sopra: una forma
 * può essere quotata benissimo su una foto mai calibrata, ed è il caso più
 * comune. Quindi l'ingombro si ricava dal disegno — che dà le proporzioni —
 * riportato in scala dalle misure scritte sui lati: un lato lungo 200 cm che
 * sul disegno misura 400 px dice che lì un pixel vale mezzo centimetro.
 *
 * La calibrazione della foto resta come ripiego, per le forme senza nemmeno
 * una misura scritta.
 */
function ingombroPoligono(
  punti: Punto[],
  segmenti: Array<{ da: number; a: number; valore: number | null }>,
  foto: CalibFoto,
  unita: Unita
): { larghezza: number; altezza: number } | null {
  if (punti.length < 2) return null;
  const xs = punti.map((p) => p.x);
  const ys = punti.map((p) => p.y);
  const largPx = Math.max(...xs) - Math.min(...xs);
  const altPx = Math.max(...ys) - Math.min(...ys);
  if (largPx <= 0 && altPx <= 0) return null;

  // scala ricavata dalle quote: separata per i lati orizzontali e verticali,
  // così una foto in prospettiva non falsa la direzione meno rappresentata
  const oriz: number[] = [];
  const vert: number[] = [];
  for (const s of segmenti) {
    if (s.valore === null || s.valore <= 0) continue;
    const p1 = punti[s.da];
    const p2 = punti[s.a];
    if (!p1 || !p2) continue;
    const dx = Math.abs(p2.x - p1.x);
    const dy = Math.abs(p2.y - p1.y);
    const px = Math.hypot(dx, dy);
    if (px < 1e-6) continue;
    (dx >= dy ? oriz : vert).push(s.valore / px);
  }
  const media = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
  const fx = media(oriz) ?? media(vert);
  const fy = media(vert) ?? media(oriz);

  if (fx !== null && fy !== null) {
    const larghezza = largPx * fx;
    const altezza = altPx * fy;
    if (larghezza > 0 && altezza > 0) return { larghezza, altezza };
  }

  // nessuna quota sui lati: si prova con la calibrazione della foto
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const larghezza = misuraSegmento({ x: x0, y: y0 }, { x: x1, y: y0 }, foto, unita);
  const altezza = misuraSegmento({ x: x0, y: y0 }, { x: x0, y: y1 }, foto, unita);
  if (larghezza === null || altezza === null || larghezza <= 0 || altezza <= 0) return null;
  return { larghezza, altezza };
}

/** misura di taglio di un segmento: valore scritto + abbondanze */
function taglioSegmento(s: SegmentoQuota): number | null {
  if (s.valore === null || s.valore <= 0) return null;
  return s.valore + abbondanzaTotale(s);
}

/**
 * INGOMBRO DALLE MISURE SCRITTE, la stessa fonte del report.
 *
 * Un pezzo si taglia b × h: quanto è largo e alto sul disegno non conta, e
 * anzi inganna, perché la forma è tracciata a mano su una foto in prospettiva.
 * Il rettangolo quotato «b 140 · h 220 con +2 e +2 di lato e +10 sotto» è un
 * pezzo da 144 × 230 cm esatti, non 141,4 × 229,8.
 *
 * Si riconosce la forma come nel report e si leggono i lati per quello che
 * dicono. Restituisce null quando le misure non bastano — poligoni irregolari,
 * lati non quotati — e allora l'ingombro si ricava dal disegno.
 */
function ingombroDaQuote(q: QuotaPoligono): { larghezza: number; altezza: number } | null {
  const segs = segmentiPoligono(q);
  const n = q.punti.length;
  const forma = nomeFormaPoligono(q);

  // QUADRILATERO: larghezza e altezza si leggono dalla posizione dei lati —
  // sopra/sotto e fianchi — non dal simbolo scritto. Così scambiare a mano i
  // nomi di base e altezza cambia la nomenclatura e non il pezzo da tagliare.
  if (n === 4 && forma !== 'Rombo') {
    // ingombro e sagoma dalla STESSA ricostruzione, o il pezzo non conterrebbe
    // la propria punta
    const contorno = contornoTaglioQuad(q);
    if (contorno) {
      const xs = contorno.map((p) => p.x);
      const ys = contorno.map((p) => p.y);
      return { larghezza: Math.max(...xs) - Math.min(...xs), altezza: Math.max(...ys) - Math.min(...ys) };
    }
    const f = formaQuadrilatera(q);
    if (f) return { larghezza: f.taglio.larghezza, altezza: f.taglio.altezza };
  }

  // TRIANGOLO: i tre lati bastano a costruirlo. Si taglia appoggiato sul lato
  // più lungo, quindi l'ingombro è quel lato per l'altezza relativa.
  if (forma === 'Triangolo') {
    const v = latiTriangoloTaglio(q);
    if (!v) return null;
    const [a, b, c] = v;
    const sp = (a + b + c) / 2;
    const q2 = sp * (sp - a) * (sp - b) * (sp - c);
    if (q2 <= 0) return null; // lati che non chiudono un triangolo
    const base = Math.max(a, b, c);
    return { larghezza: base, altezza: (2 * Math.sqrt(q2)) / base };
  }

  const simboli = simboliPoligono(q);
  const larghezze: number[] = [];
  const altezze: number[] = [];
  const diagonali: number[] = [];
  segs.forEach((s, i) => {
    const v = taglioSegmento(s);
    if (v === null) return;
    if (!segmentoELato(s, n)) {
      diagonali.push(v);
      return;
    }
    // il simbolo del report dice già a che asse appartiene il lato: b/B in
    // larghezza, h/H in altezza (i pedici del quadrilatero non cambiano nulla)
    const sim = (simboli[i] ?? '').replace(/[₀-₉0-9]/g, '');
    if (sim === 'b' || sim === 'B') larghezze.push(v);
    else if (sim === 'h' || sim === 'H') altezze.push(v);
    else {
      // simbolo scritto a mano: si guarda come il lato è disegnato
      const p1 = q.punti[s.da];
      const p2 = q.punti[s.a];
      if (!p1 || !p2) return;
      (Math.abs(p2.x - p1.x) >= Math.abs(p2.y - p1.y) ? larghezze : altezze).push(v);
    }
  });

  // ROMBO: sta dentro il rettangolo delle sue diagonali
  if (forma === 'Rombo' && diagonali.length === 2) {
    const d = diagonaliRomboTaglio(q, diagonali);
    return { larghezza: Math.max(...d), altezza: Math.min(...d) };
  }

  // rettangolo, trapezio, quadrilatero: il lato più lungo per ciascun verso
  if (larghezze.length > 0 && altezze.length > 0) {
    return { larghezza: Math.max(...larghezze), altezza: Math.max(...altezze) };
  }
  return null;
}

/** il trapezio isoscele col suo nome (B, b, altezza), quando il contorno lo è */
function misureTrapezioIsoscele(c: Punto[]): MisureForma | null {
  if (c.length !== 4) return null;
  const [as, ad, bd, bs] = c;
  const L = Math.max(ad.x, bd.x) - Math.min(as.x, bs.x);
  const H = Math.max(bs.y, bd.y) - Math.min(as.y, ad.y);
  const piane = Math.abs(as.y - ad.y) < H * 1e-6 && Math.abs(bs.y - bd.y) < H * 1e-6;
  const [sx, dx] = [as.x - bs.x, bd.x - ad.x];
  if (!piane || Math.abs(sx) < L * 1e-3 || Math.abs(sx - dx) > L * 1e-3) return null;
  const [sopra, sotto] = [ad.x - as.x, bd.x - bs.x];
  return { forma: 'trapezio', larghezza: Math.max(sopra, sotto), altezza: H, misura3: Math.min(sopra, sotto) };
}

/**
 * LA SAGOMA VERA di una forma quotata, se le misure la descrivono.
 *
 * Il quadrilatero del sopralluogo ha un segmento quotato PER OGNI lato: le
 * due altezze della finestra sotto falda esistono già nei dati, vanno solo
 * lette prima del collasso a ingombro. Le regole, senza mai inventare:
 * - lati verticali diversi e basi uguali → trapezio rettangolo (base, h sx,
 *   h dx: la falda pende dal suo lato, e il verso si conserva);
 * - basi diverse e lati uguali → trapezio isoscele (B, b, h);
 * - diverse tutte e due le coppie → nessuna sagoma: resta l'ingombro, perché
 *   un quadrilatero qualunque non è fra le forme che il taglio sa trattare;
 * - il triangolo diventa sagoma con i TRE lati misurati, isoscele o storto
 *   che sia: tre lati sono già la forma, non c'è niente da dedurre;
 * - il cerchio è sempre sagoma: il diametro basta.
 * Valori nell'unità della forma; la conversione in mm la fa chi chiama.
 */
function sagomaDaQuote(
  a: Annotazione
): { forma: FormaPezzo; d1: number; d2: number; d3?: number; vertici?: Array<[number, number]> } | null {
  if (a.tipo === 'quotaRaggio') {
    const diametro = a.modo === 'diametro' ? a.valore : a.valore === null ? null : a.valore * 2;
    if (diametro === null || diametro <= 0) return null;
    const lato = diametro + 2 * (a.margine ?? 0);
    return { forma: 'cerchio', d1: lato, d2: lato };
  }
  if (a.tipo !== 'quotaPoligono') return null;
  const segs = segmentiPoligono(a);
  const n = a.punti.length;
  const forma = nomeFormaPoligono(a);

  if (forma === 'Rombo') {
    const diagonali = segs
      .filter((s) => !segmentoELato(s, n))
      .map((s) => (s.valore !== null && s.valore > 0 ? s.valore + abbondanzaTotale(s) : null));
    if (diagonali.length === 2 && diagonali.every((d): d is number => d !== null)) {
      const d = diagonaliRomboTaglio(a, diagonali);
      return { forma: 'rombo', d1: Math.max(...d), d2: Math.min(...d) };
    }
    return null;
  }

  if (forma === 'Triangolo') {
    const v = latiTriangoloTaglio(a);
    if (!v) return null;
    const [l1, l2, l3] = v.slice().sort((x, y) => y - x);
    // tre lati misurati BASTANO a costruire il triangolo, storto o no: non
    // c'è niente da inventare. Prima si chiedeva l'isoscele e un triangolo
    // qualunque finiva nel piano di taglio come rettangolo d'ingombro,
    // buttando via metà del materiale sotto la sua ipotenusa.
    if (!(l1 + l2 > l3 && l1 + l3 > l2 && l2 + l3 > l1)) return null;
    return { forma: 'triangoloL', d1: l1, d2: l2, d3: l3 };
  }

  if (n === 4) {
    const lati = latiQuadrilatero(a);
    if (!lati) return null;
    // non è un rettangolo e ha delle abbondanze: si taglia il suo contorno
    // gonfiato, lo stesso che si vede tratteggiato e che dividono i teli
    const contorno = contornoTaglioQuad(a);
    if (contorno) {
      const m = misureTrapezioIsoscele(contorno) ?? misureDelRitaglio(contorno.map((p) => [p.x, p.y]));
      return m?.forma ? { forma: m.forma, d1: m.larghezza, d2: m.altezza, d3: m.misura3, vertici: m.vertici } : null;
    }
    // Le regole stanno tutte in `sagomaDaLati`: la falda, il trapezio
    // isoscele e il quadrilatero storto — la finestra fuori squadro, che
    // senza la diagonale non sarebbe determinata. Qui si passano le misure
    // DI TAGLIO, perché è il pezzo che si taglia.
    const quad = formaQuadrilatera(a)?.quad;
    const diagonale = quad ? diagonaleQuadrilatero(a, quad, lati, true) : null;
    const m = sagomaDaLati(lati, diagonale?.valore ?? null, diagonale?.quotata ?? false, {
      unita: a.unita,
      disegno: quad
    });
    if (!m || !m.forma) return null;
    return { forma: m.forma, d1: m.larghezza, d2: m.altezza, d3: m.misura3, vertici: m.vertici };
  }
  return null;
}

/** base e altezza SCRITTE di un quadrilatero, ognuna `null` se nessuno dei suoi due lati è quotato */
function latiScritti(q: QuotaPoligono): { larghezza: number | null; altezza: number | null } {
  const quad = ordinaQuad(q.punti).map((p) => q.punti.indexOf(p));
  const di = (coppie: Array<[number, number]>) => {
    const valori = segmentiPoligono(q)
      .filter((s) => coppie.some(([i, j]) => (s.da === quad[i] && s.a === quad[j]) || (s.da === quad[j] && s.a === quad[i])))
      .map((s) => s.valore ?? 0);
    return Math.max(0, ...valori) || null;
  };
  return { larghezza: di([[0, 1], [3, 2]]), altezza: di([[0, 3], [1, 2]]) };
}

/**
 * INGOMBRO DI TAGLIO di una forma, in millimetri.
 *
 * È il rettangolo minimo da cui ricavare il pezzo, abbondanze comprese. Vale
 * per i tre tipi di forma chiusa; per tutto il resto (quote lineari, angoli,
 * testi) restituisce null, perché non sono pezzi da tagliare.
 */
export function ingombroTaglio(
  a: Annotazione,
  foto: CalibFoto
): { larghezza: number; altezza: number; conAbbondanze: boolean; sagoma?: SagomaTaglio; stimato?: boolean } | null {
  if (a.tipo === 'quotaRett') {
    const m = misureElemento(a);
    // di un trapezio o di un quadrilatero si prende l'ingombro: il lato
    // più lungo in orizzontale e quello più lungo in verticale
    const larg = Math.max(m.baseSup ?? 0, m.baseInf ?? 0);
    const alt = Math.max(m.latoSx ?? 0, m.latoDx ?? 0);
    if (larg <= 0 || alt <= 0) return null;
    // la quota elemento non ha quote per lato, ma l'abbondanza perimetrale
    // sì: due centimetri attorno sono quattro in larghezza e quattro in altezza
    const giro = Math.max(0, a.abbPerimetro ?? 0);
    return {
      larghezza: mm(larg + 2 * giro, a.unita),
      altezza: mm(alt + 2 * giro, a.unita),
      conAbbondanze: giro > 0
    };
  }

  if (a.tipo === 'quotaRaggio') {
    const diametro = a.modo === 'diametro' ? a.valore : a.valore === null ? null : a.valore * 2;
    if (diametro === null || diametro <= 0) return null;
    const margine = a.margine ?? 0;
    // l'ingombro resta il quadrato; la sagoma dice che dentro c'è un cerchio
    const lato = diametro + 2 * margine;
    return {
      larghezza: mm(lato, a.unita),
      altezza: mm(lato, a.unita),
      conAbbondanze: margine > 0,
      sagoma: { forma: 'cerchio', d1: mm(lato, a.unita), d2: mm(lato, a.unita) }
    };
  }

  if (a.tipo === 'quotaPoligono') {
    const segs = segmentiPoligono(a);
    const conAbb = haAbbondanze(a);

    /**
     * CINQUE LATI O PIÙ: la parete sotto falda che non è un quadrilatero.
     *
     * Non ha un nome e si descrive per vertici. Sagoma e ingombro vengono
     * dalla STESSA ricostruzione, o il pezzo piazzato non conterrebbe la
     * propria forma — e il motore piazzerebbe sopra il vuoto che crede suo.
     */
    if (a.punti.length >= 5) {
      const sag = sagomaPoligonoQuotato(a, foto, true);
      if (sag?.vertici) {
        const l = mm(sag.larghezza, a.unita);
        const h = mm(sag.altezza, a.unita);
        return {
          larghezza: l,
          altezza: h,
          conAbbondanze: conAbb,
          sagoma: {
            forma: 'quad',
            d1: l,
            d2: h,
            vertici: sag.vertici.map((q): [number, number] => [
              mm(q[0], a.unita),
              mm(q[1], a.unita)
            ])
          }
        };
      }
    }

    // prima le misure scritte: sono quelle che finiscono sul report e che
    // l'artigiano ha davvero preso
    const daQuote = ingombroDaQuote(a);
    if (daQuote) {
      const s = sagomaDaQuote(a);
      return {
        larghezza: mm(daQuote.larghezza, a.unita),
        altezza: mm(daQuote.altezza, a.unita),
        conAbbondanze: conAbb,
        sagoma: s
          ? {
              forma: s.forma,
              d1: mm(s.d1, a.unita),
              d2: mm(s.d2, a.unita),
              d3: s.d3 === undefined ? undefined : mm(s.d3, a.unita),
              vertici: s.vertici?.map(
                (q): [number, number] => [mm(q[0], a.unita), mm(q[1], a.unita)]
              )
            }
          : undefined
      };
    }

    const ing = ingombroPoligono(a.punti, segs, foto, a.unita);
    if (!ing) return null;
    // UNA MISURA MANCA. Quella scritta resta quella scritta — la base da 100
    // diventava 116 perché si misurava l'ingombro del disegno storto — e
    // l'altra viene dal disegno: è una stima, e il pezzo lo porta scritto
    const lati4 = a.punti.length === 4 ? latiScritti(a) : null;
    if (lati4?.larghezza) ing.larghezza = lati4.larghezza;
    if (lati4?.altezza) ing.altezza = lati4.altezza;
    // anche uno zero, scritto per sbaglio, è una misura che manca
    const presa = (s: { valore: number | null }) => (s.valore ?? 0) > 0;
    const stimato = segs.some((s) => !presa(s)) && segs.some(presa);
    // NIENTE QUOTE: l'ingombro lo dà la foto, e sopra ci si mette quel che si
    // sa delle abbondanze. Quelle sulla misura allungano i lati — quelle dei
    // lati orizzontali entrano nella larghezza, quelle dei verticali
    // nell'altezza; l'abbondanza perimetrale allarga da tutte e due le parti
    let extraL = 0;
    let extraA = 0;
    if (a.punti.length === 4) {
      // su quattro lati si sa di quanto sborda ognuno, il suo compreso: la
      // stessa regola del pezzo misurato per intero
      const sbordi = sbordiLati(a, abbondanzaAlVertice);
      const quad = ordinaQuad(a.punti).map((p) => a.punti.indexOf(p));
      const di = (i: number, j: number) => sbordi[(quad[i] + 1) % 4 === quad[j] ? quad[i] : quad[j]];
      extraL = di(0, 3) + di(1, 2);
      extraA = di(0, 1) + di(3, 2);
    } else {
      for (const s of segs) {
        const tot = abbondanzaTotale(s);
        if (tot <= 0 || !segmentoELato(s, a.punti.length)) continue;
        const p1 = a.punti[s.da];
        const p2 = a.punti[s.a];
        if (!p1 || !p2) continue;
        const orizzontale = Math.abs(p2.x - p1.x) >= Math.abs(p2.y - p1.y);
        if (orizzontale) extraL = Math.max(extraL, tot);
        else extraA = Math.max(extraA, tot);
      }
      const giro = Math.max(0, a.abbPerimetro ?? 0);
      extraL += 2 * giro;
      extraA += 2 * giro;
    }
    return {
      larghezza: mm(ing.larghezza + extraL, a.unita),
      altezza: mm(ing.altezza + extraA, a.unita),
      conAbbondanze: extraL > 0 || extraA > 0,
      ...(stimato ? { stimato: true } : {})
    };
  }

  return null;
}

/** un telo di una forma pannellizzata, in millimetri di taglio */
export interface PannelloTaglio {
  /** progressivo dal lato di riferimento, da 1 */
  indice: number;
  larghezza: number;
  altezza: number;
  /** la forma vera del telo, quando l'elemento non è un rettangolo */
  sagoma?: SagomaTaglio;
}


/**
 * Il telo ritagliato, nelle misure con cui il taglio lo chiama.
 *
 * Il riconoscimento della forma sta in `misureDelRitaglio`, che è lo stesso
 * per il sopralluogo e per il piano di taglio: lo stesso pezzo non può
 * chiamarsi in due modi a seconda di dove lo si guarda.
 */
function sagomaDelTelo(poly: Array<[number, number]>): SagomaTaglio | null {
  const m = misureDelRitaglio(poly);
  if (!m) return null;
  return {
    forma: m.forma ?? 'quad',
    d1: m.larghezza,
    d2: m.altezza,
    d3: m.misura3,
    vertici: m.vertici?.map((q): [number, number] => [q[0], q[1]])
  };
}

/**
 * I TELI DI UNA FORMA PANNELLIZZATA, PRONTI PER IL TAGLIO.
 *
 * Nel piano di taglio deve arrivare quello che si taglia davvero: se la
 * parete è divisa in quattro teli, quattro righe con le loro misure — non una
 * parete intera che nessuna bobina potrebbe contenere. Le misure comprendono
 * i sormonti, perché quelli si tagliano insieme al telo.
 */
export function pannelliTaglio(
  a: Annotazione,
  foto?: CalibFoto | null
): PannelloTaglio[] | null {
  const dati = pannelliDellaForma(a, foto);
  if (!dati) return null;
  const u = dati.forma.unita;
  const verticale = dati.pann.asse === 'verticale';

  /**
   * LA PANNELLIZZAZIONE DI UN ELEMENTO NON RETTANGOLARE.
   *
   * Le giunzioni restano quello che sono: posizioni lungo un asse, decise
   * sul vetro. Ma un telo di una finestra sotto falda NON è un rettangolo —
   * è il pezzo di trapezio compreso fra le sue due giunzioni, e tagliarlo
   * rettangolare vuol dire buttare il triangolo che avanza e ritrovarsi in
   * posa un telo che non copre.
   *
   * Si prende quindi la sagoma di taglio — gli angoli veri del vetro gonfiati
   * delle abbondanze, nelle STESSE coordinate in cui sono misurate le
   * giunzioni — e la si ritaglia fascia per fascia. È la stessa sagoma che si
   * vede nell'ambiente di pannellizzazione: quello che si guarda e quello che
   * si taglia devono essere lo stesso pezzo, e per non allontanarsi mai la
   * calcola un posto solo (`formaDaDividere`).
   */
  const forma = dati.forma;
  const poly: Array<[number, number]> | null = forma.rettangolare
    ? null
    : forma.verticiTaglio.map((q): [number, number] => [q.x, q.y]);
  const asse: 0 | 1 = verticale ? 0 : 1;

  return dati.pannelli.map((p) => {
    const ritagliato = poly ? fasciaDiPoligono(poly, asse, p.inizio, p.fine) : [];
    const sagoma = ritagliato.length >= 3 ? sagomaDelTelo(ritagliato) : null;
    if (sagoma) {
      const xs = ritagliato.map((q) => q[0]);
      const ys = ritagliato.map((q) => q[1]);
      return {
        indice: p.indice,
        // l'ingombro del telo è quello della sua sagoma, comunque sia girata
        larghezza: mm(Math.max(...xs) - Math.min(...xs), u),
        altezza: mm(Math.max(...ys) - Math.min(...ys), u),
        sagoma: {
          forma: sagoma.forma,
          d1: mm(sagoma.d1, u),
          d2: mm(sagoma.d2, u),
          d3: sagoma.d3 === undefined ? undefined : mm(sagoma.d3, u),
          vertici: sagoma.vertici?.map((q): [number, number] => [mm(q[0], u), mm(q[1], u)])
        }
      };
    }
    return {
      indice: p.indice,
      // `larghezza` del pannello è sempre lungo l'asse di divisione: sull'asse
      // orizzontale è l'altezza del pezzo, non la sua base
      larghezza: mm(verticale ? p.larghezza : p.altezza, u),
      altezza: mm(verticale ? p.altezza : p.larghezza, u)
    };
  });
}

/**
 * La sagoma di taglio RIBALTATA: la gemella dall'altra parte del colmo.
 *
 * Ribaltare non è girare — un trapezio rettangolo girato ha la falda sempre
 * dallo stesso lato — quindi il pezzo speculare è un pezzo diverso da
 * tagliare, non una seconda copia dello stesso.
 */
export function speculaSagomaTaglio(s: SagomaTaglio): SagomaTaglio {
  const m = sagomaSpeculare(sagomaComeMisure(s));
  return {
    forma: m.forma ?? s.forma,
    d1: m.larghezza,
    d2: m.altezza,
    d3: m.misura3,
    vertici: m.vertici?.map((q): [number, number] => [q[0], q[1]])
  };
}

/** la sagoma di taglio letta come misure di forma, per farne il poligono */
function sagomaComeMisure(s: SagomaTaglio) {
  return { forma: s.forma, larghezza: s.d1, altezza: s.d2, misura3: s.d3, vertici: s.vertici };
}

/**
 * I pezzi ricavati dalle annotazioni di una foto, per via diretta.
 *
 * Nomi elementari e una riga per forma: il percorso completo — con i codici,
 * le forme riconosciute e le famiglie di copie — passa da `pezziDaProgetto`,
 * che usa il motore del report.
 */
export function pezziDaAnnotazioni(
  annotazioni: Annotazione[],
  foto: CalibFoto
): PezzoDaMisura[] {
  const pezzi: PezzoDaMisura[] = [];
  for (const a of annotazioni) {
    const ing = ingombroTaglio(a, foto);
    if (!ing) continue;
    let nome: string;
    if (a.tipo === 'quotaRaggio') nome = nomeDi(undefined, a.nota, 'Cerchio');
    else if (a.tipo === 'quotaPoligono')
      nome = nomeDi(a.etichetta, undefined, `Poligono ${a.punti.length} lati`);
    else if (a.tipo === 'quotaRett')
      nome = nomeDi(a.etichetta, undefined, nomeForma(misureElemento(a).forma));
    else continue;
    // una forma divisa in teli entra nella distinta come i suoi teli
    const teli = pannelliTaglio(a, foto);
    if (teli) {
      for (const t of teli) {
        pezzi.push({
          nome: codicePannello(nome, t.indice - 1),
          larghezza: t.larghezza,
          altezza: t.altezza,
          quantita: 1,
          conAbbondanze: ing.conAbbondanze,
          sagoma: t.sagoma
        });
      }
      continue;
    }
    pezzi.push({
      nome,
      larghezza: ing.larghezza,
      altezza: ing.altezza,
      quantita: 1,
      conAbbondanze: ing.conAbbondanze,
      sagoma: ing.sagoma
    });
  }
  return pezzi;
}

/**
 * Perché da questo sopralluogo non è uscito nessun pezzo.
 *
 * Serve a dare una risposta invece di un vicolo cieco: una foto piena di
 * quote lineari è «tutta quotata» per chi l'ha fatta, ma non contiene forme
 * chiuse, e sono quelle a diventare pezzi.
 */
export interface DiagnosiPezzi {
  /** rettangoli, poligoni e cerchi trovati */
  formeChiuse: number;
  /** di quelle, quante non hanno misure utilizzabili */
  senzaMisura: number;
  /** quote lineari semplici: misurano, ma non delimitano un pezzo */
  quoteLineari: number;
  /** quote tecniche, angoli, testi, disegni… */
  altre: number;
}

export function diagnosiPezzi(annotazioni: Annotazione[], foto: CalibFoto): DiagnosiPezzi {
  const d: DiagnosiPezzi = { formeChiuse: 0, senzaMisura: 0, quoteLineari: 0, altre: 0 };
  for (const a of annotazioni) {
    if (a.tipo === 'quotaRett' || a.tipo === 'quotaPoligono' || a.tipo === 'quotaRaggio') {
      d.formeChiuse++;
      if (pezziDaAnnotazioni([a], foto).length === 0) d.senzaMisura++;
    } else if (a.tipo === 'quota') {
      d.quoteLineari++;
    } else {
      d.altre++;
    }
  }
  return d;
}

/** pezzi uguali per nome e misura raccolti in una riga sola */
export function raggruppaPezzi(pezzi: PezzoDaMisura[]): PezzoDaMisura[] {
  const mappa = new Map<string, PezzoDaMisura>();
  for (const p of pezzi) {
    // due pezzi con lo stesso ingombro ma forma diversa NON sono lo stesso
    // pezzo: un trapezio e il suo rettangolo si tagliano in modi diversi
    const sagoma = p.sagoma ? `|${p.sagoma.forma}:${p.sagoma.d1}×${p.sagoma.d2}×${p.sagoma.d3 ?? ''}` : '';
    // e due pezzi uguali di due materiali diversi sono due pezzi
    const chiave = `${p.materialeId ?? ''}|${p.nome}|${p.larghezza}×${p.altezza}${sagoma}${
      p.sagoma?.vertici ? '|' + p.sagoma.vertici.map((q) => q.join(',')).join(' ') : ''
    }`;
    const gia = mappa.get(chiave);
    if (gia) {
      gia.quantita += p.quantita;
      gia.conAbbondanze = gia.conAbbondanze || p.conAbbondanze;
    } else {
      mappa.set(chiave, { ...p });
    }
  }
  return [...mappa.values()];
}

function nomeDi(etichetta: string | undefined, nota: string | undefined, difetto: string): string {
  const e = etichetta?.trim();
  const n = nota?.trim();
  if (e && n) return `${difetto} ${e} — ${n}`;
  if (e) return `${difetto} ${e}`;
  if (n) return n;
  return difetto;
}

function nomeForma(f: string): string {
  if (f === 'rettangolo') return 'Rettangolo';
  if (f === 'trapezio') return 'Trapezio';
  return 'Quadrilatero';
}
