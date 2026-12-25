import { describe, expect, it } from 'vitest';
import type { Annotazione, Foto, Progetto } from '../../db/types';
import { codiceLocaleForma, numeriDelProgetto, numeriProgetto, percorsoDellaFoto } from '../nomenclatura';

/**
 * IL CODICE È UNO.
 *
 * Con le sezioni P1 e P2 le lettere ripartono: la finestra del secondo piano è
 * P2.A1. La foto condivisa e il preventivo numeravano senza guardare le
 * sezioni, e la stessa finestra arrivava in laboratorio come B1.
 */
const progetto = {
  cartellaId: null, etichetta: '',
  sezioni: [{ id: 's1', nome: 'Piano 1', etichetta: 'P1', ordine: 1 }, { id: 's2', nome: 'Piano 2', etichetta: 'P2', ordine: 2 }]
} as unknown as Progetto;
const foto = (id: string, ordine: number, sezioneId: string) => ({ id, progettoId: 'p', ordine, sezioneId }) as unknown as Foto;
const forma = (id: string, fotoId: string, creatoIl: number, extra: object = {}) =>
  ({ id, fotoId, tipo: 'quotaPoligono', zIndex: creatoIl, creatoIl, etichetta: '', punti: [], ...extra }) as unknown as Annotazione;

const FOTO = [foto('f2', 2, 's2'), foto('f1', 1, 's1'), foto('f3', 3, 's2')];
const FORME = [
  forma('a', 'f1', 1, { gruppoQuota: 'a' }),
  forma('b', 'f2', 2),
  forma('c', 'f3', 3),
  forma('copia', 'f2', 4, { gruppoQuota: 'a', soloEtichetta: true })
];

describe('numeriDelProgetto', () => {
  const numeri = numeriDelProgetto(progetto, [], FOTO, FORME);
  const codice = (id: string) => codiceLocaleForma(FORME.find((f) => f.id === id)!, numeri);

  it('le lettere ripartono in ogni sezione, in qualunque ordine arrivino le foto', () => {
    expect([codice('b'), codice('c')]).toEqual(['A1', 'B1']);
    expect(codiceLocaleForma(FORME[0], numeri)).toMatch(/^A1/);
  });

  it('sono gli stessi dell’editor e del PDF, che passano il percorso di ogni foto', () => {
    const ordinate = [...FOTO].sort((x, y) => x.ordine - y.ordine);
    const veri = numeriProgetto(
      ordinate,
      (id) => FORME.filter((f) => f.fotoId === id),
      (id) => percorsoDellaFoto(FOTO.find((f) => f.id === id)!, progetto, [])
    );
    for (const f of FORME) expect(codice(f.id)).toBe(codiceLocaleForma(f, veri));
    // e chi non guarda le sezioni ne ottiene altri: era questo il difetto
    const senza = numeriProgetto(ordinate, (id) => FORME.filter((f) => f.fotoId === id));
    expect(codiceLocaleForma(FORME[1], senza)).toBe('B1');
  });
});
