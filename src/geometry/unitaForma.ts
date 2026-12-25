import type { QuotaPoligono, Unita } from '../db/types';
import { segmentiPoligono } from '../db/types';
import { daMillimetri, inMillimetri } from '../utils/format';
import { arrotondaMisura } from './calibrazione';

/**
 * CAMBIARE UNITÀ A UNA FORMA.
 *
 * I numeri scritti a mano restano quelli: chi ha battuto 1200 con su «cm»
 * corregge l'etichetta, non la misura. Ma quelli che l'app ha MISURATO sulla
 * foto calibrata sono lunghezze vere, e una finestra di 95,2 cm passata ai
 * metri diventava una finestra di 95,2 metri. Quelle si convertono, e con
 * loro tutto quello che sulla forma è scritto nella stessa unità: abbondanze,
 * teli, distanze.
 */
export function formaInUnita(q: QuotaPoligono, unita: Unita): QuotaPoligono {
  if (q.unita === unita) return q;
  const nella = (v: number) => daMillimetri(inMillimetri(v, q.unita), unita);
  const misura = (v: number) => arrotondaMisura(nella(v), unita);
  // le abbondanze sono piccole: tenerne due cifre in metri farebbe di 3 mm zero
  const fine = (v: number | undefined) => (v === undefined ? v : Math.round(nella(v) * 1e4) / 1e4);
  return {
    ...q,
    unita,
    lati: undefined,
    offsetLati: undefined,
    segmenti: segmentiPoligono(q).map((s) => ({
      ...s,
      valore: s.valore === null ? null : misura(s.valore),
      abbInizio: fine(s.abbInizio),
      abbFine: fine(s.abbFine),
      abbLato: fine(s.abbLato)
    })),
    abbPerimetro: fine(q.abbPerimetro),
    ...(q.pannelli
      ? {
          pannelli: {
            ...q.pannelli,
            sormonto: fine(q.pannelli.sormonto) ?? 0,
            giunti: q.pannelli.giunti.map((g) => fine(g) ?? 0)
          }
        }
      : {}),
    ...(q.vincoli
      ? {
          vincoli: q.vincoli.map((v) =>
            v.tipo === 'distanza' && v.valore != null ? { ...v, valore: misura(v.valore) } : v
          )
        }
      : {})
  };
}

/**
 * LA FORMA DA CUI SI PRENDE LA SCALA («Usa come scala» su un lato).
 *
 * La misura appena scritta nel campo vale: è quella con cui si calibra, e
 * resta sul suo lato. E restano tutte le altre SCRITTE A MANO: col metro si
 * sono prese base e altezza, la base fa da scala per il resto della foto, e
 * l'altezza vera non può diventare quella stimata dai pixel. Si calcolano
 * solo i lati che una misura non ce l'hanno.
 */
export function formaPerLaScala(
  q: QuotaPoligono,
  indice: number,
  valore: number,
  unita: Unita
): QuotaPoligono {
  const dallApp = q.valoreAuto === true;
  const base = dallApp ? formaInUnita(q, unita) : { ...q, unita };
  return {
    ...base,
    segmenti: segmentiPoligono(base).map((s, i) =>
      i === indice
        ? { ...s, valore, manuale: true }
        : !dallApp && s.valore !== null
          ? { ...s, manuale: true }
          : s
    ),
    lati: undefined,
    offsetLati: undefined,
    valoreAuto: true
  };
}
