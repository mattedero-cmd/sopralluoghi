import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../utils/schermo', () => ({ mantieniSchermoAcceso: () => () => {} }));

import { db } from '../../db/db';
import * as R from '../../db/repository';
import { esportaBackup, importaBackup } from '../../db/backup';
import { sincronizza } from '../sincronizzazione';
import { IMPOSTAZIONI_DEFAULT, type Annotazione, type Callout, type Foto, type Impostazioni, type QuotaPoligono } from '../../db/types';

/**
 * LA SINCRONIZZAZIONE NON DEVE PORTARE VIA NIENTE.
 *
 * L'indice sul cloud è quello della volta PRIMA: tutto quello che è stato
 * corretto dopo sta solo su questo telefono. Qui la si esegue davvero, contro
 * un cloud finto fatto di una mappa.
 */
const byte = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer;
const testo = (b: unknown) => (b instanceof ArrayBuffer ? new TextDecoder().decode(b) : `non sono byte: ${JSON.stringify(b)}`);
const attendi = () => new Promise((r) => setTimeout(r, 4));
const stile = { colore: '#ffc400', spessore: 3, dimensioneTesto: 28 };
const foto = (x: Partial<Foto> = {}) =>
  ({
    origine: byte('PIXEL'), origineTipo: 'image/jpeg', miniatura: byte('mini'), miniaturaTipo: 'image/jpeg',
    larghezzaPx: 1000, altezzaPx: 800, dataScatto: 1, geotag: null, didascalia: '', noteDato: '', scala: null, ...x
  }) as Omit<Foto, 'id' | 'progettoId' | 'ordine' | 'creataIl' | 'modificataIl'>;
const vetro = (fotoId: string, id: string, b: number, h: number) =>
  ({
    id, fotoId, tipo: 'quotaPoligono', zIndex: 1, creatoIl: 5, unita: 'cm', stato: 'reale', stile,
    punti: [{ x: 0, y: 0 }, { x: b, y: 0 }, { x: b, y: h }, { x: 0, y: h }],
    segmenti: [{ da: 0, a: 1, valore: b }, { da: 0, a: 3, valore: h }]
  }) as unknown as Annotazione;
const dettaglio = (fotoId: string, immagine = 'SERRATURA') =>
  ({
    id: 'dett', fotoId, tipo: 'callout', zIndex: 2, stile, etichetta: 'A', fotoDettaglio: byte(immagine),
    sorgente: { x: 0, y: 0, width: 10, height: 10 }, inserto: { x: 0, y: 0, width: 10, height: 10 }
  }) as unknown as Annotazione;
const misura = async (id: string) =>
  ((await db.annotazioni.get(id)) as QuotaPoligono | undefined)?.segmenti?.map((s) => s.valore).join('×') ?? 'non c’è';
const fotoDettaglio = async () => testo(((await db.annotazioni.get('dett')) as Callout).fotoDettaglio);

// ---- il cloud finto: oggetti in una mappa, permesso di accesso che cambia a ogni uso
const nuvola = new Map<string, Blob>();
let valido = 'r0';
let giri = 0;
vi.stubGlobal('fetch', async (url: string, o: { body?: string } = {}) => {
  const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status });
  if (url.includes('/auth/v1/token')) {
    if (JSON.parse(o.body!).refresh_token !== valido) return json({ msg: 'Invalid Refresh Token: Already Used' }, 400);
    valido = `r${++giri}`;
    return json({ access_token: 'a', refresh_token: valido, user: { id: 'u' } });
  }
  if (url.includes('/object/list/')) {
    const { prefix, offset } = JSON.parse(o.body!);
    return json(offset ? [] : [...nuvola.keys()].filter((k) => k.startsWith(prefix)).map((k) => ({ name: k.slice(prefix.length) })));
  }
  const k = url.split('/object/backup/')[1];
  return nuvola.has(k) ? new Response(nuvola.get(k)!) : new Response('no', { status: 404 });
});
vi.stubGlobal('XMLHttpRequest', class {
  upload = {};
  status = 200;
  responseText = '';
  onload = () => {};
  u = '';
  open(_m: string, u: string) { this.u = u; }
  setRequestHeader() {}
  send(b: Blob) { nuvola.set(this.u.split('/object/backup/')[1], b); setTimeout(() => this.onload(), 0); }
});
const memoria = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => memoria.get(k) ?? null, setItem: (k: string, v: string) => void memoria.set(k, v) });

const collega = async () =>
  db.impostazioni.put({
    ...IMPOSTAZIONI_DEFAULT,
    cloud: { url: 'https://x', anonKey: 'k', email: 'e', refreshToken: valido, userId: 'u', ultimoBackup: null }
  });
