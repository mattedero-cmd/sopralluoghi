import { describe, expect, it } from 'vitest';
import type { Annotazione, Progetto } from '../../db/types';
import { materialeNuovo, type MaterialeNesting } from '../documentoNesting';
import { consumoMateriale, posizioneDaFoto, senzaAbbondanze, vetriDaFoto } from '../invioMedis';

// IL SOPRALLUOGO PER MEDIS: vetri con le misure reali, esposizione, nesting della bobina.
const SCALA = { scala: { px: 1, reale: 1, unita: 'cm' as const }, piano: null, piani: undefined };
const base = { fotoId: 'f', zIndex: 0, colore: '#fff', spessore: 2, unita: 'cm', stato: 'reale' };

const poligono = (
  id: string,
  [l, a]: [number, number],
  extra: Record<string, unknown> = {}
): Annotazione =>
  ({
    ...base,
    id,
    tipo: 'quotaPoligono',
    punti: [
      { x: 0, y: 0 },
      { x: l, y: 0 },
      { x: l, y: a },
      { x: 0, y: a }
    ],
    segmenti: [
      { da: 0, a: 1, valore: l, abbInizio: 5, abbFine: 5 },
      { da: 1, a: 2, valore: a, abbInizio: 3 }
    ],
    abbPerimetro: 2,
    ...extra
  }) as unknown as Annotazione;

const cerchio = (id: string): Annotazione =>
  ({
    ...base,
    id,
    tipo: 'quotaRaggio',
    centro: { x: 50, y: 50 },
    bordo: { x: 80, y: 50 },
    modo: 'diametro',
    valore: 60,
    margine: 4,
    nota: 'Oblò'
  }) as unknown as Annotazione;

const linea = { ...base, id: 'l', tipo: 'quotaLineare' } as unknown as Annotazione;

const progetto = {
  sezioni: [
    { id: 's1', nome: 'Vetrine via Roma', ordine: 0, esposizione: 'SW' },
    { id: 's2', nome: 'Retro', ordine: 1 }
  ]
} as unknown as Pick<Progetto, 'sezioni'>;

describe('senza abbondanze', () => {
  it('toglie abbondanze e margini a ogni livello, il resto resta', () => {
    const p = senzaAbbondanze(poligono('p', [200, 100]) as unknown as Record<string, unknown>);
    expect(p).not.toHaveProperty('abbPerimetro');
    expect((p.segmenti as Record<string, unknown>[])[0]).toEqual({ da: 0, a: 1, valore: 200 });
    expect(senzaAbbondanze({ margine: 3, valore: 60 })).toEqual({ valore: 60 });
    expect(senzaAbbondanze([1, null, 'x'])).toEqual([1, null, 'x']);
  });
});

describe('i vetri del sopralluogo', () => {
  const foto = [
    { id: 'a', sezioneId: 's1', geotag: { lat: 46, lng: 11.1 }, ...SCALA },
    { id: 'b', sezioneId: 's1', esposizione: 'W' as const, esposizioneGradi: 262, geotag: { lat: 46.02, lng: 11.3 }, ...SCALA },
    { id: 'c', sezioneId: 's2', geotag: null, ...SCALA },
    { id: 'd', ePianta: true, geotag: null, ...SCALA }
  ];
  const ann: Record<string, Annotazione[]> = {
    a: [poligono('p1', [200, 100], { etichetta: 'VETRINA SX' }), linea],
    b: [poligono('p2', [150, 250])],
    c: [cerchio('c1')],
    d: [poligono('p3', [999, 999])]
  };
  const vetri = vetriDaFoto(progetto, foto, (id) => ann[id] ?? []);

  it('misure REALI (senza abbondanze), in mm; le quote lineari e le piante no', () => {
    expect(vetri.map((v) => [v.nome, v.larghezzaMm, v.altezzaMm])).toEqual([
      ['VETRINA SX', 2000, 1000],
      ['Vetro 2', 1500, 2500],
      ['Oblò', 600, 600]
    ]);
  });

  it('esposizione: della foto se detta, altrimenti della sezione', () => {
    expect(vetri.map((v) => [v.sezione, v.esposizione])).toEqual([
      ['Vetrine via Roma', 'SW'],
      ['Vetrine via Roma', 'W'],
      ['Retro', null]
    ]);
    expect(vetri[2].forma).toBe('cerchio');
    expect(vetri.map((v) => v.esposizioneGradi)).toEqual([null, 262, null]);
  });

  it('il punto è la media dei geotag', () => {
    expect(posizioneDaFoto(foto)).toEqual({ lat: 46.01, lon: 11.2 });
    expect(posizioneDaFoto([{ ...foto[2] }])).toBeNull();
  });
});

describe('il consumo di bobina del piano di taglio', () => {
  it('bobina: larghezza, metri lineari, m² dei pezzi e resa', () => {
    const m: MaterialeNesting = {
      ...materialeNuovo('m1', 'Solare'),
      modo: 'bobina',
      bobina: { larghezza: 1520, metri: 30 },
      lama: 0,
      abbondanza: 0,
      margine: 0,
      pezzi: [{ id: 'x', nome: 'V', larghezza: 1500, altezza: 1000, quantita: 3, ruotabile: true, tinta: 0 }]
    };
    const c = consumoMateriale(m);
    expect(c).toMatchObject({ nome: 'Solare', modo: 'bobina', bobinaMm: 1520, mqPezzi: 4.5, rotoli: 1 });
    expect(c.metriLineari).toBeCloseTo(3, 1);
    expect(c.resa).toBeGreaterThan(95);
  });
  it('i pezzi più larghi della bobina restano fuori, e si dicono', () => {
    const m: MaterialeNesting = {
      ...materialeNuovo('m3', 'Solare'),
      modo: 'bobina',
      bobina: { larghezza: 1520, metri: 30 },
      pezzi: [
        { id: 'g', nome: 'VETRINA GRANDE', larghezza: 2500, altezza: 2600, quantita: 1, ruotabile: true, tinta: 0 },
        { id: 'p', nome: 'FINESTRA', larghezza: 1200, altezza: 1400, quantita: 1, ruotabile: true, tinta: 0 }
      ]
    };
    expect(consumoMateriale(m).pezziFuori).toEqual(['VETRINA GRANDE']);
  });
  it('lastre: solo i m² dei pezzi', () => {
    const m: MaterialeNesting = {
      ...materialeNuovo('m2', 'Acidato'),
      modo: 'lastre',
      pezzi: [{ id: 'x', nome: 'V', larghezza: 500, altezza: 400, quantita: 2, ruotabile: true, tinta: 0 }]
    };
    expect(consumoMateriale(m)).toMatchObject({ modo: 'lastre', bobinaMm: null, metriLineari: null, mqPezzi: 0.4 });
  });
});
