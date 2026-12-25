import { describe, expect, it } from 'vitest';
import type { Annotazione, Quota, QuotaPoligono, QuotaTecnica, StatoMisura } from '../../db/types';
import { conStato, inAttesaDellaFoto, latoScritto, rimisura } from '../misureAMano';
import { applicaValoriAuto } from '../calibrazione';

const foto = (reale = 100, extra: object = {}) =>
  ({ scala: { px: 300, reale, unita: 'cm' }, piano: null, piani: [], ...extra }) as Parameters<typeof rimisura>[1];
const SENZA = { scala: null, piano: null, piani: [] } as Parameters<typeof rimisura>[1];

/** una finestra larga 300 px e alta 500: con 300 px = 100 cm fa 100 × 166,7 */
const finestra = (b: number | null, h: number | null, extra: object = {}) =>
  ({
    id: 'a', fotoId: 'f', tipo: 'quotaPoligono', unita: 'cm', stato: 'reale', valoreAuto: false,
    punti: [{ x: 0, y: 0 }, { x: 300, y: 0 }, { x: 300, y: 500 }, { x: 0, y: 500 }],
    segmenti: [{ da: 0, a: 1, valore: b }, { da: 0, a: 3, valore: h }], ...extra
  }) as unknown as QuotaPoligono;
const linea = (valore: number | null, extra: object = {}) =>
  ({
    id: 'q', fotoId: 'f', tipo: 'quota', sottotipo: 'allineata', unita: 'cm', stato: 'reale', valoreAuto: false,
    p1: { x: 0, y: 0 }, p2: { x: 150, y: 0 }, offset: 0, valore, ...extra
  }) as unknown as Quota;
const misure = (a: Annotazione) => (a as QuotaPoligono).segmenti!.map((s) => s.valore);
const scritta = (q: QuotaPoligono, i: number, v: number | null) => ({ ...q, ...latoScritto(q, i, v) });
/** la stessa finestra tirata: larga 450 px */
const larga = (q: QuotaPoligono): QuotaPoligono => ({
  ...q, punti: [{ x: 0, y: 0 }, { x: 450, y: 0 }, { x: 450, y: 500 }, { x: 0, y: 500 }]
});

describe('una misura scritta a mano', () => {
  it('dopo «Usa come scala» l’altezza corretta resta quella, spostando la forma', () => {
    // la base ha fatto da scala, l'altezza l'ha calcolata l'app
    const dopoScala = finestra(100, 166.7, {
      valoreAuto: true,
      segmenti: [{ da: 0, a: 1, valore: 100, manuale: true }, { da: 0, a: 3, valore: 166.7 }]
    });
    const corretta = scritta(dopoScala, 1, 200);
    expect(misure(rimisura([larga(corretta)], foto())[0])).toEqual([100, 200]);
    // e così anche le forme già salvate con la versione di prima
    const vecchia = { ...dopoScala, valoreAuto: false, segmenti: [dopoScala.segmenti![0], { da: 0, a: 3, valore: 200 }] };
    expect(misure(rimisura([vecchia], foto())[0])).toEqual([100, 200]);
  });

  it('gli altri lati continuano a seguire la foto', () => {
    const q = scritta(finestra(100, 166.7, { valoreAuto: true, stato: 'stimata' }), 0, 98);
    expect(q.valoreAuto).toBe(true);
    expect(misure(rimisura([q], foto(200))[0])).toEqual([98, 333.3]);
    // scritti tutti e due, la forma non segue più niente
    const tutte = scritta(q, 1, 170);
    expect(tutte.valoreAuto).toBe(false);
    expect(misure(rimisura([tutte], foto(200))[0])).toEqual([98, 170]);
  });

  it('un lato svuotato resta «?» finché non si ricalibra', () => {
    const q = scritta(finestra(100, 166.7, { valoreAuto: true }), 1, null);
    expect(misure(rimisura([larga(q)], foto())[0])).toEqual([150, null]);
    expect(misure(rimisura(inAttesaDellaFoto([q], foto()), foto())[0])).toEqual([100, 166.7]);
  });

  it('nella pianta i lati liberi seguono il disegno come prima', () => {
    const q = finestra(100, 1, {
      segmenti: [{ da: 0, a: 1, valore: 100, manuale: true }, { da: 0, a: 3, valore: 1 }]
    });
    expect(misure(applicaValoriAuto([q], foto(100, { ePianta: true }))[0])).toEqual([100, 166.7]);
  });
});

