import { describe, expect, it } from 'vitest';
import { alberatura } from '../cartelle';
import type { Cartella } from '../../db/types';

const c = (id: string, parentId: string | null = null, creataIl = 1): Cartella => ({
  id,
  nome: id,
  parentId,
  creataIl,
  modificataIl: creataIl
});
const nomi = (l: Cartella[]) => l.map((x) => x.id).join('/');

describe('dove si vede ogni cosa', () => {
  const albero = alberatura([c('hotel'), c('piano1', 'hotel'), c('bagni', 'piano1'), c('altro')]);

  it('un albero in ordine resta com’è', () => {
    expect(nomi(albero.percorso('bagni'))).toBe('hotel/piano1/bagni');
    expect([albero.madre('bagni'), albero.madre('hotel'), albero.casa('piano1'), albero.casa(null)]).toEqual([
      'piano1',
      null,
      'piano1',
      null
    ]);
    expect(albero.conDiscendenti('hotel')).toEqual(['hotel', 'piano1', 'bagni']);
    expect(albero.percorso(null)).toEqual([]);
  });

  it('chi sta in una cartella che non c’è più si vede nella radice', () => {
    expect(albero.casa('eliminata')).toBeNull();
    expect(albero.casa(undefined)).toBeNull();
    expect(albero.percorso('eliminata')).toEqual([]);
    const orfana = alberatura([c('bagni', 'eliminata'), c('doccia', 'bagni')]);
    expect(orfana.madre('bagni')).toBeNull();
    expect(nomi(orfana.percorso('doccia'))).toBe('bagni/doccia');
  });

  it('due cartelle una dentro l’altra si raggiungono, e nessun giro resta senza fine', () => {
    for (const ordine of [0, 1]) {
      const due = [c('a', 'b', 20), c('b', 'a', 10), c('dentro', 'a'), c('fuori')];
      const giro = alberatura(ordine ? due : due.reverse());
      expect(giro.madre('b')).toBeNull(); // la più vecchia torna fuori
      expect(nomi(giro.percorso('dentro'))).toBe('b/a/dentro');
      expect(giro.conDiscendenti('a').sort()).toEqual(['a', 'dentro']);
      expect(giro.conDiscendenti('b').sort()).toEqual(['a', 'b', 'dentro']);
    }
    const daSola = alberatura([c('x', 'x')]);
    expect(daSola.madre('x')).toBeNull();
    expect(daSola.conDiscendenti('x')).toEqual(['x']);
  });

  it('qualunque archivio: ogni cartella si raggiunge dalla radice, una volta sola', () => {
    let seme = 5;
    const caso = (n: number) => (seme = (seme * 1103515245 + 12345) & 0x7fffffff) % n;
    for (let giro = 0; giro < 200; giro++) {
      const n = 1 + caso(9);
      const lista = Array.from({ length: n }, (_, i) =>
        c(`c${i}`, caso(4) === 0 ? null : caso(6) === 0 ? 'persa' : `c${caso(n)}`, caso(3))
      );
      const a = alberatura(lista);
      const viste = lista.filter((x) => a.madre(x.id) === null).flatMap((x) => a.conDiscendenti(x.id));
      expect(viste.sort()).toEqual(lista.map((x) => x.id).sort());
    }
  });
});
