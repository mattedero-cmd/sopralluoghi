/**
 * LA FORMA QUADRILATERA, COME LA VEDE LA PANNELLIZZAZIONE.
 *
 * Un telo si spezza lungo una retta: ha senso su una finestra o su una parete,
 * non su un pentagono. Qui una forma quotata a quattro angoli — la «quota
 * elemento» o un poligono di quattro vertici — viene letta in un modo solo:
 * i quattro angoli messi in verso (alto-sx, alto-dx, basso-dx, basso-sx), la
 * misura netta e la misura di taglio.
 *
 * È il traduttore fra il disegno sulla foto e il modello dei pannelli, e sta
 * apposta in un file suo: il disegno delle giunzioni, l'ambiente di modifica
 * e la distinta di taglio devono partire tutti dalle stesse quattro misure,
 * altrimenti la giunzione che si vede sulla foto non è quella che si taglia.
 */

import type { Annotazione, Punto, QuotaPoligono, SegmentoQuota, Unita } from '../db/types';
import {
  abbondanzaTotale,
  quadrilateroQuotaRett,
  segmentiPoligono,
  segmentoELato
} from '../db/types';
import { abbondanzaAlVertice, abbondanzaDelLato, haAbbondanze, latiDiTaglio, sbordiLati } from './abbondanze';
import { daMillimetri } from '../utils/format';
import { misureElemento } from './calibrazione';
import { sagomaPoligonoQuotato, sagomaTaglioPoligono } from './poligonoQuotato';
import type { Foto } from '../db/types';

/** quel poco della foto che serve a raddrizzare il disegno */
type CalibFoto = Pick<Foto, 'scala' | 'piano' | 'piani'>;
import { offsetPoligono, ordinaQuad, quadConvesso } from './punti';
import {
  fasciaDiPoligono,
  monotonoSullAsse,
  poligonoConvesso,
  poligonoSagoma,
  type MisureForma,
  type PuntoSagoma
} from './sagome';
import {
  giuntiValidi,
  normalizzaPannellizzazione,
  pannelliDi,
  type AbbondanzeTelo,
  type AssePannelli,
  type Pannellizzazione,
  type Pannello
} from './pannelli';

export interface FormaQuadrilatera {
  /** angoli in ordine: alto-sx, alto-dx, basso-dx, basso-sx (px immagine) */
  quad: [Punto, Punto, Punto, Punto];
  /** misure a vista, senza abbondanze, nell'unità della forma */
  netta: { larghezza: number; altezza: number };
  /** misure DI TAGLIO: quelle che devono stare nella fascia del rotolo */
  taglio: { larghezza: number; altezza: number };
  /**
   * Quanto sborda l'abbondanza su ciascun lato. Non si può assumere
   * simmetrica: due centimetri ai lati e dieci sotto è il caso normale, non
   * l'eccezione, e i teli che ne escono sono di misure diverse.
   */
  abbondanze: { sinistra: number; destra: number; sopra: number; sotto: number };
  /**
   * LA SAGOMA VERA DEL VETRO, nel riquadro della forma: x da 0 a
   * `netta.larghezza`, y da 0 a `netta.altezza`, e i quattro angoli nello
   * stesso verso di `quad`. Su un rettangolo sono i quattro spigoli; su una
   * finestra sotto falda è il trapezio — ed è quello che si divide, perché
   * una giunzione cade sul vetro, non sul suo ingombro.
   */
  verticiNetti: [Punto, Punto, Punto, Punto];
  /**
   * LA SAGOMA DI TAGLIO: la stessa, gonfiata delle abbondanze. È una sola per
   * tutti — il tratteggio sulla foto, i teli, il pezzo intero, il foglio.
   */
  verticiTaglio: Punto[];
  /** vero quando i vertici sono soltanto i quattro spigoli del riquadro */
  rettangolare: boolean;
  unita: Unita;
}

/** i quattro lati misurati di un quadrilatero, `null` dove non è quotato */
export interface LatiQuad {
  alto: number | null;
  basso: number | null;
  sinistro: number | null;
  destro: number | null;
}

/**
 * Due misure prese sul campo sono «uguali» se differiscono meno di così: due
 * per mille più mezzo millimetro — DETTO NELL'UNITÀ DELLA FORMA. Era 0,05 per
 * tutti: mezzo millimetro in centimetri, ma cinque centimetri in metri, e una
 * falda da 2,10 e 2,14 m diventava un rettangolo.
 */
export const stessaMisura = (a: number, b: number, unita: Unita = 'cm') =>
  Math.abs(a - b) <= Math.max(a, b) * 0.002 + daMillimetri(0.5, unita);

/**
 * IL QUADRILATERO STORTO, ricostruito dai suoi quattro lati.
 *
 * Quattro lati NON bastano a determinare un quadrilatero: tenendoli tutti
 * uguali la figura si deforma come un telaio snodato. Serve un quinto numero,
 * ed è la diagonale.
 *
 * - se una diagonale è quotata, la forma è esatta: due triangoli per tre lati
 *   ciascuno, niente di dedotto;
 * - se non c'è, la si prende dal quadrilatero DISEGNATO sulla foto, riportato
 *   in scala sui lati misurati. I quattro lati restano quelli presi sul posto
 *   — il pezzo tagliato ha le misure giuste — e a essere stimata è solo la
 *   «pendenza» della figura, cioè la stessa cosa che l'app già ricava dal
 *   disegno quando una quota manca. Meglio comunque del rettangolo
 *   d'ingombro, che di lati sbagliati ne ha quattro.
 *
 * Torna i vertici col lato di base in basso (y verso il basso, come l'SVG),
 * o null se i lati non chiudono una figura convessa.
 */
export function quadDaLati(
  lati: { alto: number; basso: number; sinistro: number; destro: number },
  diagonale: number
): PuntoSagoma[] | null {
  const { alto, basso, sinistro, destro } = lati;
  if (!(alto > 0 && basso > 0 && sinistro > 0 && destro > 0 && diagonale > 0)) return null;
  // la diagonale deve chiudere tutti e due i triangoli
  const dentro = (d: number, a: number, b: number) => d > Math.abs(a - b) && d < a + b;
  if (!dentro(diagonale, basso, destro) || !dentro(diagonale, alto, sinistro)) return null;

  // base in basso: A = basso-sx, B = basso-dx; la diagonale va da A a P1
  const A: PuntoSagoma = [0, 0];
  const B: PuntoSagoma = [basso, 0];
  // P1 (alto-dx): a `destro` da B e a `diagonale` da A
  const x1 = (diagonale * diagonale - destro * destro + basso * basso) / (2 * basso);
  const y1q = diagonale * diagonale - x1 * x1;
  if (y1q <= 0) return null;
  const P1: PuntoSagoma = [x1, Math.sqrt(y1q)];
  // P0 (alto-sx): a `sinistro` da A e ad `alto` da P1 — dei due incroci si
  // prende quello dalla parte opposta alla base, se no la figura si ripiega
  const dx = P1[0] - A[0];
  const dy = P1[1] - A[1];
  const t = (sinistro * sinistro - alto * alto + diagonale * diagonale) / (2 * diagonale);
  const hq = sinistro * sinistro - t * t;
  if (hq <= 0) return null;
  const h = Math.sqrt(hq);
  const ux = dx / diagonale;
  const uy = dy / diagonale;
  const P0: PuntoSagoma = [A[0] + ux * t - uy * h, A[1] + uy * t + ux * h];

  // in coordinate SVG (y verso il basso) e col riquadro appoggiato in (0,0)
  const su = [A, B, P1, P0];
  const maxY = Math.max(...su.map((q) => q[1]));
  const minX = Math.min(...su.map((q) => q[0]));
  const punti = su.map((q): PuntoSagoma => [
    Math.round((q[0] - minX) * 1e6) / 1e6,
    Math.round((maxY - q[1]) * 1e6) / 1e6
  ]);
  return poligonoConvesso(punti) ? punti : null;
}

