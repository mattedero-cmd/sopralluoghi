import { describe, expect, it } from 'vitest';
import { calcolaNestingAuto } from '../nestingSagome';
import type { ParametriNesting, PezzoNesting } from '../nesting';

/**
 * UN NUMERO SBAGLIATO NON FERMA LA PAGINA.
 *
 * Il piano si rifà a ogni tasto: uno zero di troppo su un trapezio, o una
 * misura finita nel campo della quantità, tenevano il telefono fermo per
 * minuti — finché non chiudeva l'app. Qui conta che il conto finisca subito e
 * che quello che resta fuori si dica.
 */
const par = (massimoLastre: number, larghezza: number, altezza: number) =>
  ({ lastra: { larghezza, altezza }, lama: 3, abbondanza: 0, margine: 5, massimoLastre }) as ParametriNesting;
const LASTRA = par(99, 2500, 1250);
const BOBINA = par(1, 1520, 50_000);
const pezzo = (id: string, x: Partial<PezzoNesting>) =>
  ({ id, nome: id, larghezza: 600, altezza: 800, quantita: 1, ruotabile: true, ...x }) as PezzoNesting;
const trapezio = (id: string, larghezza: number, quantita = 1) =>
  pezzo(id, { forma: 'trapezio', larghezza, misura3: larghezza / 2, quantita });
const quanto = <T,>(f: () => T): { r: T; ms: number } => {
  const t = performance.now();
  const r = f();
  return { r, ms: performance.now() - t };
};
const messi = (e: { lastre: Array<{ piazzamenti: unknown[] }> }) =>
  e.lastre.reduce((n, l) => n + l.piazzamenti.length, 0);

describe('un numero sbagliato non ferma il piano di taglio', () => {
  it('un trapezio lungo un chilometro non entra, e gli altri si piazzano lo stesso', () => {
    for (const p of [LASTRA, BOBINA]) {
      const { r, ms } = quanto(() => calcolaNestingAuto(p, [trapezio('lungo', 1_200_000), trapezio('buono', 600, 3)]));
      expect(r.scartati.map((s) => s.id)).toEqual(['lungo']);
      expect(messi(r)).toBe(3);
      expect(ms).toBeLessThan(3000);
    }
    // e quando c'è solo lui
    expect(calcolaNestingAuto(LASTRA, [trapezio('lungo', 1_200_000)])).toMatchObject({ lastre: [], scartati: [{ id: 'lungo' }] });
  });

  it('un pezzo lungo quasi quanto la diagonale si prova ancora', () => {
    // 2700 sta solo di traverso su 2500 × 1250: il motore lo deve guardare
    const lungo = calcolaNestingAuto(par(99, 2500, 1250), [pezzo('rombo', { forma: 'rombo', larghezza: 2490, altezza: 300 })]);
    expect(messi(lungo)).toBe(1);
  });

  it('una misura nel campo della quantità: si piazza quello che si può, e si dice quante copie mancano', () => {
    const { r, ms } = quanto(() => calcolaNestingAuto(BOBINA, [pezzo('tanti', { quantita: 597_720 }), pezzo('grande', { altezza: 1400 })]));
    expect(r).toMatchObject({ tetto: 2000, oltreLimite: 597_721 - 2000 });
    // il pezzo più grande c'è: a restare fuori sono copie degli altri
    expect(r.lastre.flatMap((l) => l.piazzamenti).some((p) => p.chiave === 'grande#0')).toBe(true);
    expect(ms).toBeLessThan(8000);

    const s = calcolaNestingAuto(BOBINA, [trapezio('tanti', 600, 1_000_000_000), trapezio('grande', 1000)]);
    expect(s).toMatchObject({ tetto: 600, oltreLimite: 1_000_000_001 - 600 });
    expect(s.lastre.flatMap((l) => l.piazzamenti).some((p) => p.chiave === 'grande#0')).toBe(true);
  });

  it('una lista normale non sa nemmeno che il tetto esiste', () => {
    const e = calcolaNestingAuto(LASTRA, [pezzo('a', { quantita: 12 }), pezzo('b', { quantita: 30, larghezza: 300 })]);
    expect(e.oltreLimite).toBeUndefined();
    expect(messi(e)).toBe(42);
  });
});
