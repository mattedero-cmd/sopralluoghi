import { describe, expect, it } from 'vitest';
import {
  conSecondoPunto,
  giaPosato,
  puntoFisso,
  quantiPosati,
  senzaIlGesto,
  senzaUltimoPunto,
  type Bozza
} from '../bozza';

const P = (x: number, y: number) => ({ x, y });
const spezzata: Bozza = { tipo: 'poli', punti: [P(0, 0), P(100, 0), P(120, 80)], lati: 0 };

describe('arriva il secondo dito', () => {
  it('i punti già posati di una spezzata restano', () => {
    expect(senzaIlGesto(spezzata)).toEqual(spezzata);
  });

  it('di un rettangolo resta il primo punto, e il secondo si ricomincia a cercare', () => {
    const b: Bozza = { tipo: 'rett', p1: P(10, 10), p2: P(300, 200) };
    expect(senzaIlGesto(b)).toEqual({ tipo: 'rett', p1: P(10, 10), p2: P(10, 10) });
  });

  it('di un cerchio resta il centro', () => {
    const b: Bozza = { tipo: 'raggio', centro: P(50, 50), bordo: P(90, 50) };
    expect(senzaIlGesto(b)).toEqual({ tipo: 'raggio', centro: P(50, 50), bordo: P(50, 50) });
  });

  it('la mano libera e il riquadro di dettaglio si lasciano perdere: vivono col dito giù', () => {
    expect(senzaIlGesto({ tipo: 'disegno', punti: [0, 0, 5, 5] })).toBeNull();
    expect(senzaIlGesto({ tipo: 'callout', inizio: P(0, 0), corrente: P(9, 9) })).toBeNull();
    expect(senzaIlGesto(null)).toBeNull();
  });
});

describe('«Annulla» con una forma a metà', () => {
  it('toglie un punto alla volta, dall’ultimo', () => {
    const due = senzaUltimoPunto(spezzata);
    expect(due).toEqual({ tipo: 'poli', punti: [P(0, 0), P(100, 0)], lati: 0 });
    const uno = senzaUltimoPunto(due);
    expect(uno).toEqual({ tipo: 'poli', punti: [P(0, 0)], lati: 0 });
    expect(senzaUltimoPunto(uno)).toBeNull();
  });

  it('col solo primo punto di un rettangolo si ricomincia', () => {
    expect(senzaUltimoPunto({ tipo: 'rett', p1: P(1, 1), p2: P(1, 1) })).toBeNull();
    expect(senzaUltimoPunto(null)).toBeNull();
  });

  it('conta i punti in sospeso, per sapere se c’è qualcosa da annullare', () => {
    expect(quantiPosati(null)).toBe(0);
    expect(quantiPosati(spezzata)).toBe(3);
    expect(quantiPosati({ tipo: 'forLinea', p1: P(1, 1), p2: P(4, 4) })).toBe(1);
    expect(quantiPosati({ tipo: 'disegno', punti: [0, 0, 5, 5] })).toBe(0);
  });
});

describe('due tocchi sullo stesso punto', () => {
  it('valgono uno solo', () => {
    const posati = [P(0, 0), P(100, 0)];
    expect(giaPosato(posati, P(101, 1), 8)).toBe(true);
    expect(giaPosato(posati, P(2, 3), 8)).toBe(true); // tornare sul primo con due soli punti
    expect(giaPosato(posati, P(100, 9), 8)).toBe(false);
    expect(giaPosato([], P(0, 0), 8)).toBe(false);
  });
});

describe('bozze a due punti', () => {
  it('il primo punto è fisso, il secondo segue il dito', () => {
    const b: NonNullable<Bozza> = { tipo: 'quota', sottotipo: 'allineata', p1: P(0, 0), p2: P(0, 0) };
    expect(puntoFisso(b)).toEqual(P(0, 0));
    expect(conSecondoPunto(b, P(30, 4))).toEqual({ ...b, p2: P(30, 4) });
    expect(puntoFisso(spezzata)).toBeNull();
  });
});