/**
 * IL TRAPEZIO CON UN FIANCO A PIOMBO E L'ALTRO OBLIQUO.
 *
 * Quotate le due basi e un fianco solo, la forma era sempre «isoscele»: la
 * differenza fra le basi divisa a metà. Ma la vetrata che finisce contro un
 * muro ha un fianco dritto e tutta la differenza dall'altra parte, e tagliata
 * isoscele lascia scoperto il vetro di mezzo dislivello. Da che parte sta la
 * differenza lo dice il disegno: se quasi tutta (oltre tre quarti) è da un
 * lato, l'altro fianco è a piombo. In mezzo resta isoscele, com'era: una foto
 * presa un po' di lato non deve cambiare la forma.
 *
 * `null` = non è questo il caso. Vertici come `quadDaLati`: basso-sx,
 * basso-dx, alto-dx, alto-sx.
 */
function trapezioConUnFiancoAPiombo(
  { alto, basso, sinistro, destro }: LatiQuad,
  disegno: [Punto, Punto, Punto, Punto]
): PuntoSagoma[] | null {
  if (alto === null || basso === null || (sinistro === null) === (destro === null)) return null;
  const [as, ad, bd, bs] = disegno;
  // quanto la base corta rientra da una parte e dall'altra, sul disegno
  const verso = basso > alto ? 1 : -1;
  const daSinistra = verso * (as.x - bs.x);
  const daDestra = verso * (bd.x - ad.x);
  const tutto = daSinistra + daDestra;
  if (!(tutto > 0)) return null;
  const quota = daSinistra / tutto;
  if (quota > 0.25 && quota < 0.75) return null;
  const piomboASinistra = quota <= 0.25;
  const D = Math.abs(basso - alto);
  const fianco = (sinistro ?? destro)!;
  const fiancoAPiombo = (sinistro !== null) === piomboASinistra;
  const h2 = fiancoAPiombo ? fianco * fianco : fianco * fianco - D * D;
  if (!(h2 > 0)) return null;
  const h = Math.sqrt(h2);
  const rientro = piomboASinistra ? 0 : D;
  return basso > alto
    ? [[0, h], [basso, h], [rientro + alto, 0], [rientro, 0]]
    : [[rientro, h], [rientro + basso, h], [alto, 0], [0, 0]];
}

/**
 * LA SAGOMA DI UN QUADRILATERO, LETTA DAI SUOI QUATTRO LATI.
 *
 * Il quadrilatero del sopralluogo ha un segmento quotato PER OGNI lato: le
 * due altezze della finestra sotto falda esistono già nei dati, vanno solo
 * lette prima del collasso a ingombro. Le regole, senza mai inventare:
 * - lati verticali diversi e basi uguali → trapezio rettangolo (base, h sx,
 *   h dx: la falda pende dal suo lato, e il verso si conserva);
 * - basi diverse e lati uguali → trapezio isoscele (B, b, h);
 * - quattro lati tutti quotati e nessuna coppia uguale → quadrilatero storto,
 *   ricostruito con la diagonale;
 * - in tutti gli altri casi `null`: è un rettangolo, o le misure non bastano.
 *
 * È l'unico posto dove si decide che forma ha un quadrilatero: la distinta di
 * taglio e l'ambiente di pannellizzazione leggono di qui, o disegnerebbero un
 * pezzo diverso da quello che si taglia.
 */
export function sagomaDaLati(
  lati: LatiQuad,
  diagonale: number | null,
  diagonaleQuotata: boolean,
  /** l'unità della forma, e il quadrilatero com'è disegnato (alto-sx … basso-sx) */
  opzioni: { unita?: Unita; disegno?: [Punto, Punto, Punto, Punto] } = {}
): MisureForma | null {
  const { alto, basso, sinistro, destro } = lati;
  const uguali = (a: number, b: number) => stessaMisura(a, b, opzioni.unita);

  if (sinistro !== null && destro !== null && !uguali(sinistro, destro)) {
    const base = alto ?? basso;
    const altraBase = basso ?? alto;
    // basi uguali (o una sola quotata): è la finestra sotto falda. Se anche
    // le basi sono diverse non è un trapezio — si prova il quadrilatero
    if (base !== null && (altraBase === null || uguali(base, altraBase))) {
      return {
        forma: 'trapezioR',
        larghezza: Math.max(base, altraBase ?? base),
        altezza: sinistro,
        misura3: destro
      };
    }
  } else if (alto !== null && basso !== null && !uguali(alto, basso)) {
    const h = sinistro ?? destro;
    // un fianco solo quotato: com'è fatto l'altro lo dice il disegno
    const vertici = opzioni.disegno ? trapezioConUnFiancoAPiombo(lati, opzioni.disegno) : null;
    if (vertici) return { forma: 'quad', larghezza: 0, altezza: 0, vertici };
    if (h !== null) {
      return {
        forma: 'trapezio',
        larghezza: Math.max(alto, basso),
        altezza: h,
        misura3: Math.min(alto, basso)
      };
    }
  }

  if (alto !== null && basso !== null && sinistro !== null && destro !== null) {
    // Lati opposti uguali a due a due: è un parallelogramma, e senza una
    // diagonale non c'è modo di sapere se è storto o dritto. Un elemento
    // quotato su tutti e quattro i lati è quasi sempre un rettangolo misurato
    // per bene, non un parallelogramma: si lascia rettangolo. Con la
    // diagonale quotata invece la forma è determinata e si può seguire.
    const paralleloDritto = uguali(alto, basso) && uguali(sinistro, destro);
    if (paralleloDritto && !diagonaleQuotata) return null;
    if (diagonale === null || !(diagonale > 0)) return null;
    const vertici = quadDaLati({ alto, basso, sinistro, destro }, diagonale);
    if (vertici) return { forma: 'quad', larghezza: 0, altezza: 0, vertici };
  }
  return null;
}