const tabelle = ['cartelle', 'progetti', 'foto', 'annotazioni', 'impostazioni', 'clienti', 'preventivi', 'nesting', 'disegni', 'porte'] as const;
type Archivio = { dati: Record<string, unknown[]>; memoria: Array<[string, string]> };
/** due telefoni: quello che c'è su uno, messo da parte mentre si lavora sull'altro */
const mettiDaParte = async (): Promise<Archivio> => {
  const dati: Record<string, unknown[]> = {};
  for (const t of tabelle) dati[t] = await db.table(t).toArray();
  return { dati, memoria: [...memoria] };
};
const prendi = async (a: Archivio | null) => {
  memoria.clear();
  for (const [k, v] of a?.memoria ?? []) memoria.set(k, v);
  for (const t of tabelle) {
    await db.table(t).clear();
    if (a) await db.table(t).bulkPut(a.dati[t] as never[]);
  }
  await collega();
};

beforeEach(async () => {
  await db.delete();
  await db.open();
  nuvola.clear();
  memoria.clear();
  valido = 'r0';
  await collega();
});

const base = async () => {
  const p = await R.creaProgetto({ nome: 'Casa', cliente: '', luogo: '' }, null);
  const f = await R.aggiungiFoto(p.id, foto());
  await R.salvaAnnotazioniFoto(f.id, [vetro(f.id, 'q', 100, 200), dettaglio(f.id)]);
  return { p, f };
};

describe('un telefono solo', () => {
  it('le correzioni fatte dopo l’ultima sincronizzazione restano, qui e sul cloud', async () => {
    const { p, f } = await base();
    const porta = await R.salvaPorta({ progettoId: p.id, descrizione: 'luce 800', config: {}, righe: [] });
    await R.salvaNesting('n', 'Taglio', { pezzi: 1 });
    await sincronizza();
    await attendi();
    await R.salvaAnnotazioniFoto(f.id, [vetro(f.id, 'q', 125, 210), dettaglio(f.id)]);
    await R.aggiornaProgetto(p.id, { nome: 'Casa Bianchi', stato: 'completato' });
    await R.salvaPorta({ id: porta.id, progettoId: p.id, descrizione: 'luce 900', config: {}, righe: [] });
    await R.salvaNesting('n', 'Taglio', { pezzi: 2 });
    await sincronizza();
    expect(await misura('q')).toBe('125×210');
    expect(await db.progetti.get(p.id)).toMatchObject({ nome: 'Casa Bianchi', stato: 'completato' });
    expect((await db.porte.get(porta.id))!.descrizione).toBe('luce 900');
    expect((await db.nesting.get('n'))!.documento).toEqual({ pezzi: 2 });
    expect(await fotoDettaglio()).toBe('SERRATURA');
    const indice = JSON.parse(await nuvola.get('u/indice.json')!.text());
    expect(indice.annotazioni.find((a: { id: string }) => a.id === 'q').segmenti[0].valore).toBe(125);
  });

  it('quello che si elimina non torna', async () => {
    const { p, f } = await base();
    const via = await R.creaProgetto({ nome: 'Da buttare', cliente: '', luogo: '' }, null);
    const f2 = await R.aggiungiFoto(p.id, foto());
    await sincronizza();
    await attendi();
    await R.salvaAnnotazioniFoto(f.id, []);
    await R.eliminaFoto(f2.id);
    await R.eliminaProgetto(via.id);
    await sincronizza();
    await sincronizza();
    expect(await misura('q')).toBe('non c’è');
    expect(await db.foto.get(f2.id)).toBeUndefined();
    expect(await db.progetti.get(via.id)).toBeUndefined();
  });

  it('i volti cancellati per sempre si cancellano anche dalla copia sul cloud', async () => {
    const { f } = await base();
    await sincronizza();
    await attendi();
    await R.incorporaCensureFoto(f.id, byte('VOLTO-CANCELLATO'), byte('m'));
    await sincronizza();
    expect(await nuvola.get(`u/foto/${f.id}.jpg`)!.text()).toBe('VOLTO-CANCELLATO');
  });
});

