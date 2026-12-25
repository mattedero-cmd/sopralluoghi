import type { Table } from 'dexie';
import { db } from './db';
import { eliminati } from './eliminati';
import type { FotoLeggera } from './fotoLeggere';
import { compilate, dataImpostazioni, stesseImpostazioni, unisciImpostazioni } from './impostazioni';
import { alberatura } from '../utils/cartelle';
import { blobOrigine } from '../utils/image';
import { apriZip, ScrittoreZip, type LettoreZip } from '../utils/zip';
import type {
  Annotazione,
  Cartella,
  Cliente,
  DisegnoSvg,
  Porta,
  ConfigCloud,
  Foto,
  Impostazioni,
  LavoroNesting,
  Preventivo,
  Progetto
} from './types';

const VERSIONE_BACKUP = 5;

type MetaFoto = FotoLeggera;

/**
 * UN'ANNOTAZIONE COME VIAGGIA IN UN JSON.
 *
 * La foto scattata dentro un «Dettaglio» è fatta di byte (ArrayBuffer), e un
 * ArrayBuffer in un JSON diventa `{}`: il backup e la sincronizzazione la
 * perdevano, e rileggendosela la cancellavano anche dal telefono che l'aveva
 * scattata. I byte viaggiano a parte, come le foto; qui resta il nome del file.
 */
export type AnnotazioneEsportata = Annotazione & { dettaglioFile?: string };

/** un'impronta dei byte: due foto diverse dello stesso dettaglio hanno due nomi */
function impronta(dati: ArrayBuffer): string {
  let h = 0x811c9dc5;
  for (const b of new Uint8Array(dati)) h = Math.imul(h ^ b, 0x01000193);
  return `${dati.byteLength.toString(36)}-${(h >>> 0).toString(36)}`;
}

/** separa le foto dei dettagli dalle annotazioni che le portano */
export function staccaDettagli(ann: Annotazione[]): {
  annotazioni: AnnotazioneEsportata[];
  dettagli: Map<string, ArrayBuffer>;
} {
  const dettagli = new Map<string, ArrayBuffer>();
  const annotazioni = ann.map((a): AnnotazioneEsportata => {
    if (a.tipo !== 'callout' || a.fotoDettaglio === undefined) return a;
    const { fotoDettaglio, ...resto } = a;
    // già rovinata da una sincronizzazione di prima: non c'è più niente da salvare
    if (!(fotoDettaglio instanceof ArrayBuffer) || fotoDettaglio.byteLength === 0) return resto;
    const nome = `${a.id}-${impronta(fotoDettaglio)}.jpg`;
    dettagli.set(nome, fotoDettaglio);
    return { ...resto, dettaglioFile: nome };
  });
  return { annotazioni, dettagli };
}

/**
 * Rimette al loro posto le foto dei dettagli. Se il file non si trova si tiene
 * quella che c'è già qui (`locale`): mai un riquadro vuoto al posto di una foto.
 */
export async function riattaccaDettagli(
  ann: AnnotazioneEsportata[],
  leggi: (nome: string) => Promise<ArrayBuffer | null>,
  locale: (id: string) => Promise<Annotazione | undefined>
): Promise<Annotazione[]> {
  const esito: Annotazione[] = [];
  for (const a of ann) {
    const { dettaglioFile, ...pulita } = a;
    if (pulita.tipo !== 'callout') {
      esito.push(pulita as Annotazione);
      continue;
    }
    // un indice o un backup di prima porta `{}`: quello non è una foto
    const { fotoDettaglio: _vuota, ...resto } = pulita;
    const vecchioFormato = pulita.fotoDettaglio !== undefined;
    let dati: ArrayBuffer | null = dettaglioFile ? await leggi(dettaglioFile) : null;
    if (!dati && (dettaglioFile || vecchioFormato)) {
      const qui = await locale(a.id);
      const sua = qui?.tipo === 'callout' ? qui.fotoDettaglio : undefined;
      dati = sua instanceof ArrayBuffer ? sua : null;
    }
    esito.push(dati ? { ...resto, fotoDettaglio: dati } : resto);
  }
  return esito;
}