/**
 * LA DIAGONALE basso-sx → alto-dx del quadrilatero: quotata se c'è, altrimenti
 * ricavata dal disegno e riportata in scala sui lati misurati.
 *
 * `conAbbondanze` dice se si sta lavorando sulle misure di taglio (e allora
 * anche la diagonale porta le sue) o su quelle nette.
 */
export function diagonaleQuadrilatero(
  a: Annotazione,
  quad: [Punto, Punto, Punto, Punto],
  lati: LatiQuad,
  conAbbondanze: boolean
): { valore: number; quotata: boolean } | null {
  if (a.tipo !== 'quotaPoligono' || a.punti.length !== 4) return null;
  const { alto, basso, sinistro, destro } = lati;
  if (alto === null || basso === null || sinistro === null || destro === null) return null;
  const perVertice = quad.map((p) => a.punti.indexOf(p));
  if (perVertice.some((i) => i < 0)) return null;
  const quotata = segmentiPoligono(a).find(
    (sg) =>
      !segmentoELato(sg, 4) &&
      sg.valore !== null &&
      sg.valore > 0 &&
      ((sg.da === perVertice[3] && sg.a === perVertice[1]) ||
        (sg.da === perVertice[1] && sg.a === perVertice[3]))
  );
  if (quotata) {
    return {
      valore: quotata.valore! + (conAbbondanze ? abbondanzaTotale(quotata) : 0),
      quotata: true
    };
  }
  /**
   * UNO SPIGOLO DICHIARATO A SQUADRO DÀ LA DIAGONALE, con Pitagora.
   *
   * Quattro lati non bastano a determinare un quadrilatero: tenendoli tutti
   * uguali la figura si deforma come un telaio snodato, e serve un quinto
   * numero. Finora quel numero, quando non era quotato, veniva dal DISEGNO —
   * l'unica cosa dedotta in tutta la forma. Ma se uno dei due spigoli che la
   * diagonale scavalca è dichiarato a novanta, il quinto numero non si deduce
   * più: è l'ipotenusa dei due lati che lo formano, e il disegno non serve.
   *
   * La diagonale va da basso-sinistra (3) ad alto-destra (1): la scavalcano lo
   * spigolo alto-sinistra (0), fra il lato sinistro e quello alto, e quello
   * basso-destra (2), fra il basso e il destro.
   */
  const retti = new Set(a.angoliRetti ?? []);
  if (retti.has(perVertice[0])) {
    return { valore: Math.hypot(sinistro, alto), quotata: false };
  }
  if (retti.has(perVertice[2])) {
    return { valore: Math.hypot(basso, destro), quotata: false };
  }

  // dal disegno: la diagonale disegnata, riportata in scala sui lati misurati
  // (media dei quattro rapporti, così un lato storto pesa poco)
  const dis = (i: number, j: number) => Math.hypot(quad[i].x - quad[j].x, quad[i].y - quad[j].y);
  const coppie: Array<[number, number]> = [
    [dis(0, 1), alto],
    [dis(1, 2), destro],
    [dis(2, 3), basso],
    [dis(3, 0), sinistro]
  ];
  const scale = coppie.filter(([d]) => d > 0).map(([d, m]) => m / d);
  if (scale.length === 0) return null;
  return {
    valore: dis(3, 1) * (scale.reduce((x, y) => x + y, 0) / scale.length),
    quotata: false
  };
}

/** i quattro spigoli del riquadro, la sagoma di ripiego */
function riquadro(L: number, A: number): [Punto, Punto, Punto, Punto] {
  return [
    { x: 0, y: 0 },
    { x: L, y: 0 },
    { x: L, y: A },
    { x: 0, y: A }
  ];
}

/**
 * I QUATTRO ANGOLI VERI, alto-sx, alto-dx, basso-dx, basso-sx, col riquadro
 * appoggiato in (0,0).
 *
 * SONO LE MISURE, NON SI STIRANO. Una volta la sagoma veniva portata a forza
 * dentro «lato più lungo × lato più alto»: su una falda quotata anche
 * sull'obliquo il lato più lungo È l'obliquo, e una finestra larga 100 veniva
 * divisa in due teli da 70,7; su una finestra fuori squadro, che pende oltre
 * la sua base, i teli uscivano invece più stretti del vetro. Quanto è larga
 * la finestra lo dice la finestra.
 */
function verticiDellaSagoma(
  sagoma: MisureForma | null,
  lati: LatiQuad
): [Punto, Punto, Punto, Punto] | null {
  const poly = sagoma ? poligonoSagoma(sagoma) : null;
  if (!sagoma || !poly || poly.length !== 4) return null;
  let ordine: PuntoSagoma[];
  if (sagoma.forma === 'trapezio') {
    // si descrive sempre con la base grande in basso: se sulla finestra è in
    // alto va rovesciato, o i teli si contano dal fondo
    const [as, ad, bd, bs] = poly;
    ordine =
      (lati.alto ?? 0) > (lati.basso ?? 0)
        ? [[bs[0], as[1]], [bd[0], ad[1]], [ad[0], bd[1]], [as[0], bs[1]]]
        : poly;
  } else {
    // falda e quadrilatero nascono dalla base: basso-sx, basso-dx, alto-dx, alto-sx
    ordine = [poly[3], poly[2], poly[1], poly[0]];
  }
  const minX = Math.min(...ordine.map((q) => q[0]));
  const minY = Math.min(...ordine.map((q) => q[1]));
  const punti = ordine.map((q) => ({ x: q[0] - minX, y: q[1] - minY }));
  // una figura intrecciata o degenere non si può riportare sulla foto
  return quadConvesso(punti) ? (punti as [Punto, Punto, Punto, Punto]) : null;
}

/**
 * LA SAGOMA DI TAGLIO: la sagoma del vetro gonfiata delle abbondanze.
 *
 * Ogni lato si sposta in fuori del suo sbordo e i lati si reincontrano dove si
 * incrociano: su un rettangolo tornano i quattro spigoli allargati, su una
 * falda l'obliquo resta obliquo — che è poi il pezzo che esce dalla macchina.
 */
export function sagomaDiTaglioQuad(
  vertici: Punto[],
  abbondanze: { sinistra: number; destra: number; sopra: number; sotto: number }
): Punto[] {
  if (vertici.length !== 4) return vertici.map((p) => ({ ...p }));
  // lato i = da vertici[i] a vertici[i+1]: alto, destro, basso, sinistro
  return offsetPoligono(vertici, [
    abbondanze.sopra,
    abbondanze.destra,
    abbondanze.sotto,
    abbondanze.sinistra
  ]);
}

/** la coordinata che corre lungo l'asse di divisione: x se verticale, y se no */
const asseDi = (a: AssePannelli): 0 | 1 => (a === 'verticale' ? 0 : 1);