describe('si calibra dopo aver disegnato', () => {
  const calibra = (a: Annotazione, f = foto()) => rimisura(inAttesaDellaFoto([a], f), f)[0];

  it('i «?» prendono la misura, e risultano stimate', () => {
    expect(calibra(finestra(null, null))).toMatchObject({ valoreAuto: true, stato: 'stimata' });
    expect(misure(calibra(finestra(null, null)))).toEqual([100, 166.7]);
    expect(calibra(linea(null))).toMatchObject({ valore: 50, valoreAuto: true, stato: 'stimata' });
  });

  it('quello già scritto col metro non si tocca, si calcola solo ciò che manca', () => {
    const q = calibra(finestra(98, null)) as QuotaPoligono;
    expect(misure(q)).toEqual([98, 166.7]);
    expect(misure(rimisura([larga(q)], foto(200))[0])).toEqual([98, 333.3]);
    const intera = finestra(98, 160);
    expect(calibra(intera)).toBe(intera);
    const sola = linea(47);
    expect(calibra(sola)).toBe(sola);
  });

  it('le copie leggono dall’originale, e senza calibrazione non cambia niente', () => {
    const copia = finestra(null, null, { soloEtichetta: true, segmenti: undefined });
    expect(inAttesaDellaFoto([copia], foto())[0]).toBe(copia);
    const q = finestra(null, null);
    expect(inAttesaDellaFoto([q], SENZA)[0]).toBe(q);
  });

  it('nella pianta la misura è quella del disegno, non una stima', () => {
    expect(calibra(finestra(null, null), foto(100, { ePianta: true }))).toMatchObject({ stato: 'reale' });
  });

  it('anche le catene si riempiono, e si rifanno ricalibrando', () => {
    const catena = (valore: number | null, extra: object = {}) =>
      ({
        id: 't', fotoId: 'f', tipo: 'quotaTecnica', sottotipo: 'serie', unita: 'cm', valoreAuto: false,
        quote: [{ p1: { x: 0, y: 0 }, p2: { x: 150, y: 0 }, valore }], ...extra
      }) as unknown as QuotaTecnica;
    const v = (a: Annotazione) => (a as QuotaTecnica).quote.map((x) => x.valore);
    expect(v(calibra(catena(null)))).toEqual([50]);
    expect(v(calibra(catena(50, { valoreAuto: true }), foto(200)))).toEqual([100]);
    expect(v(calibra(catena(47.5)))).toEqual([47.5]);
  });
});

describe('«Reale» firma il numero', () => {
  const stati = (a: { stato: StatoMisura; valoreAuto?: boolean }) => [a.stato, a.valoreAuto];

  it('ricalibrando non cambia più', () => {
    const q = conStato(finestra(100, 166.7, { valoreAuto: true, stato: 'stimata' }), 'reale', foto());
    expect(stati(q)).toEqual(['reale', false]);
    expect(misure(rimisura([q], foto(200))[0])).toEqual([100, 166.7]);
  });

  it('un tocco di troppo si disfa; un numero scritto a mano resta scritto', () => {
    const auto = finestra(100, 166.7, { valoreAuto: true, stato: 'stimata' });
    expect(stati(conStato(conStato(auto, 'reale', foto()), 'stimata', foto()))).toEqual(['stimata', true]);
    const aMano = conStato(finestra(100, 200), 'stimata', foto());
    expect(stati(aMano)).toEqual(['stimata', false]);
    expect(misure(aMano)).toEqual([100, 200]);
  });

  it('senza numeri non c’è niente da firmare, e nella pianta comanda il disegno', () => {
    expect(stati(conStato(finestra(null, null, { valoreAuto: true, stato: 'stimata' }), 'reale', foto()))).toEqual(['reale', true]);
    const pianta = finestra(100, 166.7, { valoreAuto: true, stato: 'stimata' });
    expect(stati(conStato(pianta, 'reale', foto(100, { ePianta: true })))).toEqual(['reale', true]);
  });
});
