import { describe, expect, it } from 'vitest';
import type { Annotazione, Foto, QuotaPoligono, SegmentoQuota, Unita } from '../../db/types';
import { ingombroTaglio, pannelliTaglio, pezziDaAnnotazioni, speculaSagomaTaglio, type SagomaTaglio } from '../pezziDaSopralluogo';
import { formaDaDividere, latiQuadrilatero, tagliDelleQuote } from '../formaQuadrilatera';
import { arrotondaMisura, misuraSegmento, perimetroReale } from '../calibrazione';
import { contornoSagoma, type MisureForma } from '../sagome';
import { ordinaQuad } from '../punti';
import { giuntiAutomatici, pannelliDi } from '../pannelli';
import { nomeFormaPoligono, primitiveAnnotazione } from '../primitive';

/**
 * IL PEZZO CHE SI TAGLIA COPRE IL VETRO?
 *
 * È la domanda che conta, e qui si fa davvero: si costruisce il vetro, si
 * quota come si quota sulla foto, si prende il pezzo che va al taglio e si
 * misura quanto materiale resta attorno. Un numero sbagliato di due
 * centimetri non si vede in un piano di taglio: si vede in posa.
 */

type P = [number, number];
const FOTO = { scala: null, piano: null } as unknown as Foto;
const stile = { colore: '#fc0', spessore: 3, dimensioneTesto: 28 };

const poli = (punti: P[], segmenti: SegmentoQuota[], extra: object = {}): QuotaPoligono =>
  ({
    id: 'x', fotoId: 'f', tipo: 'quotaPoligono', zIndex: 1, stile, stato: 'reale', etichetta: '', unita: 'cm',
    punti: punti.map(([x, y]) => ({ x, y })), segmenti, ...extra
  }) as unknown as QuotaPoligono;

const lungo = (a: P, b: P) => Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) * 100) / 100;
/** la forma quotata su tutti i lati, con la diagonale se serve */
const quotata = (q: P[], extra: object = {}, diagonale = false): QuotaPoligono =>
  poli(
    q.map(([x, y]): P => [100 + x * 2, 100 + y * 2]),
    [
      ...q.map((p, i) => ({ da: i, a: (i + 1) % q.length, valore: lungo(p, q[(i + 1) % q.length]) })),
      ...(diagonale ? [{ da: 3, a: 1, valore: lungo(q[3], q[1]) }] : [])
    ],
    extra
  );
/** la finestra sotto falda come la si misura: base e due altezze */
const falda = (b: number, hs: number, hd: number, extra: object = {}): QuotaPoligono => {
  const H = Math.max(hs, hd);
  return poli(
    [[100, 100 + (H - hs) * 2], [100 + b * 2, 100 + (H - hd) * 2], [100 + b * 2, 100 + H * 2], [100, 100 + H * 2]],
    [{ da: 3, a: 2, valore: b }, { da: 0, a: 3, valore: hs }, { da: 1, a: 2, valore: hd }],
    extra
  );
};
const vetroFalda = (b: number, hs: number, hd: number): P[] => {
  const H = Math.max(hs, hd);
  return [[0, H - hs], [b, H - hd], [b, H], [0, H]];
};