/** un poligono reale ritagliato fra due quote dell'asse di divisione */
export function fasciaSagoma(poly: Punto[], asse: AssePannelli, da: number, a: number): Punto[] {
  return fasciaDiPoligono(
    poly.map((p): [number, number] => [p.x, p.y]),
    asseDi(asse),
    da,
    a
  ).map(([x, y]) => ({ x, y }));
}

/**
 * I DUE BORDI della sagoma alla quota `u` dell'asse: da dove a dove c'è
 * materiale.
 *
 * Su un rettangolo sono sempre 0 e l'altezza, e infatti nessuno se n'è mai
 * accorto. Su una finestra sotto falda no: la giunzione va dal davanzale
 * all'obliquo, e disegnarla tutta intera la farebbe uscire dal vetro.
 */
export function bordiSagoma(poly: Punto[], asse: AssePannelli, u: number): { da: number; a: number } | null {
  const i = asseDi(asse);
  const co = (p: Punto) => (i === 0 ? p.x : p.y);
  const tr = (p: Punto) => (i === 0 ? p.y : p.x);
  /**
   * QUANDO UN LATO STA SULLA LINEA DI TAGLIO: la tolleranza del banco, non
   * quella della macchina.
   *
   * Un montante disegnato a dito su una foto non viene mai perfettamente a
   * piombo: un pixel di disegno su una parete di tre metri e mezzo sono tre
   * millimetri di pendenza, e la sagoma ricostruita se li porta dietro. Con un
   * milionesimo di tolleranza quel montante non era più «parallelo al taglio»,
   * e il telo di bordo si ritrovava misurato dove la parete finisce in punta:
   * ZERO centimetri di traverso, scritto nell'ambiente di divisione.
   *
   * Si guarda quindi quanto il lato CORRE lungo l'asse rispetto a tutto il
   * pezzo: sotto l'uno per cento è un lato di testa, e il telo che gli si
   * appoggia è lungo quanto lui. Un lato davvero obliquo — una falda — corre
   * per mezzo pezzo e non ci casca.
   */
  const coordinate = poly.map(co);
  const tolleranza = Math.max(1e-9, (Math.max(...coordinate) - Math.min(...coordinate)) * 0.01);
  const valori: number[] = [];
  for (let k = 0; k < poly.length; k++) {
    const p1 = poly[k];
    const p2 = poly[(k + 1) % poly.length];
    const c1 = co(p1);
    const c2 = co(p2);
    if (Math.abs(c1 - c2) < tolleranza) {
      // lato di testa: conta solo se la linea di taglio passa proprio di lì
      if (Math.abs(c1 - u) < tolleranza || Math.abs(c2 - u) < tolleranza) {
        valori.push(tr(p1), tr(p2));
      }
      continue;
    }
    const t = (u - c1) / (c2 - c1);
    if (t < -1e-9 || t > 1 + 1e-9) continue;
    valori.push(tr(p1) + (tr(p2) - tr(p1)) * t);
  }
  if (valori.length < 2) return null;
  return { da: Math.min(...valori), a: Math.max(...valori) };
}

/**
 * true se su questa forma la pannellizzazione ha un senso.
 *
 * Un telo si spezza lungo una retta, e questo si fa su qualunque forma chiusa
 * convessa: una finestra, una parete, una parete sotto falda a cinque lati.
 * Dai cinque lati in su il tasto non compariva affatto — la divisione si
 * poteva fare solo dalla pagina del nesting, cioè dopo, quando la foto con il
 * disegno non si vede più. Se poi le misure non bastano a ricostruire la
 * forma, il tasto c'è ma spento: lo dice `formaDaDividere`, non questa.
 */
export function ePannellizzabile(a: Annotazione): boolean {
  if (a.tipo === 'quotaRett') return true;
  return a.tipo === 'quotaPoligono' && a.punti.length >= 4 && !a.soloEtichetta;
}

/**
 * Le quattro misure della forma, o null se non è un quadrilatero misurato.
 *
 * Senza le misure scritte non si pannellizza: dividere in teli vuol dire
 * decidere dei centimetri, e i centimetri stanno nelle quote, non nel disegno.
 */
