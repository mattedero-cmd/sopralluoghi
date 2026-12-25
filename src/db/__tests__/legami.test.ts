import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db';
import * as R from '../repository';
import { pezziDaProgetto } from '../../pdf/report';
import { essenzeDaPezzi } from '../../utils/documentoNesting';
import type { Annotazione, Etichetta, Foto, PresetProgetto, QuotaPoligono } from '../types';

/**
 * QUELLO CHE UNA FOTO SI PORTA DIETRO.
 *
 * Una foto non è sola: ha sopra misure ripetute su altre foto, etichette di
 * porte, materiali del preset. Spostandola, copiandola o buttandola via, il
 * piano di taglio di tutti e due i sopralluoghi deve restare quello giusto.
 */
const byte = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer;
const foto = (x: Partial<Foto> = {}) =>
  ({
    origine: byte('jpeg'), origineTipo: 'image/jpeg', miniatura: byte('m'), miniaturaTipo: 'image/jpeg',
    larghezzaPx: 1000, altezzaPx: 800, dataScatto: 1, geotag: null, didascalia: '', noteDato: '', scala: null, ...x
  }) as Omit<Foto, 'id' | 'progettoId' | 'ordine' | 'creataIl' | 'modificataIl'>;
const stile = { colore: '#ffc400', spessore: 3, dimensioneTesto: 28 };
let n = 0;
const vetro = (fotoId: string, id: string, b: number, h: number, x: object = {}): Annotazione =>
  ({
    id, fotoId, tipo: 'quotaPoligono', zIndex: ++n, creatoIl: 1000 + n, unita: 'cm', stato: 'reale', stile,
    punti: [{ x: 0, y: 0 }, { x: b, y: 0 }, { x: b, y: h }, { x: 0, y: h }],
    segmenti: [{ da: 0, a: 1, valore: b }, { da: 0, a: 3, valore: h }], ...x
  }) as unknown as Annotazione;
const copia = (fotoId: string, id: string, fam: string, x: object = {}): Annotazione =>
  ({
    id, fotoId, tipo: 'quotaPoligono', zIndex: ++n, creatoIl: 1000 + n, unita: 'cm', stato: 'reale', stile,
    soloEtichetta: true, gruppoQuota: fam, etichetta: '',
    punti: [{ x: 500, y: 500 }, { x: 900, y: 500 }, { x: 900, y: 900 }, { x: 500, y: 900 }], ...x
  }) as unknown as Annotazione;
const etichetta = (fotoId: string, id: string, portaId: string): Annotazione =>
  ({ id, fotoId, tipo: 'etichetta', zIndex: ++n, posizione: { x: 1, y: 1 }, lettera: 'Porta A', portaId, stile }) as unknown as Annotazione;
const progetto = (nome: string, x: object = {}, cartella: string | null = null) =>
  R.creaProgetto({ nome, cliente: '', luogo: '', ...x }, cartella);
/** i pezzi del piano di taglio, senza i codici: «3× 1000×2000» */
const taglio = async (id: string) =>
  (await pezziDaProgetto(id)).map((p) => `${p.quantita}× ${p.larghezza}×${p.altezza}`).sort().join(' | ') || '(niente)';
const annotazioniDi = async (progettoId: string) =>
  db.annotazioni.where('fotoId').anyOf(await db.foto.where('progettoId').equals(progettoId).primaryKeys()).toArray();

beforeEach(async () => {
  await db.delete();
  await db.open();
  n = 0;
});

