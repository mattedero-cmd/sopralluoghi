import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import JSZip from 'jszip';
import { db } from '../db';
import * as R from '../repository';
import { fotoInGriglia, fotoLeggere } from '../fotoLeggere';
import { esportaBackup, importaBackup } from '../backup';
import type { Annotazione, Foto } from '../types';

/**
 * L'ARCHIVIO INTERO NON STA IN MEMORIA.
 *
 * Con qualche centinaio di foto il telefono chiudeva l'app: ad aprirla, a
 * cercare, a fare il backup. Qui si controlla che nessuno chieda più «tutte le
 * foto» in una volta, e che il backup resti quello di sempre.
 */
const byte = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer;
const testo = (b: ArrayBuffer) => new TextDecoder().decode(b);
const foto = (x: Partial<Foto> = {}) =>
  ({
    origine: byte('PIXEL'),
    origineTipo: 'image/jpeg',
    miniatura: byte('mini'),
    miniaturaTipo: 'image/jpeg',
    larghezzaPx: 1000,
    altezzaPx: 800,
    dataScatto: 1,
    geotag: null,
    didascalia: '',
    noteDato: '',
    scala: null,
    ...x
  }) as Omit<Foto, 'id' | 'progettoId' | 'ordine' | 'creataIl' | 'modificataIl'>;

const memoria = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => memoria.get(k) ?? null,
  setItem: (k: string, v: string) => void memoria.set(k, v)
});

beforeEach(async () => {
  vi.restoreAllMocks();
  await db.delete();
  await db.open();
  memoria.clear();
});

const casa = async (nome = 'Casa') => {
  const p = await R.creaProgetto({ nome, cliente: '', luogo: '' }, null);
  const f = [];
  for (const didascalia of ['bagno', 'cucina', 'sala']) {
    f.push(await R.aggiungiFoto(p.id, foto({ didascalia, origine: byte(`PIXEL ${didascalia}`) })));
  }
  return { p, f };
};

describe('le foto senza i pixel', () => {
  it('portano i dati ma non le immagini, e dicono quale è andata persa', async () => {
    const { p, f } = await casa();
    await casa('Altra');
    await db.foto.update(f[1].id, { origine: new ArrayBuffer(0) });
    expect(await fotoLeggere()).toHaveLength(6);
    const leggere = await fotoLeggere(p.id);
    expect(leggere).toHaveLength(3);
    for (const x of leggere) expect('origine' in x || 'miniatura' in x).toBe(false);
    expect(leggere.filter((x) => x.danneggiata).map((x) => x.id)).toEqual([f[1].id]);
  });

  it('in griglia hanno la miniatura e sono in ordine', async () => {
    const { p, f } = await casa();
    await R.riordinaFoto([f[2], f[0], f[1]]);
    const griglia = await fotoInGriglia(p.id);
    expect(griglia.map((x) => x.didascalia)).toEqual(['sala', 'bagno', 'cucina']);
    expect(testo(griglia[0].miniatura)).toBe('mini');
    expect('origine' in griglia[0]).toBe(false);
  });

  it('una freccia riscrive solo le due foto che si scambiano di posto', async () => {
    const { p, f } = await casa();
    const quarta = await R.aggiungiFoto(p.id, foto({ didascalia: 'terrazzo' }));
    const legge = vi.spyOn(db.foto, 'get');
    const scrive = vi.spyOn(db.foto, 'put');
    await R.riordinaFoto([f[0], f[2], f[1], quarta]);
    expect(legge.mock.calls.length + scrive.mock.calls.length).toBeLessThanOrEqual(4);
    expect((await fotoInGriglia(p.id)).map((x) => x.didascalia)).toEqual(['bagno', 'sala', 'cucina', 'terrazzo']);
    // una fila già giusta non si tocca
    legge.mockClear();
    scrive.mockClear();
    await R.riordinaFoto(await fotoInGriglia(p.id));
    expect(legge).not.toHaveBeenCalled();
    expect(scrive).not.toHaveBeenCalled();
    // due foto con lo stesso posto: si rinumera da capo
    await db.foto.update(f[0].id, { ordine: 7 });
    await db.foto.update(f[1].id, { ordine: 7 });
    const [a, b, c, d] = await fotoInGriglia(p.id);
    await R.riordinaFoto([d, a, b, c]);
    expect((await fotoInGriglia(p.id)).map((x) => x.id)).toEqual([d.id, a.id, b.id, c.id]);
    // e i pixel sono sempre i suoi
    expect(testo((await db.foto.get(f[2].id))!.origine)).toBe('PIXEL sala');
  });

  it('all’avvio le foto si riguardano una volta sola, e quella col vecchio formato si converte', async () => {
    const { f } = await casa();
    const { origine: _o, ...resto } = (await db.foto.get(f[0].id))!;
    await db.foto.put({ ...resto, blobOriginale: new Blob(['VECCHIA']) } as never);
    await R.migraFotoLegacy();
    // (in questo ambiente un Blob non sopravvive all'archivio: conta che si sia guardata)
    expect((await db.foto.get(f[0].id))!.origine).toBeInstanceOf(ArrayBuffer);
    const legge = vi.spyOn(db.foto, 'get');
    await R.migraFotoLegacy();
    expect(legge).not.toHaveBeenCalled();
  });
});