export function formaQuadrilatera(a: Annotazione): FormaQuadrilatera | null {
  if (a.tipo === 'quotaRett') {
    const m = misureElemento(a);
    const larghezza = massimo(m.baseSup, m.baseInf);
    const altezza = massimo(m.latoSx, m.latoDx);
    if (larghezza === null || altezza === null) return null;
    const misure = { larghezza, altezza };
    /**
     * LA QUOTA ELEMENTO non ha quote per lato, quindi non ha nemmeno
     * abbondanze per lato: quello che può avere è l'abbondanza PERIMETRALE,
     * un numero solo tutt'attorno. È il caso più comune di tutti — «dammene
     * due in giro» su una finestra — e prima qui non c'era posto per dirlo.
     */
    const giro = Math.max(0, a.abbPerimetro ?? 0);
    const abbondanze = { sinistra: giro, destra: giro, sopra: giro, sotto: giro };
    return {
      quad: quadrilateroQuotaRett(a),
      netta: misure,
      taglio: { larghezza: larghezza + 2 * giro, altezza: altezza + 2 * giro },
      abbondanze,
      // la quota elemento resta un rettangolo in tutta l'app — distinta di
      // taglio compresa — e qui non può dire il contrario
      verticiNetti: riquadro(larghezza, altezza),
      verticiTaglio: sagomaDiTaglioQuad(riquadro(larghezza, altezza), abbondanze),
      rettangolare: true,
      unita: a.unita
    };
  }

  if (a.tipo !== 'quotaPoligono' || a.punti.length !== 4 || a.soloEtichetta) return null;

  const quad = ordinaQuad(a.punti);
  // dalla posizione nel verso (0 alto-sx … 3 basso-sx) all'indice del vertice
  // com'è scritto nell'annotazione: i segmenti quotati parlano quella lingua
  const indice = quad.map((p) => a.punti.indexOf(p));
  if (indice.some((i) => i < 0)) return null;

  const segmenti = segmentiPoligono(a);
  const lato = (da: number, aVertice: number) =>
    segmenti.find(
      (s) =>
        (s.da === indice[da] && s.a === indice[aVertice]) ||
        (s.da === indice[aVertice] && s.a === indice[da])
    ) ?? null;

  const alto = lato(0, 1);
  const destro = lato(1, 2);
  const basso = lato(2, 3);
  const sinistro = lato(3, 0);

  const valore = (s: typeof alto) => (s && s.valore !== null && s.valore > 0 ? s.valore : null);

  /**
   * L'abbondanza di un lato AL VERTICE indicato.
   *
   * Su un segmento le due abbondanze stanno ai suoi estremi, e quale sia
   * «inizio» dipende da come il lato è stato tracciato: si guarda a quale
   * vertice corrisponde, non all'ordine in cui è scritto.
   */
  const abbondanzaAl = (s: typeof alto, verticeOrdinato: number): number => {
    if (!s) return 0;
    if (s.da === indice[verticeOrdinato]) return s.abbInizio ?? 0;
    if (s.a === indice[verticeOrdinato]) return s.abbFine ?? 0;
    return 0;
  };

  const larghezza = massimo(valore(alto), valore(basso));
  const altezza = massimo(valore(sinistro), valore(destro));
  if (larghezza === null || altezza === null) return null;

  /**
   * L'ingombro di taglio lungo un asse, e da che parte sborda.
   *
   * Comanda il LATO PIÙ LUNGO con le sue abbondanze, non la somma di tutte:
   * in un trapezio la base corta abbondata di cinque per parte può restare
   * dentro l'ingombro della base lunga, e sommarle darebbe un pezzo più
   * grande di quello che si taglia davvero. È la stessa regola della distinta
   * (`ingombroTaglio`): le due misure devono coincidere sempre.
   */
  const asse = (
    netto: number,
    lati: Array<{ s: typeof alto; primo: number; secondo: number }>
  ): { taglio: number; prima: number; dopo: number } => {
    let taglioMax = netto;
    for (const l of lati) {
      const v = valore(l.s);
      if (v === null) continue;
      taglioMax = Math.max(taglioMax, v + abbondanzaTotale(l.s!));
    }
    // di quanto si sborda ai due capi: lo dice il lato che determina
    // l'ingombro, non uno qualunque
    let prima = 0;
    let dopo = 0;
    for (const l of lati) {
      const v = valore(l.s);
      if (v === null || v + abbondanzaTotale(l.s!) < taglioMax) continue;
      prima = Math.max(prima, abbondanzaAl(l.s, l.primo));
      dopo = Math.max(dopo, abbondanzaAl(l.s, l.secondo));
    }
    // l'ingombro comanda: se il lato che lo determina è più corto del netto,
    // le sue abbondanze non allargano oltre. Si riportano in proporzione, così
    // netto + prima + dopo fa sempre l'ingombro
    const extra = taglioMax - netto;
    const somma = prima + dopo;
    if (somma <= 0) return { taglio: taglioMax, prima: 0, dopo: 0 };
    const scala = extra / somma;
    return { taglio: taglioMax, prima: prima * scala, dopo: dopo * scala };
  };

  // in larghezza i capi sono sinistra (vertici 0 e 3) e destra (1 e 2);
  // in altezza sono sopra (0 e 1) e sotto (3 e 2)
  const orizzontale = asse(larghezza, [
    { s: alto, primo: 0, secondo: 1 },
    { s: basso, primo: 3, secondo: 2 }
  ]);
  const verticale = asse(altezza, [
    { s: sinistro, primo: 0, secondo: 3 },
    { s: destro, primo: 1, secondo: 2 }
  ]);

  // LA SAGOMA VERA, dalle stesse quattro misure nette: due altezze diverse
  // sono una falda, due basi diverse un trapezio, quattro lati tutti diversi
  // un quadrilatero storto. Il ripiego è il riquadro, cioè il rettangolo.
  const latiNetti: LatiQuad = {
    alto: valore(alto),
    basso: valore(basso),
    sinistro: valore(sinistro),
    destro: valore(destro)
  };
  const diagonale = diagonaleQuadrilatero(a, quad, latiNetti, false);
  const netti = verticiDellaSagoma(
    sagomaDaLati(latiNetti, diagonale?.valore ?? null, diagonale?.quotata ?? false, {
      unita: a.unita,
      disegno: quad
    }),
    latiNetti
  );
  const verticiNetti = netti ?? riquadro(larghezza, altezza);
  // il vetro è largo e alto quanto la sua sagoma, comunque siano state prese
  // le misure: un obliquo quotato è una misura giusta, ma non è la larghezza
  const netta = netti
    ? { larghezza: Math.max(...netti.map((p) => p.x)), altezza: Math.max(...netti.map((p) => p.y)) }
    : { larghezza, altezza };

  /**
   * L'ABBONDANZA SCRITTA SUL LATO — o quella perimetrale — è già uno sbordo
   * perpendicolare: il lato alto che sborda di due è esattamente «due sopra».
   * Si mette a confronto con quella che gli chiedono le misure dei vicini, e
   * vince la più grande: sono due modi di chiedere la stessa cosa, non due
   * richieste da sommare.
   */
  const suo = (s: typeof alto) => abbondanzaDelLato(a, s ?? undefined);
  const sinistra = Math.max(orizzontale.prima, suo(sinistro));
  const destra = Math.max(orizzontale.dopo, suo(destro));
  const sopra = Math.max(verticale.prima, suo(alto));
  const sotto = Math.max(verticale.dopo, suo(basso));

  const abbondanze = { sinistra, destra, sopra, sotto };
  return {
    quad,
    netta,
    taglio: {
      larghezza: netta.larghezza + sinistra + destra,
      altezza: netta.altezza + sopra + sotto
    },
    abbondanze,
    verticiNetti,
    verticiTaglio: sagomaDiTaglioQuad(verticiNetti, abbondanze),
    rettangolare: netti === null,
    unita: a.unita
  };
}

/**
 * IL CONTORNO DI TAGLIO di una finestra che NON è un rettangolo: falda,
 * trapezio, fuori squadro. In ordine alto-sx, alto-dx, basso-dx, basso-sx.
 *
 * Sommare le abbondanze alle misure va bene su un rettangolo. Sotto una falda
 * no: con due centimetri attorno il pezzo è più largo di due per parte, e
 * l'obliquo CONTINUA — la punta alta sale ancora, quella bassa scende.
 * Sommando si tagliava 104 × 104|204 dove serve 102,8|206,8, e all'angolo
 * alto restavano otto decimi di millimetro invece di due centimetri; su una
 * falda più ripida il vetro restava proprio scoperto. È lo stesso contorno
 * che si vede tratteggiato e che dividono i teli: il pezzo intero era
 * l'unico a farsi un conto suo.
 *
 * `null` se è un rettangolo, se non ha abbondanze, o se le due misure
 * opposte ne chiedono di diverse — un'altezza con dieci e l'altra senza: lì
 * comanda quello che è scritto su ciascuna, e se una manca lo dice l'avviso.
 */
export function contornoTaglioQuad(a: Annotazione): [Punto, Punto, Punto, Punto] | null {
  if (a.tipo !== 'quotaPoligono' || a.punti.length !== 4 || !haAbbondanze(a)) return null;
  const f = formaQuadrilatera(a);
  if (!f || f.rettangolare || f.verticiTaglio.length !== 4 || !abbondanzeConcordi(a, f.quad)) return null;
  return f.verticiTaglio as [Punto, Punto, Punto, Punto];
}