describe('due telefoni', () => {
  it('l’altro riceve foto, misure, dettagli; e le correzioni più recenti vanno nei due sensi', async () => {
    const { p, f } = await base();
    await sincronizza();
    const uno = await mettiDaParte();
    await prendi(null);
    await sincronizza();
    expect(await misura('q')).toBe('100×200');
    expect(await fotoDettaglio()).toBe('SERRATURA');
    // sul secondo si corregge la misura; sul primo, dopo, si sposta la foto in una sezione
    await attendi();
    await R.salvaAnnotazioniFoto(f.id, [vetro(f.id, 'q', 130, 210), dettaglio(f.id, 'CERNIERA')]);
    await sincronizza();
    const due = await mettiDaParte();
    await prendi(uno);
    await attendi();
    const s = await R.creaSezione(p.id, 'Piano 1');
    await R.assegnaFotoSezione(f.id, s.id);
    await sincronizza();
    // la foto toccata per ultima è quella di qui, ma le MISURE più recenti sono le altre
    expect(await misura('q')).toBe('130×210');
    expect(await fotoDettaglio()).toBe('CERNIERA');
    expect((await db.foto.get(f.id))!.sezioneId).toBe(s.id);
    await prendi(due);
    await sincronizza();
    expect(await misura('q')).toBe('130×210');
    expect((await db.foto.get(f.id))!.sezioneId).toBe(s.id);
  });

  it('una sezione tolta e i pixel rifatti arrivano anche di là', async () => {
    const p = await R.creaProgetto({ nome: 'Casa', cliente: '', luogo: '' }, null);
    const s = await R.creaSezione(p.id, 'Piano 1');
    const f = await R.aggiungiFoto(p.id, foto({ sezioneId: s.id, etichetta: '307' }));
    await sincronizza();
    const uno = await mettiDaParte();
    await prendi(null);
    await sincronizza();
    const due = await mettiDaParte();
    await prendi(uno);
    await attendi();
    await R.assegnaFotoSezione(f.id, null);
    await R.aggiornaFoto(f.id, { etichetta: undefined });
    await R.incorporaCensureFoto(f.id, byte('VOLTO-CANCELLATO'), byte('m'));
    await sincronizza();
    await prendi(due);
    await sincronizza();
    const g = (await db.foto.get(f.id))!;
    expect([g.sezioneId, g.etichetta, testo(g.origine)]).toEqual([undefined, undefined, 'VOLTO-CANCELLATO']);
  });
});

describe('le impostazioni', () => {
  const dati = async () => {
    const i = await R.leggiImpostazioni();
    return [i.professionista.nome, i.fiscale.regime, i.pdf.pieDiPagina].join(' · ');
  };
  const scriviDati = async () => {
    const i = await R.leggiImpostazioni();
    await R.salvaImpostazioni({
      ...i,
      professionista: { ...i.professionista, nome: 'Anna' },
      fiscale: { ...i.fiscale, regime: 'ordinario' },
      pdf: { ...i.pdf, pieDiPagina: 'P.IVA 1' }
    });
  };
  const cloud = () => ({ url: 'https://x', anonKey: 'k', email: 'e', refreshToken: valido, userId: 'u', ultimoBackup: null });
  /** il telefono nuovo: vuoto, e nelle Impostazioni si scrive solo il collegamento al cloud */
  const telefonoNuovo = async () => {
    await prendi(null);
    await db.impostazioni.clear();
    await R.salvaImpostazioni({ cloud: cloud() });
  };
  /** si torna sul telefono messo da parte, con le SUE impostazioni e l'accesso ancora buono */
  const riprendi = async (a: Archivio) => {
    await prendi(a);
    const sue = a.dati.impostazioni[0] as Impostazioni;
    await db.impostazioni.put({ ...sue, cloud: { ...sue.cloud!, refreshToken: valido } });
  };

  it('collegare un telefono nuovo non azzera i dati professionali', async () => {
    await scriviDati();
    await sincronizza();
    const uno = await mettiDaParte();
    await attendi();
    await telefonoNuovo();
    await sincronizza();
    expect(await dati()).toBe('Anna · ordinario · P.IVA 1');
    await riprendi(uno);
    await sincronizza();
    expect(await dati()).toBe('Anna · ordinario · P.IVA 1');
  });

  it('e se lì si era già scritto qualcosa si aggiunge al resto, su tutti e due', async () => {
    await scriviDati();
    await sincronizza();
    const uno = await mettiDaParte();
    await attendi();
    await telefonoNuovo();
    await R.salvaImpostazioni((i) => ({ unitaDefault: 'mm', professionista: { ...i.professionista, telefono: '333' } }));
    await sincronizza();
    const tutto = async () => `${await dati()} · ${(await R.leggiImpostazioni()).professionista.telefono} · ${(await R.leggiImpostazioni()).unitaDefault}`;
    expect(await tutto()).toBe('Anna · ordinario · P.IVA 1 · 333 · mm');
    const due = await mettiDaParte();
    await riprendi(uno);
    await sincronizza();
    expect(await tutto()).toBe('Anna · ordinario · P.IVA 1 · 333 · mm');
    // da qui in poi vince l'ultima modifica, anche quando si svuota un campo
    await attendi();
    await R.salvaImpostazioni((i) => ({ pdf: { ...i.pdf, pieDiPagina: '' } }));
    await sincronizza();
    await riprendi(due);
    await sincronizza();
    expect(await tutto()).toBe('Anna · ordinario ·  · 333 · mm');
  });

  it('scrivere un campo mentre si sincronizza non rimette l’accesso già usato', async () => {
    const prima = await R.leggiImpostazioni();
    const giro = sincronizza();
    await vi.waitFor(async () => expect((await R.leggiImpostazioni()).cloud!.refreshToken).not.toBe(prima.cloud!.refreshToken));
    await R.salvaImpostazioni({ professionista: { ...prima.professionista, telefono: '333' } });
    await giro;
    await sincronizza();
    expect((await R.leggiImpostazioni()).professionista.telefono).toBe('333');
  });

  it('un accesso scaduto dice che cosa fare', async () => {
    await db.impostazioni.put({ ...IMPOSTAZIONI_DEFAULT, cloud: { ...cloud(), refreshToken: 'vecchio' } });
    await expect(sincronizza()).rejects.toThrow('tocca «Disconnetti»');
  });

  it('un backup fatto senza averle compilate non svuota quelle di qui', async () => {
    const vuoto = await esportaBackup();
    await scriviDati();
    const pieno = await esportaBackup();
    await importaBackup(vuoto);
    expect(await dati()).toBe('Anna · ordinario · P.IVA 1');
    await db.impostazioni.clear();
    await importaBackup(pieno);
    expect(await dati()).toBe('Anna · ordinario · P.IVA 1');
  });
});