const area = (p: P[]) =>
  Math.abs(p.reduce((s, a, i) => s + a[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * a[1], 0)) / 2;
const contorno = (s: SagomaTaglio | undefined, l: number, a: number): P[] =>
  s
    ? (contornoSagoma({ forma: s.forma, larghezza: s.d1, altezza: s.d2, misura3: s.d3, vertici: s.vertici } as MisureForma) as P[])
    : [[0, 0], [l, 0], [l, a], [0, a]];

/**
 * Il margine più grande che il pezzo può lasciare tutt'attorno al vetro,
 * posandolo come viene meglio. Se è meno di quello chiesto, manca materiale.
 */
function margine(vetro: P[], pezzo: P[]): number {
  const c = (q: P[]) => [q.reduce((t, p) => t + p[0], 0) / q.length, q.reduce((t, p) => t + p[1], 0) / q.length];
  const [cx, cy] = c(pezzo);
  const [vx, vy] = c(vetro);
  const lati = pezzo.map((a, i) => {
    const b = pezzo[(i + 1) % pezzo.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    let nx = (b[1] - a[1]) / l;
    let ny = -(b[0] - a[0]) / l;
    if (nx * (a[0] - cx) + ny * (a[1] - cy) < 0) [nx, ny] = [-nx, -ny];
    return { nx, ny, c: nx * a[0] + ny * a[1] };
  });
  const prova = ([dx, dy, g]: number[]) => {
    let m = Infinity;
    for (const [x, y] of vetro) {
      const X = (x - vx) * Math.cos(g) - (y - vy) * Math.sin(g) + cx + dx;
      const Y = (x - vx) * Math.sin(g) + (y - vy) * Math.cos(g) + cy + dy;
      for (const l of lati) m = Math.min(m, l.c - l.nx * X - l.ny * Y);
    }
    return m;
  };
  let qui = [0, 0, 0];
  let v = prova(qui);
  for (let passo = 100, giro = 0.05; passo > 1e-3; ) {
    let meglio = false;
    for (const [a, b, g] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [1, 1, 0], [1, -1, 0], [-1, 1, 0], [-1, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const la = [qui[0] + a * passo, qui[1] + b * passo, qui[2] + g * giro];
      const n = prova(la);
      if (n > v + 1e-9) [v, qui, meglio] = [n, la, true];
    }
    if (!meglio) [passo, giro] = [passo / 2, giro / 2];
  }
  return v;
}
const margineDi = (vetroCm: P[], a: QuotaPoligono) => {
  const p = ingombroTaglio(a, FOTO)!;
  return margine(vetroCm.map(([x, y]): P => [x * 10, y * 10]), contorno(p.sagoma, p.larghezza, p.altezza));
};

describe('due centimetri attorno sono due centimetri attorno', () => {
  it.each([
    ['dolce', 300, 200, 250, 2],
    ['a 45 gradi', 100, 100, 200, 2],
    ['ripida, che sale a destra', 60, 50, 150, 2],
    ['ripida, che sale a sinistra', 60, 150, 50, 2],
    ['larga, abbondanza grande', 120, 80, 200, 5]
  ])('finestra sotto falda %s', (_, b, hs, hd, abb) => {
    expect(margineDi(vetroFalda(b, hs, hd), falda(b, hs, hd, { abbPerimetro: abb }))).toBeGreaterThan(abb * 10 - 0.2);
  });

  it('e anche se si è quotato pure l’obliquo', () => {
    const v = vetroFalda(100, 100, 200);
    expect(margineDi(v, quotata(v, { abbPerimetro: 2 }))).toBeGreaterThan(19.5);
    // l'obliquo è una misura giusta, ma non è la larghezza della finestra
    expect(ingombroTaglio(quotata(v), FOTO)).toMatchObject({ larghezza: 1000, altezza: 2000 });
  });

  it('la finestra fuori squadro, misurata con i quattro lati e la diagonale', () => {
    const storta: P[] = [[5, 0], [105, 0], [100, 200], [0, 200]];
    expect(margineDi(storta, quotata(storta, {}, true))).toBeGreaterThan(-0.3);
    expect(margineDi(storta, quotata(storta, { abbPerimetro: 2 }, true))).toBeGreaterThan(19.5);
  });

  it('il trapezio con un fianco a piombo non è isoscele', () => {
    const v: P[] = [[0, 0], [60, 0], [100, 120], [0, 120]];
    const a = poli(v.map(([x, y]): P => [x * 3, y * 3]), [
      { da: 0, a: 1, valore: 60 }, { da: 2, a: 3, valore: 100 }, { da: 3, a: 0, valore: 120 }
    ]);
    expect(margineDi(v, a)).toBeGreaterThan(-0.1);
    // disegnato simmetrico resta isoscele, col suo nome e le sue tre misure
    const iso = poli([[60, 0], [240, 0], [300, 360], [0, 360]], a.segmenti!);
    expect(ingombroTaglio(iso, FOTO)!.sagoma).toMatchObject({ forma: 'trapezio', d1: 1000, d2: 1200, d3: 600 });
  });

  it('il rettangolo resta la somma che si fa a mente', () => {
    const r = poli([[0, 0], [100, 0], [100, 200], [0, 200]], [
      { da: 0, a: 1, valore: 100, abbInizio: 2, abbFine: 3 }, { da: 0, a: 3, valore: 200, abbInizio: 5, abbFine: 1 }
    ]);
    expect(ingombroTaglio(r, FOTO)).toMatchObject({ larghezza: 1050, altezza: 2060, sagoma: undefined });
  });
});

describe('una misura sola per tutti', () => {
  it('la falda intera e la stessa falda in teli sono lo stesso pezzo', () => {
    const intera = ingombroTaglio(falda(300, 200, 400, { abbPerimetro: 5 }), FOTO)!;
    const teli = pannelliTaglio(
      falda(300, 200, 400, { abbPerimetro: 5, pannelli: { asse: 'verticale', sormonto: 0, verso: 'centro', giunti: [150] } }),
      FOTO
    )!;
    expect(teli[0].sagoma!.d2).toBeCloseTo(intera.sagoma!.d2, 1);
    expect(teli[1].sagoma!.d3!).toBeCloseTo(intera.sagoma!.d3!, 1);
    const tot = teli.reduce((s, t) => s + area(contorno(t.sagoma, t.larghezza, t.altezza)), 0);
    expect(tot / area(contorno(intera.sagoma, 0, 0))).toBeCloseTo(1, 3);
  });

  it('il foglio e il campo «Misura da tagliare» dicono quella del pezzo', () => {
    const a = falda(100, 100, 200, { abbPerimetro: 2 });
    const s = ingombroTaglio(a, FOTO)!.sagoma!;
    const [b, hs, hd] = tagliDelleQuote(a);
    expect(b).toBeCloseTo(s.d1 / 10, 1);
    expect(hs).toBeCloseTo(s.d2 / 10, 1);
    expect(hd).toBeCloseTo(s.d3! / 10, 1);
    // e la lista dei lati, che la legge il taglio
    expect(latiQuadrilatero(a)!.destro).toBeCloseTo(206.83, 2);
  });
});

describe('i teli coprono il vetro e stanno nella bobina', () => {
  const teli = (a: QuotaPoligono, asse: 'verticale' | 'orizzontale') => {
    const n = formaDaDividere(a)!.netta;
    const tot = asse === 'verticale' ? n.larghezza : n.altezza;
    return pannelliTaglio({ ...a, pannelli: { asse, sormonto: 0, verso: 'centro', giunti: [tot / 2] } } as QuotaPoligono, FOTO)!;
  };

  it('la falda con l’obliquo quotato si divide sulla sua larghezza, non su quella dell’obliquo', () => {
    const v = vetroFalda(100, 100, 200);
    const t = teli(quotata(v), 'verticale');
    expect(t.map((x) => Math.round(x.larghezza))).toEqual([500, 500]);
  });

  it.each([
    ['falda con l’obliquo quotato', vetroFalda(100, 100, 200), false],
    ['fuori squadro', [[5, 0], [105, 0], [100, 200], [0, 200]] as P[], true],
    ['quattro lati diversi', [[6, 0], [130, 4], [122, 210], [0, 204]] as P[], true]
  ])('%s: i teli fanno il vetro, né più né meno', (_, v, diagonale) => {
    for (const asse of ['verticale', 'orizzontale'] as const) {
      const tot = teli(quotata(v, {}, diagonale), asse).reduce((s, t) => s + area(contorno(t.sagoma, t.larghezza, t.altezza)), 0);
      expect(tot / (area(v) * 100)).toBeCloseTo(1, 2);
    }
  });

  it('il trapezio con la base grande in alto si divide partendo dalla base grande', () => {
    const a = poli([[0, 0], [300, 0], [240, 360], [60, 360]], [
      { da: 0, a: 1, valore: 100 }, { da: 2, a: 3, valore: 60 }, { da: 0, a: 3, valore: 120 }
    ], { pannelli: { asse: 'orizzontale', sormonto: 0, verso: 'centro', giunti: [40] } });
    const [sopra, sotto] = pannelliTaglio(a, FOTO)!;
    expect([sopra.larghezza, sopra.altezza]).toEqual([1000, 400]);
    expect(sotto.larghezza).toBeCloseTo(866.7, 1);
  });

  it('nessun telo più largo della fascia, a parti uguali e a fascia piena', () => {
    for (const modo of ['uguali', 'fascia'] as const) {
      for (let tot = 60; tot <= 900; tot += 1) {
        for (const massimo of [89.5, 135]) {
          const ab = { inizio: tot % 6, fine: tot % 4, trasversaleInizio: 0, trasversaleFine: 0 };
          const o = { asse: 'verticale' as const, sormonto: tot % 3, verso: 'centro' as const };
          const giunti = giuntiAutomatici(tot, { ...o, massimo, numero: null, modo, abbondanze: ab });
          const largo = Math.max(...pannelliDi(tot, 200, { ...o, giunti }, ab).map((p) => p.larghezza));
          expect(largo, `${modo} ${tot} su ${massimo}`).toBeLessThanOrEqual(massimo + 1e-6);
        }
      }
    }
  });
});

describe('la forma è quella misurata', () => {
  const finestra = (altri: SegmentoQuota[]) =>
    poli([[0, 0], [300, 0], [300, 600], [0, 600]], [{ da: 0, a: 1, valore: 100 }, { da: 0, a: 3, valore: 200 }, ...altri]);

  it('le diagonali di controllo non trasformano una finestra in un rombo', () => {
    const a = finestra([{ da: 0, a: 2, valore: 223.6 }, { da: 1, a: 3, valore: 223.6 }]);
    expect(nomeFormaPoligono(a)).toBe('Rettangolo');
    expect(ingombroTaglio(a, FOTO)).toMatchObject({ larghezza: 1000, altezza: 2000, sagoma: undefined });
    // e l'abbondanza non si perde perché le diagonali ci sono
    expect(ingombroTaglio({ ...a, abbPerimetro: 2 } as Annotazione, FOTO)).toMatchObject({ larghezza: 1040, altezza: 2040 });
  });

  it('un quadrato con le sue diagonali è un quadrato', () => {
    const a = poli([[0, 0], [300, 0], [300, 300], [0, 300]], [
      { da: 0, a: 1, valore: 100 }, { da: 0, a: 3, valore: 100 }, { da: 0, a: 2, valore: 141.4 }, { da: 1, a: 3, valore: 141.4 }
    ]);
    expect(ingombroTaglio(a, FOTO)).toMatchObject({ larghezza: 1000, altezza: 1000, sagoma: undefined });
  });

  it('la falda ripida si legge in piedi, comunque la si sia tracciata', () => {
    const giusta = { x: 0, y: 300 };
    const punti = [giusta, { x: 180, y: 0 }, { x: 180, y: 450 }, { x: 0, y: 450 }];
    for (let k = 0; k < 4; k++) {
      const girati = [...punti.slice(k), ...punti.slice(0, k)];
      expect(ordinaQuad(girati)[0]).toEqual(giusta);
      expect(ordinaQuad([...girati].reverse())[0]).toEqual(giusta);
    }
    expect(ingombroTaglio(falda(60, 50, 150), FOTO)!.sagoma).toMatchObject({ forma: 'trapezioR', d1: 600, d2: 500, d3: 1500 });
  });

  it('la gemella di una parete col gradino ha il gradino dall’altra parte', () => {
    const v: P[] = [[0, 0], [250, 0], [250, 40], [400, 40], [400, 270], [0, 270]];
    const s = ingombroTaglio(quotata(v, { angoliRetti: [0, 1, 2, 3, 4, 5] }), FOTO)!.sagoma!;
    const g = speculaSagomaTaglio(s);
    const stanno = (q: P[], x: number, y: number) => q.some((p) => Math.abs(p[0] - x) < 1 && Math.abs(p[1] - y) < 1);
    expect(stanno(s.vertici!, 2500, 400)).toBe(true);
    expect(stanno(g.vertici!, 1500, 400)).toBe(true);
    expect(stanno(g.vertici!, 2500, 400)).toBe(false);
  });

  it('una misura che manca si dice, e quella scritta non si tocca', () => {
    const a = poli([[0, 0], [300, 0], [330, 600], [-20, 610]], [{ da: 0, a: 1, valore: 100 }, { da: 0, a: 3, valore: null }], { abbPerimetro: 2 });
    const p = ingombroTaglio(a, FOTO)!;
    expect(p.larghezza).toBe(1040);
    expect(p.stimato).toBe(true);
    expect(ingombroTaglio(finestra([]), FOTO)!.stimato).toBeUndefined();
  });

  it('uno zero scritto per sbaglio vale come una misura che manca, e l’abbondanza di ogni lato resta la sua', () => {
    const punti: P[] = [[0, 0], [300, 0], [300, 200], [0, 200]];
    const finestra = (b: number | null, extra: object = {}, lati: Array<Partial<SegmentoQuota>> = []) =>
      poli(
        punti,
        [
          { da: 0, a: 1, valore: b },
          { da: 1, a: 2, valore: null },
          { da: 2, a: 3, valore: null },
          { da: 0, a: 3, valore: 200 }
        ].map((x, i) => ({ ...x, ...lati[i] })),
        extra
      );
    for (const b of [0, null]) {
      expect(ingombroTaglio(finestra(b), FOTO)).toMatchObject({ altezza: 2000, stimato: true });
      expect(ingombroTaglio(finestra(b, { abbPerimetro: 2 }), FOTO)).toMatchObject({ altezza: 2040, stimato: true });
      // sotto va a filo del pavimento: di là niente, sopra i suoi due
      expect(ingombroTaglio(finestra(b, { abbPerimetro: 2 }, [{}, {}, { abbLato: 0 }]), FOTO)).toMatchObject({ altezza: 2020 });
      expect(ingombroTaglio(finestra(b, {}, [{ abbLato: 5 }]), FOTO)).toMatchObject({ altezza: 2050, conAbbondanze: true });
    }
  });

  it('il perimetro di un rettangolo è base più altezza per due, anche in prospettiva', () => {
    const a = poli([[0, 0], [300, 0], [330, 600], [-20, 610]], [{ da: 0, a: 1, valore: 100 }, { da: 0, a: 3, valore: 200 }]);
    expect(perimetroReale(a)).toBe(600);
  });
});

describe('in metri i millimetri ci sono', () => {
  it('la stessa falda è la stessa in millimetri, centimetri e metri', () => {
    const f: Record<Unita, number> = { mm: 10, cm: 1, m: 0.01 };
    for (const u of ['mm', 'cm', 'm'] as Unita[]) {
      const a = falda(100, 210, 214);
      const s = { ...a, unita: u, segmenti: a.segmenti!.map((x) => ({ ...x, valore: Math.round(x.valore! * f[u] * 1e4) / 1e4 })) };
      expect(ingombroTaglio(s, FOTO)!.sagoma, u).toMatchObject({ forma: 'trapezioR', d1: 1000, d2: 2100, d3: 2140 });
    }
  });

  it('sulla foto c’è scritto 1,234 m, non 1,23', () => {
    const a = poli([[0, 0], [300, 0], [300, 600], [0, 600]], [{ da: 0, a: 1, valore: 1.234 }, { da: 0, a: 3, valore: 2.187 }], { unita: 'm' });
    const testi = primitiveAnnotazione(a).flatMap((p) => (p.kind === 'testo' ? [p.testo] : []));
    expect(testi).toContain('1,234 m');
    expect(testi).toContain('2,187 m');
  });

  it('e la misura presa dalla calibrazione tiene il millimetro', () => {
    expect(arrotondaMisura(2.1873, 'm')).toBe(2.187);
    expect(arrotondaMisura(218.73, 'cm')).toBe(218.7);
    const foto = { scala: { px: 1000, reale: 2, unita: 'm' }, piano: null } as unknown as Foto;
    expect(misuraSegmento({ x: 0, y: 0 }, { x: 617, y: 0 }, foto, 'm')).toBe(1.234);
  });
});

describe('i pezzi portati nel piano', () => {
  it('la falda con l’abbondanza ci arriva con la sua sagoma vera', () => {
    const [p] = pezziDaAnnotazioni([falda(100, 100, 200, { abbPerimetro: 2 })], FOTO);
    expect(p.sagoma).toMatchObject({ forma: 'trapezioR', d1: 1040, d2: 1028.3, d3: 2068.3 });
    expect([p.larghezza, p.altezza]).toEqual([1040, 2068.3]);
  });
});
