/**
 * LA BUSSOLA DEL TELEFONO per l'esposizione dei vetri (dicembre 2026).
 *
 * Si tiene il telefono IN PIANO con la parte alta verso l'esterno dell'edificio, perpendicolare al
 * vetro: da dentro si punta fuori attraverso il vetro, da fuori si dà la schiena al vetro. Così la
 * direzione è la stessa dai due lati, ed è quella che la bussola del telefono legge bene su tutti e
 * due i sistemi: su iPhone `webkitCompassHeading`, su Android l'evento assoluto (360° − alpha).
 *
 * Le letture di un paio di secondi si mediano sul cerchio (la media di 359° e 1° è 0°, non 180°) e
 * la dispersione dice se la bussola è disturbata (telai in alluminio, travi): oltre 15° si avvisa.
 * Si aggiunge la declinazione magnetica del Trentino (circa +4°): la bussola dà il nord magnetico,
 * il sole segue quello geografico.
 */
import type { Esposizione } from '../db/types';

/** Declinazione magnetica in Trentino, gradi verso Est (circa 4° nel 2026). */
export const DECLINAZIONE_TRENTINO = 4;

/** Oltre questa dispersione (gradi) la lettura non è affidabile. */
export const DISPERSIONE_MASSIMA = 15;

/** Oltre questa inclinazione (gradi) il telefono non è abbastanza in piano. */
export const INCLINAZIONE_MASSIMA = 35;

export const normalizza = (g: number) => ((g % 360) + 360) % 360;

/**
 * La direzione verso cui punta la parte alta del telefono, in gradi dal nord magnetico (in senso
 * orario), o null se l'evento non la dice (sensore assente o non assoluto).
 */
export function direzioneDaEvento(e: {
  webkitCompassHeading?: number | null;
  alpha?: number | null;
  absolute?: boolean;
}): number | null {
  if (typeof e.webkitCompassHeading === 'number' && Number.isFinite(e.webkitCompassHeading))
    return normalizza(e.webkitCompassHeading);
  if (e.absolute && typeof e.alpha === 'number' && Number.isFinite(e.alpha))
    return normalizza(360 - e.alpha);
  return null;
}

/** Quanto è inclinato il telefono rispetto al piano (gradi), dai due angoli del sensore. */
export function inclinazione(e: { beta?: number | null; gamma?: number | null }): number | null {
  if (typeof e.beta !== 'number' || typeof e.gamma !== 'number') return null;
  return Math.max(Math.abs(e.beta), Math.abs(e.gamma));
}

/** Media circolare e dispersione (gradi) di una serie di letture. */
export function mediaCircolare(gradi: number[]): { media: number; dispersione: number } | null {
  if (!gradi.length) return null;
  const r = Math.PI / 180;
  const x = gradi.reduce((t, g) => t + Math.cos(g * r), 0) / gradi.length;
  const y = gradi.reduce((t, g) => t + Math.sin(g * r), 0) / gradi.length;
  const lunghezza = Math.hypot(x, y);
  if (lunghezza < 1e-9) return null;
  // deviazione standard circolare: sqrt(-2 ln R), in gradi
  const dispersione = Math.sqrt(Math.max(0, -2 * Math.log(Math.min(1, lunghezza)))) / r;
  return { media: normalizza(Math.atan2(y, x) / r), dispersione };
}

/** Dal nord magnetico al nord geografico. */
export const geografica = (magnetica: number, declinazione = DECLINAZIONE_TRENTINO) =>
  normalizza(magnetica + declinazione);

/** Il settore degli 8 (45° l'uno, centrati sulle direzioni) per un angolo in gradi. */
export function settore(gradi: number): Exclude<Esposizione, 'H'> {
  const S: Exclude<Esposizione, 'H'>[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return S[Math.round(normalizza(gradi) / 45) % 8];
}

/** I gradi del centro di un settore (per mostrare la direzione di una foto senza gradi). */
export function gradiDelSettore(e: Esposizione): number | null {
  const c: Record<Exclude<Esposizione, 'H'>, number> = {
    N: 0,
    NE: 45,
    E: 90,
    SE: 135,
    S: 180,
    SW: 225,
    W: 270,
    NW: 315
  };
  return e === 'H' ? null : c[e];
}
