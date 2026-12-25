import { describe, expect, it } from 'vitest';
import type { QuotaPoligono } from '../../db/types';
import { formaInUnita, formaPerLaScala } from '../unitaForma';
import { applicaValoriAuto } from '../calibrazione';

/** Una finestra di 95,2 cm presa dalla calibrazione, passata ai metri, diventava di 95,2 metri. */
const forma = {
  id: 'a', fotoId: 'f', tipo: 'quotaPoligono', unita: 'cm', valoreAuto: true, abbPerimetro: 0.3,
  punti: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 2 }, { x: 0, y: 2 }],
  segmenti: [{ da: 0, a: 1, valore: 195.2, abbInizio: 2 }, { da: 0, a: 3, valore: null, abbLato: 3 }],
  pannelli: { asse: 'verticale', sormonto: 1, verso: 'centro', giunti: [97.6] },
  vincoli: [{ id: 'v', tipo: 'distanza', riferimenti: [], valore: 50 }, { id: 'w', tipo: 'angolo', riferimenti: [], valore: 90 }]
} as unknown as QuotaPoligono;

describe('formaInUnita', () => {
  it('la lunghezza resta quella, con le abbondanze, i teli e le distanze', () => {
    const m = formaInUnita(forma, 'm');
    expect(m.unita).toBe('m');
    expect(m.segmenti!.map((s) => s.valore)).toEqual([1.952, null]);
    expect([m.segmenti![0].abbInizio, m.segmenti![1].abbLato, m.abbPerimetro]).toEqual([0.02, 0.03, 0.003]);
    expect(m.pannelli).toMatchObject({ sormonto: 0.01, giunti: [0.976] });
    expect(m.vincoli!.map((v) => v.valore)).toEqual([0.5, 90]);
    expect(formaInUnita(m, 'cm').segmenti![0].valore).toBe(195.2);
    expect(formaInUnita(forma, 'mm').segmenti![0].valore).toBe(1952);
  });

  it('stessa unità: la stessa forma', () => {
    expect(formaInUnita(forma, 'cm')).toBe(forma);
  });
});

/**
 * «USA COME SCALA». Prese col metro base 100 e altezza 200, la base faceva da
 * scala e l'altezza diventava quella dei pixel: 166,7. E scrivendo la misura
 * e toccando subito il pulsante, la base restava «?».
 */
describe('formaPerLaScala', () => {
  const finestra = (b: number | null, h: number | null, extra: object = {}) =>
    ({
      ...forma, valoreAuto: undefined, abbPerimetro: undefined, pannelli: undefined, vincoli: undefined,
      punti: [{ x: 0, y: 0 }, { x: 300, y: 0 }, { x: 300, y: 500 }, { x: 0, y: 500 }],
      segmenti: [{ da: 0, a: 1, valore: b }, { da: 0, a: 3, valore: h }], ...extra
    }) as unknown as QuotaPoligono;
  const conScala = (q: QuotaPoligono, valore: number, unita: 'cm' | 'mm') => {
    const [r] = applicaValoriAuto([formaPerLaScala(q, 0, valore, unita)], { scala: { px: 300, reale: valore, unita }, piano: null });
    return [(r as QuotaPoligono).unita, ...(r as QuotaPoligono).segmenti!.map((s) => s.valore)];
  };

  it('le misure prese col metro restano, si calcola solo quella che manca', () => {
    expect(conScala(finestra(100, 200, { valoreAuto: false }), 100, 'cm')).toEqual(['cm', 100, 200]);
    expect(conScala(finestra(100, null, { valoreAuto: false }), 100, 'cm')).toEqual(['cm', 100, 166.7]);
  });

  it('la misura scritta nel campo è quella del lato, con la sua unità', () => {
    expect(conScala(finestra(null, null), 1200, 'mm')).toEqual(['mm', 1200, 2000]);
  });

  it('quelle già calcolate dall’app invece si rifanno con la scala nuova', () => {
    expect(conScala(finestra(50, 83.33, { valoreAuto: true }), 100, 'cm')).toEqual(['cm', 100, 166.7]);
  });
});