/** i metadati di tutte le foto, una per volta: i pixel di un archivio intero in memoria non ci stanno */
export async function metadatiFoto(): Promise<MetaFoto[]> {
  const esito: MetaFoto[] = [];
  await db.foto.each(({ origine: _o, miniatura: _m, ...resto }) => {
    esito.push(resto);
  });
  return esito;
}

/**
 * Callback di avanzamento: messaggio per l'utente e, quando è nota, la
 * frazione completata (0..1) della fase in corso, per la barra di progresso.
 */
export type Avanzamento = (messaggio: string, frazione?: number) => void;

interface ManifestBackup {
  app: 'sopralluoghi';
  versione: number;
  esportatoIl: number;
  cartelle: Cartella[];
  progetti: Progetto[];
  /** metadati foto senza i dati binari (salvati come file nello zip) */
  foto: MetaFoto[];
  annotazioni: AnnotazioneEsportata[];
  impostazioni: Impostazioni | null;
  /** dalla versione 2 */
  clienti?: Cliente[];
  preventivi?: Preventivo[];
  /** dalla versione 3 */
  nesting?: LavoroNesting[];
  /** dalla versione 4: i disegni SVG in archivio */
  disegni?: DisegnoSvg[];
  /** dalla versione 5: le porte del rilievo porta */
  porte?: Porta[];
}

/**
 * Backup locale su file: rete di sicurezza indipendente da qualsiasi
 * servizio cloud. Contiene TUTTO: struttura, metadati e foto originali.
 *
 * Le foto passano una alla volta (vedi `utils/zip`): tutte insieme in memoria
 * non ci stanno, e il backup non riusciva proprio a chi aveva più da perdere.
 */
export async function esportaBackup(avanzamento?: Avanzamento): Promise<Blob> {
  avanzamento?.('Lettura archivio…');
  const [cartelle, progetti, idFoto, annotazioni, impostazioni, clienti, preventivi, nesting, disegni, porte] =
    await Promise.all([
      db.cartelle.toArray(),
      db.progetti.toArray(),
      db.foto.toCollection().primaryKeys(),
      db.annotazioni.toArray(),
      db.impostazioni.get('app'),
      db.clienti.toArray(),
      db.preventivi.toArray(),
      db.nesting.toArray(),
      db.disegni.toArray(),
      db.porte.toArray()
    ]);

  // le foto dei dettagli sono byte: nello zip stanno come file, non nel JSON
  const staccate = staccaDettagli(annotazioni);
  const zip = new ScrittoreZip();
  const foto: MetaFoto[] = [];
  for (let i = 0; i < idFoto.length; i++) {
    avanzamento?.('Copia delle foto…', i / idFoto.length);
    const f = await db.foto.get(idFoto[i]);
    if (!f) continue; // eliminata in questo momento
    const { origine, miniatura, ...resto } = f;
    foto.push(resto);
    await zip.aggiungi(`foto/${f.id}.jpg`, origine ?? blobOrigine(f));
    await zip.aggiungi(`miniature/${f.id}.jpg`, miniatura);
  }
  avanzamento?.('Chiusura del pacchetto…', 1);
  const manifest: ManifestBackup = {
    app: 'sopralluoghi',
    versione: VERSIONE_BACKUP,
    esportatoIl: Date.now(),
    cartelle,
    progetti,
    foto,
    annotazioni: staccate.annotazioni,
    impostazioni: impostazioni ?? null,
    clienti,
    // il PDF del piano di taglio è un Blob: dentro un JSON diventerebbe un
    // oggetto vuoto. Non si esporta — si rifà da solo dal documento alla
    // prima apertura, che è anche l'unico modo di averlo aggiornato.
    preventivi,
    nesting: nesting.map(({ pdf: _pdf, pdfIl: _pdfIl, ...resto }) => resto),
    // il testo di un SVG è già JSON-compatibile: viaggia intero
    disegni,
    porte
  };

  for (const [nome, dati] of staccate.dettagli) await zip.aggiungi(`dettagli/${nome}`, dati);
  await zip.aggiungi('backup.json', JSON.stringify(manifest));
  return zip.chiudi();
}

export interface EsitoRipristino {
  cartelle: number;
  progetti: number;
  foto: number;
  annotazioni: number;
}