describe('le misure ripetute', () => {
  it('duplicando un progetto ognuno tiene i suoi pezzi, e correggerne uno non tocca l’altro', async () => {
    const a = await progetto('Casa');
    const f = await R.aggiungiFoto(a.id, foto());
    await R.salvaAnnotazioniFoto(f.id, [
      vetro(f.id, 'orig', 100, 200, { gruppoQuota: 'orig' }), copia(f.id, 'c1', 'orig'), copia(f.id, 'c2', 'orig'), vetro(f.id, 'altra', 50, 60)
    ]);
    const prima = await taglio(a.id);
    expect(prima).toBe('1× 500×600 | 3× 1000×2000');
    const b = await R.duplicaProgetto(a.id);
    expect(await taglio(a.id)).toBe(prima);
    expect(await taglio(b.id)).toBe(prima);
    const orig = (await annotazioniDi(b.id)).find((x) => x.gruppoQuota && !(x as QuotaPoligono).soloEtichetta)!;
    await db.annotazioni.put(vetro(orig.fotoId, orig.id, 120, 200, { gruppoQuota: orig.gruppoQuota }));
    expect(await taglio(b.id)).toBe('1× 500×600 | 3× 1200×2000');
    expect(await taglio(a.id)).toBe(prima);
  });

  it('un progetto duplicato PRIMA della correzione, con lo stesso gruppo di qua e di là, conta giusto lo stesso', async () => {
    const a = await progetto('A');
    const b = await progetto('B');
    for (const [p, k] of [[a.id, 'x'], [b.id, 'y']]) {
      const f = await R.aggiungiFoto(p, foto());
      await R.salvaAnnotazioniFoto(f.id, [vetro(f.id, `o${k}`, 100, 200, { gruppoQuota: 'g' }), copia(f.id, `c${k}`, 'g')]);
    }
    expect(await taglio(a.id)).toBe('2× 1000×2000');
    expect(await taglio(b.id)).toBe('2× 1000×2000');
  });

  it('eliminando la foto della misura originale, le copie sulle altre foto la tengono', async () => {
    const a = await progetto('A');
    const f1 = await R.aggiungiFoto(a.id, foto());
    const f2 = await R.aggiungiFoto(a.id, foto());
    await R.salvaAnnotazioniFoto(f1.id, [vetro(f1.id, 'orig', 100, 200, { gruppoQuota: 'orig', abbPerimetro: 2, materialeId: 'm' })]);
    await R.salvaAnnotazioniFoto(f2.id, [copia(f2.id, 'c1', 'orig'), copia(f2.id, 'c2', 'orig')]);
    expect(await taglio(a.id)).toBe('3× 1040×2040');
    await R.eliminaFoto(f1.id);
    expect(await taglio(a.id)).toBe('2× 1040×2040');
    const nuova = (await db.annotazioni.get('c1')) as QuotaPoligono;
    expect(nuova.soloEtichetta).toBeUndefined();
    expect(nuova.materialeId).toBe('m');
    // sta dov'era la copia, non dov'era l'originale
    expect(nuova.punti[0]).toEqual({ x: 650, y: 600 });
  });

  it('spostando la foto della misura originale: due restano di qua, una va di là', async () => {
    const a = await progetto('A');
    const b = await progetto('B');
    const f1 = await R.aggiungiFoto(a.id, foto());
    const f2 = await R.aggiungiFoto(a.id, foto());
    await R.salvaAnnotazioniFoto(f1.id, [vetro(f1.id, 'orig', 100, 200, { gruppoQuota: 'orig' })]);
    await R.salvaAnnotazioniFoto(f2.id, [copia(f2.id, 'c1', 'orig'), copia(f2.id, 'c2', 'orig')]);
    await R.spostaFotoInProgetto(f1.id, b.id);
    expect(await taglio(a.id)).toBe('2× 1000×2000');
    expect(await taglio(b.id)).toBe('1× 1000×2000');
  });

  it('spostando la foto delle COPIE: anche di là hanno la misura', async () => {
    const a = await progetto('A');
    const b = await progetto('B');
    const f1 = await R.aggiungiFoto(a.id, foto());
    const f2 = await R.aggiungiFoto(a.id, foto());
    await R.salvaAnnotazioniFoto(f1.id, [vetro(f1.id, 'orig', 100, 200, { gruppoQuota: 'orig' })]);
    await R.salvaAnnotazioniFoto(f2.id, [copia(f2.id, 'c1', 'orig'), copia(f2.id, 'c2', 'orig')]);
    await R.spostaFotoInProgetto(f2.id, b.id);
    expect(await taglio(a.id)).toBe('1× 1000×2000');
    expect(await taglio(b.id)).toBe('2× 1000×2000');
  });

  it('la sezione «piano tipo» duplicata due volte: correggere un piano non cambia l’altro', async () => {
    const a = await progetto('Modello');
    const b = await progetto('Albergo');
    const s = await R.creaSezione(a.id, 'Piano tipo', 'PT');
    const f = await R.aggiungiFoto(a.id, foto({ sezioneId: s.id }));
    await R.salvaAnnotazioniFoto(f.id, [vetro(f.id, 'orig', 100, 200, { gruppoQuota: 'orig' }), copia(f.id, 'c1', 'orig')]);
    for (const [i, nome] of ['Piano 1', 'Piano 2'].entries()) {
      await R.duplicaSezioneInProgetto(a.id, s.id, b.id);
      const sez = (await db.progetti.get(b.id))!.sezioni![i];
      await R.aggiornaSezione(b.id, sez.id, { nome, etichetta: `P${i + 1}` });
    }
    const p2 = (await db.progetti.get(b.id))!.sezioni![1].id;
    const f2 = (await db.foto.where('progettoId').equals(b.id).toArray()).find((x) => x.sezioneId === p2)!;
    const o = (await db.annotazioni.where('fotoId').equals(f2.id).toArray()).find((x) => !(x as QuotaPoligono).soloEtichetta)!;
    await db.annotazioni.put(vetro(f2.id, o.id, 130, 210, { gruppoQuota: o.gruppoQuota }));
    expect(await taglio(b.id)).toBe('2× 1000×2000 | 2× 1300×2100');
  });

  it('se resta solo una copia speculare, la misura passa ribaltata', async () => {
    const a = await progetto('A');
    const f1 = await R.aggiungiFoto(a.id, foto());
    const f2 = await R.aggiungiFoto(a.id, foto());
    // falda: base 100, alta 200 a sinistra e 100 a destra
    await R.salvaAnnotazioniFoto(f1.id, [
      vetro(f1.id, 'orig', 100, 200, {
        gruppoQuota: 'orig',
        punti: [{ x: 0, y: 0 }, { x: 100, y: 100 }, { x: 100, y: 200 }, { x: 0, y: 200 }],
        segmenti: [{ da: 3, a: 2, valore: 100 }, { da: 0, a: 3, valore: 200 }, { da: 1, a: 2, valore: 100 }]
      })
    ]);
    await R.salvaAnnotazioniFoto(f2.id, [copia(f2.id, 'c1', 'orig', { speculare: true })]);
    const sagome = async () => (await pezziDaProgetto(a.id)).map((p) => [p.sagoma?.forma, p.sagoma?.d1, p.sagoma?.d2, p.sagoma?.d3]);
    const [, ribaltata] = await sagome();
    await R.eliminaFoto(f1.id);
    expect(await sagome()).toEqual([ribaltata]);
  });
});

