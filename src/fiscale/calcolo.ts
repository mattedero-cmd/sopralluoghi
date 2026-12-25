import type { Preventivo, RegimeFiscale, VocePreventivo } from '../db/types';

/**
 * Calcolo fiscale del preventivo, dipendente dal REGIME.
 *
 * - Forfettario: nessuna IVA, nessuna ritenuta, nessuna cassa. Eventuale marca
 *   da bollo se l'importo supera la soglia. Totale = imponibile (− sconti) +
 *   bollo.
 * - Semplificato / Ordinario: imponibile (− sconti), + cassa (rivalsa) che di
 *   norma concorre alla base IVA, + IVA, − ritenuta d'acconto (sull'imponibile),
 *   + bollo (di norma solo su importi esenti/non imponibili). Netto a incassare
 *   = totale documento − ritenuta.
 */

export interface TotaliPreventivo {
  /** somma delle voci, prima degli sconti */
  lordo: number;
  /** sconto totale (voce + documento) */
  sconto: number;
  /** imponibile netto dopo gli sconti */
  imponibile: number;
  /** cassa previdenziale / rivalsa (€) */
  cassa: number;
  /** base su cui si calcola l'IVA (imponibile + eventuale cassa) */
  baseIva: number;
  /** IVA totale (€) */
  iva: number;
  /** ritenuta d'acconto (€) */
  ritenuta: number;
  /** marca da bollo (€) */
  bollo: number;
  /** totale del documento */
  totale: number;
  /** netto effettivamente da incassare (totale − ritenuta) */
  netto: number;
  /** true se il regime prevede l'IVA */
  conIva: boolean;
}

/** al centesimo; la spinta serve a 10,005, che nel calcolatore è 10,00499… */
function arrotonda(v: number): number {
  return Math.round(v * 100 + Math.sign(v) * 1e-7) / 100;
}

const lordoVoce = (v: VocePreventivo): number => arrotonda((v.quantita || 0) * (v.prezzoUnitario || 0));

/** imponibile di una singola voce, già scontata: al centesimo, com'è scritta nel documento */
export function importoVoce(v: VocePreventivo): number {
  return arrotonda((v.quantita || 0) * (v.prezzoUnitario || 0) * (1 - (v.scontoPercento || 0) / 100));
}

/**
 * Ogni importo si arrotonda PRIMA di sommarlo: il cliente rifà la somma con i
 * numeri che legge, e imponibile più IVA deve fare il totale scritto sotto.
 */
export function calcolaTotali(p: Preventivo): TotaliPreventivo {
  const regime: RegimeFiscale = p.regime ?? 'forfettario';
  const conIva = regime !== 'forfettario';
  const percento = (base: number, quanto: number | undefined) => arrotonda((base * (quanto || 0)) / 100);
  const somma = (l: number[]) => arrotonda(l.reduce((s, x) => s + x, 0));

  const lordo = somma(p.voci.map(lordoVoce));
  const dopoVoci = somma(p.voci.map(importoVoce));
  const imponibile = arrotonda(dopoVoci - percento(dopoVoci, p.scontoPercento));

  // cassa (rivalsa) solo se attiva e regime con IVA
  const cassa = conIva && p.cassaAttiva ? percento(imponibile, p.cassaPercento) : 0;

  // IVA: per voce (aliquota voce) o con l'aliquota documento, un importo per
  // aliquota; sconto del documento e cassa si ripartiscono in proporzione
  const baseIva = conIva ? arrotonda(imponibile + cassa) : 0;
  const perAliquota = new Map<number, number>();
  for (const v of p.voci) {
    const aliquota = v.aliquotaIva ?? p.ivaPercento ?? 0;
    perAliquota.set(aliquota, (perAliquota.get(aliquota) ?? 0) + importoVoce(v));
  }
  const iva =
    dopoVoci > 0
      ? somma([...perAliquota].map(([aliquota, importo]) => percento((baseIva * importo) / dopoVoci, aliquota)))
      : 0;

  // ritenuta d'acconto sull'imponibile (regimi con IVA)
  const ritenuta = conIva && p.ritenutaAttiva ? percento(imponibile, p.ritenutaPercento) : 0;
  // bollo: forfettario sopra soglia (di norma); per gli altri se attivato a mano
  const bollo = p.bolloAttiva ? arrotonda(p.bolloImporto || 0) : 0;
  const totale = somma([imponibile, cassa, iva, bollo]);

  return {
    lordo,
    sconto: arrotonda(lordo - imponibile),
    imponibile,
    cassa,
    baseIva,
    iva,
    ritenuta,
    bollo,
    totale,
    netto: arrotonda(totale - ritenuta),
    conIva
  };
}

/** Etichetta leggibile del regime */
export function nomeRegime(r: RegimeFiscale): string {
  return r === 'forfettario' ? 'Forfettario' : r === 'semplificato' ? 'Semplificato' : 'Ordinario';
}