/**
 * Ripristino da file di backup. Unisce per id: rieseguirlo non crea duplicati.
 *
 * Le foto entrano una alla volta, e per ultima, tutta insieme, la struttura
 * che le tiene. Se qualcosa va storto a metà — quasi sempre lo spazio — le foto
 * appena arrivate si tolgono: nell'archivio non resta un ripristino a pezzi.
 */
export async function importaBackup(
  file: Blob,
  avanzamento?: Avanzamento,
  opzioni?: { preservaSessioneCloud?: boolean }
): Promise<EsitoRipristino> {
  avanzamento?.('Lettura file…');
  let zip: LettoreZip;
  try {
    zip = await apriZip(file);
  } catch {
    throw new Error('File non valido: non è un backup di Sopralluoghi.');
  }
  if (!zip.ha('backup.json')) throw new Error('Backup incompleto: manca backup.json.');

  let manifest: ManifestBackup;
  try {
    manifest = JSON.parse((await zip.testo('backup.json'))!);
  } catch {
    throw new Error('Backup danneggiato: manifest illeggibile.');
  }
  if (manifest.app !== 'sopralluoghi') {
    throw new Error('Il file non è un backup di questa applicazione.');
  }
  if (manifest.versione > VERSIONE_BACKUP) {
    throw new Error(
      'Backup creato con una versione più recente dell’app: aggiorna l’app e riprova.'
    );
  }

  // un pacchetto incompleto non si comincia nemmeno
  for (const { id } of manifest.foto) {
    if (!zip.ha(`foto/${id}.jpg`)) throw new Error(`Backup incompleto: manca l'immagine della foto ${id}.`);
  }

  // Durante la sincronizzazione automatica la sessione cloud locale (token,
  // userId, impostazioni di sync) NON deve essere sovrascritta dal backup di
  // un altro dispositivo: la preserviamo e la reinnestiamo nelle impostazioni.
  // Vale anche per il ripristino da file: il permesso di accesso cambia a ogni
  // sincronizzazione, e quello di un backup di ieri non è più buono — dopo il
  // ripristino il cloud rispondeva «accesso scaduto». Quello del backup serve
  // solo a chi qui non ne ha nessuno (telefono nuovo).
  const cloudLocale: ConfigCloud | null = (await db.impostazioni.get('app'))?.cloud ?? null;
  const annotazioni = await riattaccaDettagli(
    manifest.annotazioni,
    (nome) => zip.leggi(`dettagli/${nome}`),
    (id) => db.annotazioni.get(id)
  );

  const cEranoGia = new Set(await db.foto.toCollection().primaryKeys());
  const totale = manifest.foto.length;
  try {
    for (let i = 0; i < totale; i++) {
      avanzamento?.('Ripristino delle foto…', i / totale);
      const meta = manifest.foto[i];
      const origine = (await zip.leggi(`foto/${meta.id}.jpg`))!;
      await db.foto.put({
        ...meta,
        origine,
        origineTipo: meta.origineTipo || 'image/jpeg',
        miniatura: (await zip.leggi(`miniature/${meta.id}.jpg`)) ?? origine.slice(0),
        miniaturaTipo: meta.miniaturaTipo || 'image/jpeg'
      });
    }
    avanzamento?.('Scrittura nel database…', 1);
    await scriviStruttura(manifest, annotazioni, (loro) =>
      opzioni?.preservaSessioneCloud ? cloudLocale : (cloudLocale ?? loro)
    );
  } catch (e) {
    await db.foto.bulkDelete(manifest.foto.map((f) => f.id).filter((id) => !cEranoGia.has(id)));
    if (`${e}`.includes('Quota')) {
      throw new Error('Spazio esaurito: su questo telefono il backup non ci sta. Libera spazio e riprova.');
    }
    throw e;
  }

  return {
    cartelle: manifest.cartelle.length,
    progetti: manifest.progetti.length,
    foto: totale,
    annotazioni: annotazioni.length
  };
}