/** vero se le misure opposte chiedono la stessa abbondanza dalla stessa parte */
function abbondanzeConcordi(a: QuotaPoligono, quad: Punto[]): boolean {
  const indice = quad.map((p) => a.punti.indexOf(p));
  const segmenti = segmentiPoligono(a);
  const giro = Math.max(0, a.abbPerimetro ?? 0);
  /** l'abbondanza della misura fra due angoli, al primo dei due; null se non è quotata */
  const al = (i: number, j: number) => {
    const s = segmenti.find(
      (g) => (g.da === indice[i] && g.a === indice[j]) || (g.da === indice[j] && g.a === indice[i])
    );
    return s && s.valore !== null && s.valore > 0 ? Math.max(giro, abbondanzaAlVertice(s, indice[i])) : null;
  };
  const pari = (x: number | null, y: number | null) => x === null || y === null || Math.abs(x - y) < 1e-6;
  return (
    pari(al(0, 1), al(3, 2)) && // a sinistra, le due basi
    pari(al(1, 0), al(2, 3)) && // a destra
    pari(al(0, 3), al(1, 2)) && // sopra, le due altezze
    pari(al(3, 0), al(2, 1)) // sotto
  );
}

/** le misure del contorno di taglio, nel ruolo che hanno i lati della finestra */
function latiDelContorno([as, ad, bd, bs]: [Punto, Punto, Punto, Punto]): Record<keyof LatiQuad, number> {
  const larghezza = Math.max(ad.x, bd.x) - Math.min(as.x, bs.x);
  const altezza = Math.max(bs.y, bd.y) - Math.min(as.y, ad.y);
  const [piombo, piano] = [altezza * 1e-4, larghezza * 1e-4];
  const dist = (p: Punto, q: Punto) => Math.hypot(p.x - q.x, p.y - q.y);
  // la falda: due montanti a piombo. La «base» è quanto è larga, non l'obliquo
  if (Math.abs(as.x - bs.x) < piano && Math.abs(ad.x - bd.x) < piano) {
    return { alto: larghezza, basso: larghezza, sinistro: dist(as, bs), destro: dist(ad, bd) };
  }
  // il trapezio isoscele: il fianco quotato è la sua altezza
  const isoscele =
    Math.abs(as.y - ad.y) < piombo && Math.abs(bs.y - bd.y) < piombo &&
    Math.abs(Math.abs(as.x - bs.x) - Math.abs(ad.x - bd.x)) < Math.max(larghezza * 1e-3, piano);
  return {
    alto: dist(as, ad),
    basso: dist(bs, bd),
    sinistro: isoscele ? altezza : dist(as, bs),
    destro: isoscele ? altezza : dist(ad, bd)
  };
}

/**
 * I QUATTRO LATI DI TAGLIO di un quadrilatero, ciascuno per conto suo.
 *
 * È la risposta alla domanda «questa finestra è sotto falda?»: il sopralluogo
 * quota OGNI lato con la sua misura (un SegmentoQuota per lato), quindi
 * l'altezza sinistra e la destra esistono separate nei dati — vanno solo
 * lette prima che il collasso a ingombro (Math.max) le fonda. I valori sono
 * DI TAGLIO: misura scritta più le abbondanze del lato, nell'unità della
 * forma. `null` dove il lato non è quotato.
 */
export function latiQuadrilatero(
  a: Annotazione
): { alto: number | null; basso: number | null; sinistro: number | null; destro: number | null } | null {
  if (a.tipo !== 'quotaPoligono' || a.punti.length !== 4 || a.soloEtichetta) return null;
  const quad = ordinaQuad(a.punti);
  const indice = quad.map((p) => a.punti.indexOf(p));
  if (indice.some((i) => i < 0)) return null;
  const segmenti = segmentiPoligono(a);
  /**
   * LA MISURA DI TAGLIO di ogni lato la dà `latiDiTaglio`, un posto solo:
   * la legge anche il report, e due conti diversi vorrebbero dire che il
   * foglio e la macchina tagliano due pezzi diversi.
   *
   * Si guarda lato per lato apposta: su una finestra sotto falda l'altezza
   * sinistra e la destra sono due misure diverse, e l'abbondanza può stare
   * solo su una delle due. Collassarle qui vorrebbe dire tagliare il lato
   * corto come il lungo.
   */
  const tagli = latiDiTaglio(a);
  const contorno = contornoTaglioQuad(a);
  const veri = contorno ? latiDelContorno(contorno) : null;
  const taglio = (da: number, av: number): number | null => {
    const k = segmenti.findIndex(
      (s) =>
        (s.da === indice[da] && s.a === indice[av]) || (s.da === indice[av] && s.a === indice[da])
    );
    return k < 0 ? null : tagli[k];
  };
  const di = (nome: keyof LatiQuad, da: number, av: number) => {
    const sommato = taglio(da, av);
    return sommato !== null && veri ? veri[nome] : sommato;
  };
  return {
    alto: di('alto', 0, 1),
    basso: di('basso', 3, 2),
    sinistro: di('sinistro', 0, 3),
    destro: di('destro', 1, 2)
  };
}

/**
 * LA MISURA DI TAGLIO DI OGNI QUOTA, indicizzata come `segmentiPoligono`.
 *
 * È quella del pezzo che esce dalla macchina, e la leggono sia il foglio sia
 * il campo «Misura da tagliare» mentre si scrive l'abbondanza. Su un
 * rettangolo è la somma che si fa a mente; su una falda, un trapezio o una
 * parete col gradino si misura il contorno, perché lì la somma non torna.
 */
export function tagliDelleQuote(q: QuotaPoligono, foto?: CalibFoto | null): Array<number | null> {
  const contorno =
    q.punti.length < 5 ? null : sagomaTaglioPoligono(q, sagomaPoligonoQuotato(q, foto ?? null, false));
  const tagli = latiDiTaglio(q, contorno);
  const lati = contornoTaglioQuad(q) ? latiQuadrilatero(q) : null;
  if (!lati) return tagli;
  // ogni quota nel ruolo che ha sulla finestra
  const quad = ordinaQuad(q.punti).map((p) => q.punti.indexOf(p));
  const ruoli: Array<[number, number, number | null]> = [
    [0, 1, lati.alto],
    [3, 2, lati.basso],
    [0, 3, lati.sinistro],
    [1, 2, lati.destro]
  ];
  return segmentiPoligono(q).map((s, k) => {
    const r = ruoli.find(
      ([i, j]) => (s.da === quad[i] && s.a === quad[j]) || (s.da === quad[j] && s.a === quad[i])
    );
    return r && r[2] !== null ? r[2] : tagli[k];
  });
}

