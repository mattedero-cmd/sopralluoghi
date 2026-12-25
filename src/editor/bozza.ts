import type { Punto, SottotipoQuota } from '../db/types';
import { distanza } from '../geometry/punti';

/**
 * LA BOZZA: quello che si sta disegnando e non è ancora finito — il primo
 * punto di un rettangolo, tre angoli di una spezzata da cinque.
 *
 * Qui c'è solo la logica (cosa resta quando arriva il secondo dito, cosa va
 * via con «Annulla»): sta fuori dallo Stage perché si possa provare senza
 * uno schermo da toccare.
 */
export type Bozza =
  | { tipo: 'quota'; sottotipo: SottotipoQuota; p1: Punto; p2: Punto }
  | { tipo: 'freccia'; p1: Punto; p2: Punto }
  | { tipo: 'raggio'; centro: Punto; bordo: Punto }
  | { tipo: 'calibra'; p1: Punto; p2: Punto }
  | { tipo: 'rett'; p1: Punto; p2: Punto }
  | { tipo: 'disegno'; punti: number[] }
  | { tipo: 'callout'; inizio: Punto; corrente: Punto }
  | { tipo: 'angolo'; punti: Punto[] }
  | { tipo: 'quad'; punti: Punto[] }
  | { tipo: 'poli'; punti: Punto[]; lati: number }
  | { tipo: 'cerchio3p'; punti: Punto[] }
  | { tipo: 'piano'; punti: Punto[] }
  | { tipo: 'forLinea'; p1: Punto; p2: Punto }
  | { tipo: 'forRett'; p1: Punto; p2: Punto }
  | { tipo: 'forCerchio'; centro: Punto; bordo: Punto }
  | { tipo: 'forPoli'; punti: Punto[] }
  | { tipo: 'tecSmusso'; p1: Punto; p2: Punto }
  | null;

/** primo punto già fissato di una bozza a due punti */
export function puntoFisso(b: Bozza): Punto | null {
  if (!b) return null;
  switch (b.tipo) {
    case 'quota':
    case 'freccia':
    case 'calibra':
    case 'rett':
    case 'forLinea':
    case 'forRett':
    case 'tecSmusso':
      return b.p1;
    case 'raggio':
    case 'forCerchio':
      return b.centro;
    default:
      return null;
  }
}

/** aggiorna il secondo punto di una bozza a due punti */
export function conSecondoPunto(b: NonNullable<Bozza>, punto: Punto): NonNullable<Bozza> {
  switch (b.tipo) {
    case 'quota':
    case 'freccia':
    case 'calibra':
    case 'rett':
    case 'forLinea':
    case 'forRett':
    case 'tecSmusso':
      return { ...b, p2: punto };
    case 'raggio':
    case 'forCerchio':
      return { ...b, bordo: punto };
    default:
      return b;
  }
}

/** punti già posati di una bozza a più punti (null = non è di quel genere) */
function puntiPosati(b: Bozza): Punto[] | null {
  if (!b) return null;
  switch (b.tipo) {
    case 'angolo':
    case 'quad':
    case 'poli':
    case 'cerchio3p':
    case 'piano':
    case 'forPoli':
      return b.punti;
    default:
      return null;
  }
}

/**
 * IL GESTO IN CORSO NON VALE, quello già fatto sì.
 *
 * Arriva il secondo dito — si vuole guardare più da vicino — e il punto che il
 * primo stava cercando si lascia perdere. I punti già posati restano: fra un
 * angolo e l'altro di una finestra si ingrandisce sempre, e una spezzata che
 * ricomincia da capo a ogni zoom non si chiude mai.
 */
export function senzaIlGesto(b: Bozza): Bozza {
  if (!b) return null;
  // mano libera e riquadro di dettaglio esistono solo finché il dito è giù
  if (b.tipo === 'disegno' || b.tipo === 'callout') return null;
  const fisso = puntoFisso(b);
  return fisso ? conSecondoPunto(b, fisso) : b;
}

/** «Annulla» mentre si disegna: va via l'ultimo punto posato, e solo quello */
export function senzaUltimoPunto(b: Bozza): Bozza {
  const posati = puntiPosati(b);
  if (!b || !posati || posati.length <= 1) return null;
  return { ...b, punti: posati.slice(0, -1) } as Bozza;
}

/** quanti punti sono già fissati: 0 = non c'è niente in sospeso */
export function quantiPosati(b: Bozza): number {
  return puntiPosati(b)?.length ?? (puntoFisso(b) ? 1 : 0);
}

/**
 * Un altro tocco sullo stesso punto non è un altro punto: è il doppio tocco
 * che scappa col dito, e lascerebbe nella forma un lato di pochi millimetri.
 */
export function giaPosato(posati: readonly Punto[], punto: Punto, minimo: number): boolean {
  return posati.some((q) => distanza(q, punto) < minimo);
}
