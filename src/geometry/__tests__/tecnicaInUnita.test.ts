import { describe, expect, it } from 'vitest';
import { generaForo, generaSerie, generaSmusso, tecnicaInUnita } from '../quotaTecnica';
import type { QuotaTecnica } from '../../db/types';

// 100 px = 50 cm
const foto = { scala: { px: 100, reale: 50, unita: 'cm' as const }, piano: null };
const senzaScala = { scala: null, piano: null };
const stile = { colore: '#1a73e8', spessore: 3, dimensioneTesto: 24 };

const base = (parz: Partial<QuotaTecnica>): QuotaTecnica => ({
  id: 'q',
  fotoId: 'f',
  tipo: 'quotaTecnica',
  sottotipo: 'serie',
  verso: 'sinistra',
  unita: 'cm',
  valoreAuto: true,
  puntiOriginali: [],
  quote: [],
  partePerimetro: false,
  zIndex: 1,
  stile,
  ...parz
});

const punti = [
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 160, y: 0 }
];
const catena = (parz: Partial<QuotaTecnica> = {}) => {
  const g = generaSerie(punti, foto, { unita: 'cm', offset: 40, verso: 'sinistra' });
  return base({ lineaGuida: g.lineaGuida, puntiOriginali: punti, quote: g.quote, ...parz });
};

describe('cambiare unità a una quota tecnica', () => {
  it('quello che ha misurato la foto si rilegge nella nuova unità', () => {
    const q = tecnicaInUnita(catena(), 'mm', foto);
    expect(q.unita).toBe('mm');
    expect(q.quote.map((x) => x.valore)).toEqual([500, 300]);
  });

  it('il valore corretto a mano resta quello, convertito', () => {
    const c = catena({ valoreAuto: false });
    c.quote[0] = { ...c.quote[0], valore: 47.5 };
    const inMm = tecnicaInUnita(c, 'mm', foto);
    expect(inMm.quote.map((x) => x.valore)).toEqual([475, 300]);
    // e in metri i millimetri non si perdono
    expect(tecnicaInUnita(c, 'm', foto).quote.map((x) => x.valore)).toEqual([0.475, 0.3]);
    // andata e ritorno: si torna al numero scritto
    expect(tecnicaInUnita(inMm, 'cm', foto).quote.map((x) => x.valore)).toEqual([47.5, 30]);
  });

  it('la progressiva corretta a mano tiene il segno', () => {
    const c = catena({ sottotipo: 'progressiva', valoreAuto: false });
    c.quote[1] = { ...c.quote[1], valore: -12.4 };
    expect(tecnicaInUnita(c, 'mm', foto).quote.map((x) => x.valore)).toEqual([500, -124]);
  });

  it('senza calibrazione si corregge l’etichetta, non il numero', () => {
    const c = catena({ valoreAuto: false });
    c.quote = c.quote.map((x, i) => ({ ...x, valore: i === 0 ? 475 : null }));
    const q = tecnicaInUnita(c, 'mm', senzaScala);
    expect(q.unita).toBe('mm');
    expect(q.quote.map((x) => x.valore)).toEqual([475, null]);
  });

  it('foro e smusso corretti a mano: convertiti anche loro, scritta compresa', () => {
    const f = generaForo({ x: 100, y: 0 }, { x: 0, y: 100 }, { x: -100, y: 0 }, foto, {
      unita: 'cm',
      modo: 'diametro'
    })!;
    const foro = tecnicaInUnita(
      base({
        sottotipo: 'foro',
        valoreAuto: false,
        foro: { ...f.foro, raggioReale: 3.05, diametroReale: 6.1 }
      }),
      'mm',
      foto
    );
    expect([foro.foro!.raggioReale, foro.foro!.diametroReale]).toEqual([30.5, 61]);

    const s = generaSmusso({ x: 0, y: 0 }, { x: 100, y: 0 }, foto, {
      unita: 'cm',
      modo: 'C',
      angoloGradi: 45
    });
    const smusso = base({
      sottotipo: 'smusso',
      valoreAuto: false,
      smusso: { ...s.smusso, catetoReale: 1.25 }
    });
    expect(tecnicaInUnita(smusso, 'mm', foto).smusso!.designazione).toBe('C12,5');
    // in metri servono tre decimali, se no 12 mm diventavano «0,01»
    const inM = tecnicaInUnita(smusso, 'm', foto).smusso!;
    expect(inM.designazione).toBe('C0,013');
  });
});