/**
 * L'ABBONDANZA ZOPPA: un lato abbondato e il suo opposto no.
 *
 * Il modello dell'abbondanza sulla foto è a QUATTRO NUMERI — sinistra, destra,
 * sopra, sotto — e su ogni asse comanda il lato che determina l'ingombro. È
 * una semplificazione che regge finché i due lati dello stesso asse sono
 * trattati uguale, e non regge quando uno è abbondato e l'altro no: il
 * contorno tratteggiato che si vede sulla foto viene disegnato con
 * l'abbondanza del lato lungo anche dalla parte del corto, e la dimenticanza
 * diventa invisibile. Succede facile proprio dove fa più danno: due finestre
 * sotto falda gemelle, richiamate con lo specchio, e su una delle due altezze
 * l'abbondanza non è stata messa.
 *
 * I dati, quelli, sono giusti: il lato corto esce corto, il pezzo si taglia
 * corto, e in posa non c'è niente da rifilare. Quello che manca è qualcuno che
 * lo dica. Questa funzione lo dice: torna i lati che hanno l'abbondanza mentre
 * il loro opposto ne è senza. Vuoto = niente da segnalare.
 *
 * NON è un errore: a volte un lato va davvero a filo — contro un muro, dentro
 * una guida. È una cosa da guardare, e va detta come tale.
 */
export function abbondanzeZoppe(
  a: Annotazione
): Array<{ lato: 'alto' | 'basso' | 'sinistro' | 'destro'; abbondato: number; opposto: number }> {
  if (a.tipo !== 'quotaPoligono' || a.punti.length !== 4 || a.soloEtichetta) return [];
  const quad = ordinaQuad(a.punti);
  const indice = quad.map((p) => a.punti.indexOf(p));
  if (indice.some((i) => i < 0)) return [];
  const segmenti = segmentiPoligono(a);
  const lato = (da: number, av: number) =>
    segmenti.find(
      (s) => (s.da === indice[da] && s.a === indice[av]) || (s.da === indice[av] && s.a === indice[da])
    ) ?? null;
  const quotato = (s: SegmentoQuota | null) => (s && s.valore !== null && s.valore > 0 ? s : null);
  const coppie: Array<[
    'alto' | 'basso' | 'sinistro' | 'destro',
    SegmentoQuota | null,
    SegmentoQuota | null
  ]> = [
    ['alto', quotato(lato(0, 1)), quotato(lato(2, 3))],
    ['basso', quotato(lato(2, 3)), quotato(lato(0, 1))],
    ['sinistro', quotato(lato(3, 0)), quotato(lato(1, 2))],
    ['destro', quotato(lato(1, 2)), quotato(lato(3, 0))]
  ];
  const fuori: Array<{ lato: 'alto' | 'basso' | 'sinistro' | 'destro'; abbondato: number; opposto: number }> = [];
  // quanto materiale in più porta questo lato, comunque gli sia stato dato:
  // sulla misura o come sbordo del lato. Con un'abbondanza perimetrale ce
  // l'hanno tutti, e non c'è più niente di zoppo da segnalare
  const carico = (s: SegmentoQuota) => Math.max(abbondanzaTotale(s), abbondanzaDelLato(a, s));
  for (const [nome, mio, suo] of coppie) {
    // serve che tutti e due i lati siano quotati: un lato non quotato non ha
    // dimenticato niente, semplicemente non è stato misurato
    if (!mio || !suo) continue;
    const a1 = carico(mio);
    const a2 = carico(suo);
    if (a1 > 0 && a2 <= 0) fuori.push({ lato: nome, abbondato: a1, opposto: 0 });
  }
  return fuori;
}

/**
 * LA REGOLA DELL'ABBONDANZA sta in `./abbondanze`, un posto solo per tutti.
 * Qui si ri-esporta perché è di qui che la leggevano il disegno sulla foto e
 * la distinta, e non c'è ragione di farli cambiare porta.
 */
export { abbondanzaAlVertice, abbondanzaDelLato, latiDiTaglio, sbordiLati };

/**
 * LA FORMA QUOTATA COME LA VEDE LA PANNELLIZZAZIONE, a qualunque numero di lati.
 *
 * `formaQuadrilatera` qui sopra legge quello che ha quattro angoli — la quota
 * elemento e il poligono di quattro vertici — e lo legge con le sue regole: i
 * quattro lati, la diagonale, la falda, il trapezio. Quelle regole non si
 * toccano, e per quattro angoli questa funzione passa di là.
 *
 * Da cinque lati in su comandano le stesse due idee, generalizzate: le MISURE
 * scritte fanno la forma (`sagomaPoligonoQuotato`) e il DISEGNO la gira. Una
 * parete sotto falda si divide in teli come una finestra, e prima si poteva
 * farlo solo dalla pagina del nesting: sulla foto, dove il pezzo è stato
 * disegnato e quotato, il tasto non compariva.
 *
 * È l'unico punto da cui leggono tutti e tre — l'ambiente di divisione, le
 * giunzioni disegnate sulla foto e la distinta di taglio — perché la giunzione
 * che si vede deve essere quella che si taglia.
 */
export interface FormaDaDividere {
  /** il contorno DISEGNATO sulla foto, vertice per vertice (px immagine) */
  contorno: Punto[];
  /** misure a vista, senza abbondanze, nell'unità della forma */
  netta: { larghezza: number; altezza: number };
  /** misure DI TAGLIO: quelle che devono stare nella fascia del rotolo */
  taglio: { larghezza: number; altezza: number };
  /** quanto sborda l'abbondanza sui quattro lati del riquadro */
  abbondanze: { sinistra: number; destra: number; sopra: number; sotto: number };
  /** la sagoma vera nel riquadro della forma, nell'ordine di `contorno` */
  verticiNetti: Punto[];
  /** la sagoma DI TAGLIO: la vera, gonfiata delle abbondanze di ogni lato */
  verticiTaglio: Punto[];
  /** vero quando i vertici sono soltanto i quattro spigoli del riquadro */
  rettangolare: boolean;
  unita: Unita;
}