/** tutto quello che non è una foto, in una transazione sola */
async function scriviStruttura(
  manifest: ManifestBackup,
  annotazioni: Annotazione[],
  sessione: (delBackup: Impostazioni['cloud']) => Impostazioni['cloud']
): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.cartelle,
      db.progetti,
      db.annotazioni,
      db.impostazioni,
      db.clienti,
      db.preventivi,
      db.nesting,
      db.disegni,
      db.porte
    ],
    async () => {
      await db.cartelle.bulkPut(manifest.cartelle);
      await db.progetti.bulkPut(manifest.progetti);
      await db.annotazioni.bulkPut(annotazioni);
      if (manifest.impostazioni) {
        // un backup fatto senza averle mai compilate non svuota quelle di qui
        const qui = await db.impostazioni.get('app');
        const imp = qui && !compilate(manifest.impostazioni) ? qui : manifest.impostazioni;
        await db.impostazioni.put({ ...imp, cloud: sessione(manifest.impostazioni.cloud) });
      }
      // presenti dalla versione 2 del backup
      if (manifest.clienti) await db.clienti.bulkPut(manifest.clienti);
      if (manifest.preventivi) await db.preventivi.bulkPut(manifest.preventivi);
      // presenti dalla versione 3 del backup
      if (manifest.nesting) await db.nesting.bulkPut(manifest.nesting);
      // presenti dalla versione 4 del backup
      if (manifest.disegni) await db.disegni.bulkPut(manifest.disegni);
      // presenti dalla versione 5 del backup
      if (manifest.porte) await db.porte.bulkPut(manifest.porte);
    }
  );
}

// ---------------------------------------------------------------------------
// Indice per la sincronizzazione incrementale (metadati senza i binari).
// I binari delle foto viaggiano come oggetti singoli sul cloud, caricati una
// volta sola; l'indice tiene insieme struttura, quote, clienti e preventivi.
// ---------------------------------------------------------------------------

export interface IndiceArchivio {
  app: 'sopralluoghi';
  versione: number;
  aggiornatoIl: number;
  cartelle: Cartella[];
  progetti: Progetto[];
  /** metadati foto senza i dati binari (origine/miniatura sono oggetti separati) */
  foto: MetaFoto[];
  annotazioni: AnnotazioneEsportata[];
  clienti: Cliente[];
  preventivi: Preventivo[];
  /** dalla versione 3 */
  nesting?: LavoroNesting[];
  /** dalla versione 4 */
  disegni?: DisegnoSvg[];
  /** dalla versione 5 */
  porte?: Porta[];
  impostazioni: Impostazioni | null;
}

/** Costruisce l'indice dell'archivio locale (metadati, niente binari) da pubblicare sul cloud. */
export async function costruisciIndice(): Promise<IndiceArchivio> {
  const [cartelle, progetti, foto, annotazioni, impostazioni, clienti, preventivi, nesting, disegni, porte] =
    await Promise.all([
      db.cartelle.toArray(),
      db.progetti.toArray(),
      metadatiFoto(),
      db.annotazioni.toArray(),
      db.impostazioni.get('app'),
      db.clienti.toArray(),
      db.preventivi.toArray(),
      db.nesting.toArray(),
      db.disegni.toArray(),
      db.porte.toArray()
    ]);
  return {
    app: 'sopralluoghi',
    versione: VERSIONE_BACKUP,
    aggiornatoIl: Date.now(),
    cartelle,
    progetti,
    foto,
    annotazioni: staccaDettagli(annotazioni).annotazioni,
    clienti,
    preventivi,
    // come nel backup: il Blob del PDF non viaggia, si rigenera
    nesting: nesting.map(({ pdf: _pdf, pdfIl: _pdfIl, ...resto }) => resto),
    disegni,
    porte,
    // mai pubblicare la sessione cloud (token) nell'indice condiviso
    impostazioni: impostazioni ? { ...impostazioni, cloud: null } : null
  };
}

/**
 * I RECORD DEL CLOUD DA SCRIVERE QUI: quelli che mancano, e quelli più recenti.
 *
 * Prima si scriveva sopra tutto senza guardare le date. L'indice sul cloud è
 * quello della sincronizzazione PRECEDENTE: ogni correzione fatta dopo —
 * misure, nomi, porte, piani di taglio — tornava com'era, e subito dopo
 * veniva ricaricata sul cloud la versione vecchia. Adesso vince la più
 * recente; a parità resta quella di qui. Una cosa eliminata su questo
 * dispositivo non torna, a meno che altrove non l'abbiano toccata dopo.
 */