describe('quello che torna si deve vedere', () => {
  it('una foto misurata di là dopo che qui si è eliminato il progetto torna col suo progetto', async () => {
    const { p, f } = await base();
    const altra = await R.aggiungiFoto(p.id, foto());
    await sincronizza();
    const uno = await mettiDaParte();
    await prendi(null);
    await sincronizza();
    const due = await mettiDaParte();
    await prendi(uno);
    await attendi();
    await R.eliminaProgetto(p.id);
    const unoSenza = await mettiDaParte();
    await prendi(due);
    await attendi();
    await R.salvaAnnotazioniFoto(f.id, [vetro(f.id, 'q', 140, 210)]);
    await sincronizza();
    await prendi(unoSenza);
    await sincronizza();
    expect((await db.foto.toArray()).map((x) => x.id)).toEqual([f.id]);
    expect(await misura('q')).toBe('140×210');
    expect((await db.progetti.get(p.id))?.nome).toBe('Casa');
    expect(await db.foto.get(altra.id)).toBeUndefined();
  });

  it('due cartelle spostate una dentro l’altra, ognuna su un telefono, restano raggiungibili', async () => {
    const a = await R.creaCartella('A', null);
    await attendi();
    const b = await R.creaCartella('B', null);
    await sincronizza();
    const uno = await mettiDaParte();
    await prendi(null);
    await sincronizza();
    await attendi();
    await R.spostaCartella(a.id, b.id);
    await sincronizza();
    const due = await mettiDaParte();
    await prendi(uno);
    await attendi();
    await R.spostaCartella(b.id, a.id);
    await sincronizza();
    const madri = async () => (await db.cartelle.orderBy('id').toArray()).map((c) => `${c.nome}<${c.parentId === a.id ? 'A' : c.parentId === b.id ? 'B' : '-'}`).sort();
    expect(await madri()).toEqual(['A<-', 'B<A']);
    await prendi(due);
    await sincronizza();
    expect(await madri()).toEqual(['A<-', 'B<A']);
  });
});

describe('il backup su file', () => {
  it('la foto scattata dentro un dettaglio torna, e un backup vecchio non rovina quella buona', async () => {
    await base();
    const file = await esportaBackup();
    await prendi(null);
    await importaBackup(file);
    expect(await misura('q')).toBe('100×200');
    expect(await fotoDettaglio()).toBe('SERRATURA');
  });

  it('dopo il ripristino di un backup di ieri il cloud funziona ancora', async () => {
    await base();
    const file = await esportaBackup();
    await sincronizza();
    await sincronizza();
    await importaBackup(file);
    await expect(sincronizza()).resolves.toMatchObject({ progetti: 1 });
  });
});