export function formaDaDividere(
  a: Annotazione,
  foto?: CalibFoto | null
): FormaDaDividere | null {
  // QUATTRO ANGOLI: le regole di sempre, intatte
  if (a.tipo === 'quotaRett' || (a.tipo === 'quotaPoligono' && a.punti.length === 4)) {
    const f = formaQuadrilatera(a);
    if (!f) return null;
    return {
      contorno: f.quad.map((p) => ({ ...p })),
      netta: f.netta,
      taglio: f.taglio,
      abbondanze: f.abbondanze,
      verticiNetti: f.verticiNetti.map((p) => ({ ...p })),
      verticiTaglio: f.verticiTaglio.map((p) => ({ ...p })),
      rettangolare: f.rettangolare,
      unita: f.unita
    };
  }

  if (a.tipo !== 'quotaPoligono' || a.punti.length < 5 || a.soloEtichetta) return null;

  const netta = sagomaPoligonoQuotato(a, foto ?? null, false);
  if (!netta?.vertici) return null;
  const verticiNetti = netta.vertici.map(([x, y]) => ({ x, y }));
  /**
   * ANCHE UNA PARETE RIENTRANTE SI DIVIDE, se le sue fasce restano intere.
   *
   * Il gradino di un controsoffitto fa rientrare la forma, e una forma
   * rientrante non si può dividere alla cieca: da una U una fascia uscirebbe
   * in due ritagli staccati. Ma un muro col gradino non è una U — ogni
   * verticale lo attraversa una volta sola — e quelle pareti sono la
   * normalità in una stanza: rifiutarle vorrebbe dire rimandarle tutte al
   * rettangolo d'ingombro.
   *
   * Si chiede quindi la cosa che serve davvero: che su ALMENO un asse il
   * contorno sia fatto di due creste. Su quale dei due si possa poi dividere
   * lo controlla chi sceglie l'asse (`pannelliDellaForma`).
   */
  if (
    !poligonoConvesso(netta.vertici) &&
    !monotonoSullAsse(netta.vertici, 0) &&
    !monotonoSullAsse(netta.vertici, 1)
  ) {
    return null;
  }

  // la sagoma di taglio: ogni lato spostato in fuori di quanto dicono le
  // abbondanze — le sue e quelle dei vicini. La calcola `sagomaTaglioPoligono`,
  // lo stesso che la mette nella distinta: quello che si vede dev'essere
  // quello che si taglia
  const taglio = sagomaTaglioPoligono(a, netta);
  const verticiTaglio = taglio
    ? taglio.map(([x, y]) => ({ x, y }))
    : verticiNetti.map((p) => ({ ...p }));

  // l'ingombro di taglio è il riquadro della sagoma gonfiata, e le abbondanze
  // del riquadro sono di quanto sborda da quello netto su ciascun lato
  const xs = verticiTaglio.map((p) => p.x);
  const ys = verticiTaglio.map((p) => p.y);
  const minX = Math.min(...xs, 0);
  const minY = Math.min(...ys, 0);
  const maxX = Math.max(...xs, netta.larghezza);
  const maxY = Math.max(...ys, netta.altezza);

  return {
    contorno: a.punti.map((p) => ({ ...p })),
    netta: { larghezza: netta.larghezza, altezza: netta.altezza },
    taglio: { larghezza: maxX - minX, altezza: maxY - minY },
    abbondanze: {
      sinistra: -minX,
      destra: maxX - netta.larghezza,
      sopra: -minY,
      sotto: maxY - netta.altezza
    },
    verticiNetti,
    verticiTaglio,
    rettangolare: false,
    unita: a.unita
  };
}

/** la pannellizzazione applicata a una forma, se c'è e se regge */
export function pannellizzazioneDi(a: Annotazione): Pannellizzazione | null {
  if (a.tipo === 'quotaRett' || a.tipo === 'quotaPoligono') return a.pannelli ?? null;
  return null;
}

export interface PannelliForma {
  forma: FormaDaDividere;
  /** la pannellizzazione RISANATA: è questa che comanda, non quella salvata */
  pann: Pannellizzazione;
  /**
   * Le giunzioni che contano davvero, dentro il pezzo e in ordine. Chi disegna
   * deve usare queste: una giunzione salvata e poi finita fuori — perché la
   * misura è cambiata — non ha un telo suo, e disegnarla lascerebbe una riga
   * verde che non corrisponde a niente.
   */
  giunti: number[];
  pannelli: Pannello[];
  /** misura DEL VETRO lungo l'asse di divisione: è lei che si divide */
  totale: number;
  /** l'altra misura del vetro */
  trasversale: number;
  /** le abbondanze attorno al vetro, viste dall'asse */
  abbondanze: AbbondanzeTelo;
}

/**
 * I teli di una forma pannellizzata, misure di taglio comprese.
 *
 * `foto` serve soltanto alle forme da cinque lati in su, dove la sagoma si
 * ricostruisce dalle misure e il piano di riferimento raddrizza il disegno da
 * cui si ricava il resto. Chi ce l'ha la passa: l'editor, la distinta. Chi
 * disegna le primitive la riceve dalle opzioni.
 */
export function pannelliDellaForma(
  a: Annotazione,
  foto?: CalibFoto | null
): PannelliForma | null {
  const salvata = pannellizzazioneDi(a);
  if (!salvata) return null;
  const forma = formaDaDividere(a, foto);
  if (!forma) return null;
  // un salvataggio vecchio o arrivato da un altro dispositivo può contenere di
  // tutto: si risana PRIMA di leggere l'asse, o si sceglierebbe la misura da
  // dividere con una regola e l'asse con un'altra
  const asse = salvata.asse === 'orizzontale' ? 'orizzontale' : 'verticale';
  const verticale = asse === 'verticale';
  /**
   * SU QUESTO ASSE le fasce restano pezzi interi? Su una forma rientrante
   * dipende dal verso: un muro col gradino nel soffitto si divide in teli
   * verticali senza problemi, ma tagliarlo in fasce ORIZZONTALI darebbe una
   * fascia in due pezzi staccati — e due pezzi staccati non sono un telo.
   */
  const sagoma = forma.verticiNetti.map((p): [number, number] => [p.x, p.y]);
  if (!poligonoConvesso(sagoma) && !monotonoSullAsse(sagoma, verticale ? 0 : 1)) return null;
  // SI DIVIDE IL VETRO: le giunzioni sono posizioni sull'elemento finito
  const totale = verticale ? forma.netta.larghezza : forma.netta.altezza;
  const pann = normalizzaPannellizzazione(salvata, totale);
  if (!pann) return null;
  const trasversale = verticale ? forma.netta.altezza : forma.netta.larghezza;
  const abbondanze = abbondanzeSullAsse(forma, asse);
  const pannelli = pannelliDi(totale, trasversale, pann, abbondanze);
  if (pannelli.length <= 1) return null;
  return {
    forma,
    pann,
    giunti: giuntiValidi(pann.giunti, totale),
    pannelli,
    totale,
    trasversale,
    abbondanze
  };
}

/** le abbondanze della forma, girate nel verso dell'asse di divisione */
export function abbondanzeSullAsse(
  forma: Pick<FormaDaDividere, 'abbondanze'>,
  asse: Pannellizzazione['asse']
): AbbondanzeTelo {
  const a = forma.abbondanze;
  return asse === 'verticale'
    ? { inizio: a.sinistra, fine: a.destra, trasversaleInizio: a.sopra, trasversaleFine: a.sotto }
    : { inizio: a.sopra, fine: a.sotto, trasversaleInizio: a.sinistra, trasversaleFine: a.destra };
}

function massimo(a: number | null, b: number | null): number | null {
  const valori = [a, b].filter((v): v is number => v !== null && v > 0);
  return valori.length ? Math.max(...valori) : null;
}