describe('le porte e i materiali seguono la foto', () => {
  const materiali = (prefisso: string, nomi: string[]): PresetProgetto => ({
    materiali: nomi.map((nome) => ({
      id: `${prefisso}-${nome}`, nome,
      preset: { supporto: { modo: 'bobina', lastra: { larghezza: 1, altezza: 1 }, bobina: { larghezza: 1220, metri: 50 }, venatura: 'nessuna', lama: 0, margine: 0 } }
    }))
  });
  const porta = (progettoId: string, x: object = {}) =>
    R.salvaPorta({ progettoId, descrizione: 'luce 800', config: { luce: 800 }, righe: [], ...x });

  it('la porta va con la sua foto, col foglio del rilievo', async () => {
    const a = await progetto('Hotel');
    const b = await progetto('Dependance');
    const f = await R.aggiungiFoto(a.id, foto());
    const p = await porta(a.id, { fotoRilievoId: f.id });
    const foglio = await R.salvaCollagePorta(p, { ...foto(), collagePorta: { portaId: p.id, aree: [] } });
    await R.salvaAnnotazioniFoto(f.id, [etichetta(f.id, 'e', p.id)]);
    const esito = await R.spostaFotoInProgetto(f.id, b.id);
    expect(esito.porte).toBe(1);
    expect((await R.portePerProgetto(a.id)).length).toBe(0);
    expect((await R.portePerProgetto(b.id)).map((x) => [x.id, x.nome, x.fotoRilievoId])).toEqual([[p.id, 'Porta A', f.id]]);
    expect((await db.foto.get(foglio!.id))!.progettoId).toBe(b.id);
    expect(await R.contaPorte(b.id)).toEqual(new Map([[p.id, 1]]));
  });

  it('se di qua resta un’altra etichetta, di là nasce una copia con la sua lettera', async () => {
    const a = await progetto('Hotel');
    const b = await progetto('Dependance');
    await porta(b.id); // di là c'è già una Porta A
    const f1 = await R.aggiungiFoto(a.id, foto());
    const f2 = await R.aggiungiFoto(a.id, foto());
    const p = await porta(a.id);
    await R.salvaAnnotazioniFoto(f1.id, [etichetta(f1.id, 'e1', p.id)]);
    await R.salvaAnnotazioniFoto(f2.id, [etichetta(f2.id, 'e2', p.id)]);
    await R.spostaFotoInProgetto(f2.id, b.id);
    expect((await R.portePerProgetto(a.id)).map((x) => x.id)).toEqual([p.id]);
    const diLa = await R.portePerProgetto(b.id);
    expect(diLa.map((x) => x.nome)).toEqual(['Porta A', 'Porta B']);
    const e2 = (await db.annotazioni.get('e2')) as Etichetta;
    expect([e2.portaId, e2.lettera]).toEqual([diLa[1].id, 'Porta B']);
  });

  it('duplicando una sezione la porta si copia: correggerla di là non cambia quella di qua', async () => {
    const a = await progetto('Hotel');
    const b = await progetto('Dependance');
    const f = await R.aggiungiFoto(a.id, foto());
    const p = await porta(a.id, { fotoRilievoId: f.id });
    await R.salvaAnnotazioniFoto(f.id, [etichetta(f.id, 'e', p.id)]);
    await R.duplicaSezioneInProgetto(a.id, null, b.id);
    const [nuova] = await R.portePerProgetto(b.id);
    expect(nuova.id).not.toBe(p.id);
    expect(await R.contaPorte(b.id)).toEqual(new Map([[nuova.id, 1]]));
    await R.salvaPorta({ id: nuova.id, progettoId: b.id, descrizione: 'luce 1000', config: {}, righe: [] });
    expect((await R.leggiPorta(p.id))!.descrizione).toBe('luce 800');
  });

  it('un’etichetta che punta alla porta di un altro progetto non la riscrive più', async () => {
    const a = await progetto('Hotel');
    const b = await progetto('Dependance');
    const p = await porta(a.id);
    const f = await R.aggiungiFoto(b.id, foto());
    await R.salvaAnnotazioniFoto(f.id, [etichetta(f.id, 'e', p.id)]); // com'era dopo uno spostamento
    const salvata = await R.salvaPorta({ id: p.id, progettoId: b.id, descrizione: 'luce 1000', config: {}, righe: [] });
    expect(salvata.id).not.toBe(p.id);
    expect((await R.leggiPorta(p.id))!.descrizione).toBe('luce 800');
    expect(((await db.annotazioni.get('e')) as Etichetta).portaId).toBe(salvata.id);
  });

  it('il materiale si ritrova per nome nel progetto di arrivo, sulla sua bobina', async () => {
    const a = await progetto('A', { preset: materiali('a', ['Solare', 'Acidato', 'Murales']) });
    const b = await progetto('B', { preset: materiali('b', ['acidato', 'Solare']) });
    const f = await R.aggiungiFoto(a.id, foto());
    await R.salvaAnnotazioniFoto(f.id, [vetro(f.id, 'q', 100, 200, { materialeId: 'a-Acidato' }), vetro(f.id, 'r', 50, 60, { materialeId: 'a-Murales' })]);
    const esito = await R.spostaFotoInProgetto(f.id, b.id);
    expect(esito.materialiMancanti).toEqual(['Murales']);
    const essenze = essenzeDaPezzi(await pezziDaProgetto(b.id), (await db.progetti.get(b.id))!.preset);
    expect(essenze.map((m) => [m.nome, m.modo, m.pezzi.length])).toEqual([['acidato', 'bobina', 1], ['Senza materiale', 'lastre', 1]]);
    // riportandola indietro ritrova anche quello che di là mancava
    await R.spostaFotoInProgetto(f.id, a.id);
    expect((await annotazioniDi(a.id)).map((x) => x.materialeId).sort()).toEqual(['a-Acidato', 'a-Murales']);
  });
});

describe('eliminare una cartella', () => {
  it('piani di taglio e disegni salgono nella cartella madre, le porte se ne vanno coi progetti', async () => {
    const madre = await R.creaCartella('Madre', null);
    const c = await R.creaCartella('C', madre.id);
    const p = await progetto('P', {}, c.id);
    await R.salvaPorta({ progettoId: p.id, descrizione: '', config: {}, righe: [] });
    await R.salvaNesting('n1', 'Sciolto', {}, { cartellaId: c.id, progettoId: null });
    await R.salvaNesting('n2', 'Del progetto', {}, await R.dentroProgetto(p.id));
    await R.salvaDisegno('d1', 'Disegno', '<svg/>', { cartellaId: c.id, progettoId: null });
    expect(await R.contenutoCartella(c.id)).toEqual({ progetti: 1, foto: 0, allegati: 3 });
    await R.eliminaCartella(c.id);
    expect((await db.nesting.toArray()).map((x) => [x.cartellaId, x.progettoId ?? null])).toEqual([[madre.id, null], [madre.id, null]]);
    expect((await db.disegni.toArray()).map((x) => x.cartellaId)).toEqual([madre.id]);
    expect(await db.porte.count()).toBe(0);
  });
});