describe('il backup, una foto alla volta', () => {
  it('chi lo fa e chi lo ripristina non chiede mai tutte le foto insieme', async () => {
    const { p, f } = await casa();
    await R.salvaAnnotazioniFoto(f[0].id, [
      { id: 'n', fotoId: f[0].id, tipo: 'nota', zIndex: 1, testo: 'qui' } as unknown as Annotazione
    ]);
    const tutte = vi.spyOn(db.foto, 'toArray');
    const tante = vi.spyOn(db.foto, 'bulkPut');
    const file = await esportaBackup();
    await R.eliminaProgetto(p.id);
    expect(await db.foto.count()).toBe(0);
    expect(await importaBackup(file)).toEqual({ cartelle: 0, progetti: 1, foto: 3, annotazioni: 1 });
    expect(tutte).not.toHaveBeenCalled();
    expect(tante).not.toHaveBeenCalled();
    expect(testo((await db.foto.get(f[1].id))!.origine)).toBe('PIXEL cucina');
    expect(testo((await db.foto.get(f[1].id))!.miniatura)).toBe('mini');
    expect(await db.annotazioni.get('n')).toMatchObject({ testo: 'qui' });
  });

  it('un backup fatto finora, e uno rifatto al computer, si ripristinano ancora', async () => {
    const { p, f } = await casa();
    const nuovo = await JSZip.loadAsync(await (await esportaBackup()).arrayBuffer());
    for (const compression of ['STORE', 'DEFLATE'] as const) {
      const file = new Blob([await nuovo.generateAsync({ type: 'arraybuffer', compression })]);
      await R.eliminaProgetto(p.id);
      expect((await importaBackup(file)).foto).toBe(3);
      expect(testo((await db.foto.get(f[2].id))!.origine)).toBe('PIXEL sala');
    }
  });

  it('se lo spazio finisce a metà, l’archivio resta com’era e lo si dice', async () => {
    const { p } = await casa();
    const file = await esportaBackup();
    await R.eliminaProgetto(p.id);
    const { p: qui } = await casa('Quello che c’era');
    const scrive = db.foto.put.bind(db.foto);
    let n = 0;
    vi.spyOn(db.foto, 'put').mockImplementation(((x: Foto) => {
      if (++n === 3) throw new DOMException('no space', 'QuotaExceededError');
      return scrive(x);
    }) as never);
    await expect(importaBackup(file)).rejects.toThrow(/Spazio esaurito/);
    expect((await db.progetti.toArray()).map((x) => x.id)).toEqual([qui.id]);
    expect(await db.foto.count()).toBe(3);
    expect(await db.foto.where('progettoId').equals(p.id).count()).toBe(0);
  });

  it('un pacchetto a cui manca una foto non si comincia', async () => {
    const { p, f } = await casa();
    const monco = await JSZip.loadAsync(await (await esportaBackup()).arrayBuffer());
    monco.remove(`foto/${f[1].id}.jpg`);
    await R.eliminaProgetto(p.id);
    const file = new Blob([await monco.generateAsync({ type: 'arraybuffer', compression: 'STORE' })]);
    await expect(importaBackup(file)).rejects.toThrow(/manca l'immagine/);
    expect(await db.foto.count()).toBe(0);
    await expect(importaBackup(new Blob(['ciao']))).rejects.toThrow(/non è un backup/);
  });
});

describe('copie e traslochi, una foto alla volta', () => {
  /** quante volte si sono lette in un colpo solo le foto di un progetto */
  const lettureIntere = () => {
    const raccolta = Object.getPrototypeOf(db.foto.toCollection());
    const vero = raccolta.toArray;
    let n = 0;
    vi.spyOn(raccolta, 'toArray').mockImplementation(function (this: { _ctx: { table: { name: string } } }, ...a: unknown[]) {
      if (this._ctx.table.name === 'foto') n++;
      return vero.apply(this, a);
    });
    return () => n;
  };

  it('duplicare un progetto o una sezione, e spostarla, non carica tutte le immagini', async () => {
    const { p, f } = await casa();
    const altra = await R.creaProgetto({ nome: 'Altra', cliente: '', luogo: '' }, null);
    const terza = await R.creaProgetto({ nome: 'Terza', cliente: '', luogo: '' }, null);
    const s = await R.creaSezione(p.id, 'Piano 1');
    await R.assegnaFotoSezione(f[0].id, s.id);
    await R.assegnaFotoSezione(f[1].id, s.id);
    // un dettaglio la cui foto principale resta di qua
    await db.foto.update(f[0].id, { dettaglioDi: { fotoId: f[2].id, etichettaId: 'e' } as Foto['dettaglioDi'] });
    const letture = lettureIntere();

    const copia = await R.duplicaProgetto(p.id);
    await R.duplicaSezioneInProgetto(p.id, s.id, altra.id);
    const esito = await R.spostaSezioneInProgetto(p.id, s.id, terza.id);
    expect(letture()).toBe(0);
    vi.restoreAllMocks();

    const immagini = async (id: string) =>
      (await db.foto.where('progettoId').equals(id).sortBy('ordine')).map((x) => `${testo(x.origine)}/${testo(x.miniatura)}`);
    expect(await immagini(copia.id)).toEqual(['PIXEL bagno/mini', 'PIXEL cucina/mini', 'PIXEL sala/mini']);
    expect(await immagini(altra.id)).toEqual(['PIXEL bagno/mini', 'PIXEL cucina/mini']);
    expect(await immagini(terza.id)).toEqual(['PIXEL bagno/mini', 'PIXEL cucina/mini']);
    expect(await immagini(p.id)).toEqual(['PIXEL sala/mini']);
    // il legame col dettaglio rimasto indietro si scioglie, e si dice
    expect(esito.legamiSciolti).toBe(1);
    expect('dettaglioDi' in (await db.foto.get(f[0].id))!).toBe(false);
  });
});

describe('cartelle che non ci sono più', () => {
  it('eliminare quella interna di due finite una dentro l’altra non porta via l’altra', async () => {
    const a = await R.creaCartella('A', null);
    const b = await R.creaCartella('B', a.id);
    await db.cartelle.update(a.id, { parentId: b.id, creataIl: 1 });
    await db.cartelle.update(b.id, { creataIl: 2 });
    const p = await R.creaProgetto({ nome: 'in A', cliente: '', luogo: '' }, a.id);
    await R.creaProgetto({ nome: 'in B', cliente: '', luogo: '' }, b.id);
    expect((await R.contenutoCartella(b.id)).progetti).toBe(1);
    await expect(R.spostaCartella(a.id, b.id)).rejects.toThrow(/ciclo/);
    await R.eliminaCartella(b.id);
    expect((await db.cartelle.toArray()).map((c) => c.nome)).toEqual(['A']);
    expect((await db.progetti.toArray()).map((x) => x.id)).toEqual([p.id]);
  });
});
