import { describe, expect, it } from 'vitest';
import { latiDaSfumare, reteAPassi, reteDiScatti } from '../panoramica';
import { quadConVertice, quadSano, type Quad } from '../ritaglio';
import type { Omografia } from '../omografia';
import { passeggiata } from './scenaPasseggiata';

/** uno scatto in piedi, 900×1200, posato con l'angolo in alto a sinistra in (x, y) */
const posato = (x: number, y: number): Omografia => [1, 0, x, 0, 1, y, 0, 0, 1];
const lati = (posti: Array<[number, number]>) =>
  latiDaSfumare(
    posti.map(() => ({ larghezza: 900, altezza: 1200 })),
    posti.map(([x, y]) => posato(x, y))
  ).map((l) => {
    const accesi = (Object.keys(l) as Array<keyof typeof l>).filter((k) => l[k]);
    return accesi.join('+') || '—';
  });

describe('quali lati si sfumano', () => {
  it('andando verso destra solo il sinistro, che cade sullo scatto di prima', () => {
    expect(lati([[0, 0], [380, 12], [760, -9], [1140, 4]])).toEqual([
      '—',
      'sinistra',
      'sinistra',
      'sinistra'
    ]);
  });

  it('andando verso sinistra solo il destro: i bordi esterni restano interi', () => {
    expect(lati([[1140, 4], [760, -9], [380, 12], [0, 0]])).toEqual([
      '—',
      'destra',
      'destra',
      'destra'
    ]);
  });

  it('in altezza, il lato basso salendo e quello alto scendendo', () => {
    expect(lati([[0, 960], [7, 480], [-5, 0]])).toEqual(['—', 'basso', 'basso']);
    expect(lati([[0, 0], [7, 480], [-5, 960]])).toEqual(['—', 'alto', 'alto']);
  });

  it('lo scatto messo in mezzo per ultimo copre due vicini, e si sfuma da tutte e due le parti', () => {
    expect(lati([[0, 0], [1200, 0], [600, 5]])).toEqual(['—', '—', 'sinistra+destra']);
  });

  it('due file sovrapposte: di fianco e sopra', () => {
    expect(lati([[0, 0], [500, 0], [500, 700], [0, 700]])[3]).toBe('destra+alto');
  });

  it('lo stesso punto rifatto si sfuma tutto attorno; uno scatto lontano per niente', () => {
    expect(lati([[0, 0], [2, -3]])[1]).toBe('sinistra+destra+alto+basso');
    expect(lati([[0, 0], [5000, 0]])[1]).toBe('—');
  });

  it('un punto dietro le spalle dello scatto sotto non conta come coperto', () => {
    // lo scatto sotto si inclina forte: oltre il suo orizzonte i punti della
    // tela gli ricadono dentro, specchiati
    const sotto: Omografia = [1, 0, 0, 0, 1, 0, 0.0008, 0, 1];
    const oltre = posato(1300, 0); // l'orizzonte della tela sta a x = 1/0.0008 = 1250
    const [, sopra] = latiDaSfumare(
      [
        { larghezza: 900, altezza: 1200 },
        { larghezza: 900, altezza: 1200 }
      ],
      [sotto, oltre]
    );
    expect(sopra).toEqual({ sinistra: false, destra: false, alto: false, basso: false });
  });
});

describe('la rete un passo per volta', () => {
  it('dà lo stesso risultato, e dice a che punto è senza mai tornare indietro', () => {
    const { immagini } = passeggiata(4, 850);
    const intera = reteDiScatti(immagini);
    const quote: number[] = [];
    const passi = reteAPassi(immagini);
    let p = passi.next();
    while (!p.done) {
      quote.push(p.value);
      p = passi.next();
    }
    expect(p.value).toEqual(intera);
    expect(quote.length).toBe(7);
    expect(quote.every((q, i) => q > (quote[i - 1] ?? 0) && q <= 1)).toBe(true);
    expect(quote[quote.length - 1]).toBe(1);
  }, 60000);
});

describe('il ritaglio resta un quadrilatero', () => {
  const q: Quad = [
    { x: 100, y: 100 },
    { x: 900, y: 80 },
    { x: 880, y: 700 },
    { x: 120, y: 640 }
  ];

  it('gli spigoli di un muro visto di scorcio vanno bene', () => {
    expect(quadSano(q)).toBe(true);
    expect(quadSano(quadConVertice(q, 0, { x: 300, y: 250 }))).toBe(true);
  });

  it('un angolo portato oltre il lato di fronte no', () => {
    expect(quadSano(quadConVertice(q, 0, { x: 950, y: 750 }))).toBe(false);
    expect(quadSano(quadConVertice(q, 0, { x: 1000, y: 300 }))).toBe(false);
    // tre angoli in fila: un triangolo, non un quadrilatero
    expect(quadSano(quadConVertice(q, 0, { x: 510, y: 360 }))).toBe(false);
    // due angoli nello stesso posto
    expect(quadSano(quadConVertice(q, 0, { x: 900, y: 80 }))).toBe(false);
  });
});