async function daScrivere<T extends { id: string }>(
  tabella: Table<T, string>,
  remoti: T[] | undefined,
  data: (r: T) => number | undefined,
  buttati: Map<string, number>
): Promise<T[]> {
  if (!remoti?.length) return [];
  const locali = await tabella.bulkGet(remoti.map((r) => r.id));
  return remoti.filter((r, i) => {
    const qui = locali[i];
    if (!qui) return (buttati.get(r.id) ?? -1) < (data(r) ?? 0);
    return (data(r) ?? 0) > (data(qui) ?? 0);
  });
}

/**
 * Due cartelle spostate una dentro l'altra, ognuna su un dispositivo: unite,
 * girano in tondo e dalla radice non ci si arriva più. Una torna fuori.
 */
async function apriAnelli(): Promise<void> {
  const cartelle = await db.cartelle.toArray();
  const { casa, madre } = alberatura(cartelle);
  for (const c of cartelle) {
    if (casa(c.parentId) !== madre(c.id)) {
      await db.cartelle.update(c.id, { parentId: madre(c.id), modificataIl: Date.now() });
    }
  }
}

/** quando sono cambiate le annotazioni di una foto (nelle foto di prima: la foto) */
export const dataAnnotazioni = (f: Pick<Foto, 'annotateIl' | 'modificataIl'>): number =>
  f.annotateIl ?? f.modificataIl;

/**
 * Unisce i metadati dell'indice remoto nell'archivio locale (per id, senza
 * cancellare), preservando la sessione cloud locale. Foto e annotazioni le
 * unisce il chiamante, foto per foto (vedi sincronizzazione).
 */
export async function applicaMetadati(indice: IndiceArchivio): Promise<void> {
  const buttati = eliminati();
  // Una foto o una porta lavorata altrove dopo che qui si è eliminato il suo
  // sopralluogo torna; e il sopralluogo torna con lei. Senza, restava in
  // archivio attaccata a un progetto che non c'è: nessuna schermata la mostrava.
  const abitati = new Set<string>();
  for (const f of indice.foto) if ((buttati.get(f.id) ?? -1) < f.modificataIl) abitati.add(f.progettoId);
  for (const p of indice.porte ?? []) if ((buttati.get(p.id) ?? -1) < p.modificatoIl) abitati.add(p.progettoId);
  const buttatiProgetti = new Map([...buttati].filter(([id]) => !abitati.has(id)));
  await db.transaction(
    'rw',
    [
      db.cartelle,
      db.progetti,
      db.impostazioni,
      db.clienti,
      db.preventivi,
      db.nesting,
      db.disegni,
      db.porte
    ],
    async () => {
      const impLocale = await db.impostazioni.get('app');
      const modificato = (r: { modificatoIl: number }) => r.modificatoIl;
      await db.cartelle.bulkPut(await daScrivere(db.cartelle, indice.cartelle, (c) => c.modificataIl, buttati));
      await apriAnelli();
      await db.progetti.bulkPut(await daScrivere(db.progetti, indice.progetti, modificato, buttatiProgetti));
      await db.clienti.bulkPut(await daScrivere(db.clienti, indice.clienti, modificato, buttati));
      await db.preventivi.bulkPut(await daScrivere(db.preventivi, indice.preventivi, modificato, buttati));
      await db.nesting.bulkPut(await daScrivere(db.nesting, indice.nesting, modificato, buttati));
      await db.disegni.bulkPut(await daScrivere(db.disegni, indice.disegni, modificato, buttati));
      await db.porte.bulkPut(await daScrivere(db.porte, indice.porte, modificato, buttati));
      // Le impostazioni remote si applicano solo se più recenti di quelle
      // locali. La sessione cloud resta sempre quella locale.
      const remote = indice.impostazioni;
      const cloud = impLocale?.cloud ?? null;
      if (!cloud?.ultimaSync && compilate(remote) && compilate(impLocale)) {
        const unite = unisciImpostazioni(impLocale, remote);
        await db.impostazioni.put({
          ...unite,
          cloud,
          modificatoIl: stesseImpostazioni(unite, remote) ? remote.modificatoIl : Date.now()
        });
      } else if (remote && dataImpostazioni(remote) > dataImpostazioni(impLocale)) {
        await db.impostazioni.put({ ...remote, cloud });
      }
    }
  );
}
