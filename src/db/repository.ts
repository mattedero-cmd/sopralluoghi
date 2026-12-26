import { db } from './db';
import {
  type Annotazione,
  type Cartella,
  type Cliente,
  type DisegnoSvg,
  type Esposizione,
  type Etichetta,
  type Foto,
  type ID,
  type Impostazioni,
  type LavoroNesting,
  type PianoProspettiva,
  type Porta,
  type PostoMateriale,
  type Preventivo,
  type PresetProgetto,
  type Progetto,
  type QuotaPoligono,
  type Sezione
} from './types';
import { nuovoId } from '../utils/id';
import {
  conAbbondanzaDelPreset,
  materialiDelPreset,
  presetDelMateriale,
  stessiTeli,
  teliDelPreset
} from '../utils/preset';
import { alberatura } from '../utils/cartelle';
import { dividiFamiglie, famiglieCopiate } from '../utils/famiglie';
import { eCopiaEtichetta, famigliaDi } from '../geometry/nomenclatura';
import { segnaEliminati } from './eliminati';
import { completaImpostazioni, stesseImpostazioni } from './impostazioni';
import { fotoLeggere, type FotoLeggera } from './fotoLeggere';
import { blobMiniatura, blobOrigine } from '../utils/image';
import { inizioSalvataggio, fineSalvataggio } from '../state/saveStatus';
import { mostraToast } from '../state/toast';
import { segnaModifica } from '../cloud/promemoria';

/**
 * Tutte le scritture dell'applicazione passano da `scrivi()`:
 * - eseguite in transazione (atomiche: o tutto o niente);
 * - lo stato di salvataggio è sempre visibile nella UI;
 * - nessun fallimento silenzioso: ogni errore produce un messaggio chiaro.
 */
async function scrivi<T>(descrizione: string, op: () => Promise<T>): Promise<T> {
  inizioSalvataggio();
  try {
    const esito = await op();
    fineSalvataggio(true);
    segnaModifica(); // c'è lavoro nuovo da sincronizzare sul cloud
    return esito;
  } catch (err) {
    fineSalvataggio(false);
    mostraToast('errore', messaggioErroreScrittura(descrizione, err));
    throw err;
  }
}

function messaggioErroreScrittura(descrizione: string, err: unknown): string {
  const nome = err instanceof Error ? err.name : '';
  if (nome === 'QuotaExceededError' || `${err}`.includes('QuotaExceeded')) {
    return `Spazio di archiviazione esaurito: impossibile ${descrizione}. Libera spazio (elimina progetti vecchi dopo un backup) e riprova.`;
  }
  return `Errore durante: ${descrizione}. La modifica NON è stata salvata. Riprova; se l'errore persiste esegui un backup.`;
}

const ora = () => Date.now();

/** le annotazioni di queste foto sono cambiate: lo si segna, per la sincronizzazione */
async function toccaAnnotazioni(fotoIds: Iterable<ID>): Promise<void> {
  const adesso = ora();
  for (const id of new Set(fotoIds)) await db.foto.update(id, { annotateIl: adesso, modificataIl: adesso });
}

/**
 * Cambia i METADATI di una foto, senza far sembrare cambiate le annotazioni.
 *
 * Una foto di prima non ha la data delle annotazioni, e per la
 * sincronizzazione vale allora quella della foto: spostarla di sezione su un
 * telefono avrebbe fatto passare per «più recenti» le sue misure vecchie.
 * Prima di toccare la data della foto si fissa quella delle annotazioni.
 */
async function aggiornaMetaFoto(id: ID, modifiche: Partial<Foto>): Promise<void> {
  const f = await db.foto.get(id);
  if (!f) return;
  await db.foto.update(id, {
    ...(f.annotateIl === undefined ? { annotateIl: f.modificataIl } : {}),
    modificataIl: ora(),
    ...modifiche
  });
}

/** riscrive delle annotazioni e segna le loro foto come cambiate (dentro una transazione) */
async function riscriviAnnotazioni(ann: Annotazione[]): Promise<void> {
  if (ann.length === 0) return;
  await db.annotazioni.bulkPut(ann);
  await toccaAnnotazioni(ann.map((a) => a.fotoId));
}

// ---------------------------------------------------------------------------
// Cartelle
// ---------------------------------------------------------------------------

export async function creaCartella(nome: string, parentId: ID | null): Promise<Cartella> {
  const c: Cartella = { id: nuovoId(), nome: nome.trim(), parentId, creataIl: ora(), modificataIl: ora() };
  await scrivi('creare la cartella', () => db.cartelle.add(c));
  return c;
}

export async function rinominaCartella(id: ID, nome: string): Promise<void> {
  await scrivi('rinominare la cartella', () =>
    db.cartelle.update(id, { nome: nome.trim(), modificataIl: ora() })
  );
}

/** Aggiorna nome, etichetta e note della cartella in un colpo solo */
export async function aggiornaCartella(
  id: ID,
  dati: { nome?: string; etichetta?: string; note?: string }
): Promise<void> {
  const patch: Partial<Cartella> = { modificataIl: ora() };
  if (dati.nome !== undefined) patch.nome = dati.nome.trim();
  if (dati.etichetta !== undefined) patch.etichetta = dati.etichetta.trim() || undefined;
  if (dati.note !== undefined) patch.note = dati.note;
  await scrivi('aggiornare la cartella', () => db.cartelle.update(id, patch));
}

export async function spostaCartella(id: ID, nuovoParentId: ID | null): Promise<void> {
  // Impedisce cicli: una cartella non può finire dentro sé stessa o un suo discendente
  if (nuovoParentId && (await idCartelleDiscendenti(id)).includes(nuovoParentId)) {
    throw new Error('Spostamento non valido: ciclo di cartelle');
  }
  await scrivi('spostare la cartella', () =>
    db.cartelle.update(id, { parentId: nuovoParentId, modificataIl: ora() })
  );
}

/** Gli id di una cartella e di tutte quelle che ha dentro */
async function idCartelleDiscendenti(id: ID): Promise<ID[]> {
  return alberatura(await db.cartelle.toArray()).conDiscendenti(id);
}

/**
 * Eliminazione in cascata (cartelle annidate, progetti, foto, annotazioni)
 * in un'unica transazione. La conferma esplicita spetta alla UI.
 */
export async function eliminaCartella(id: ID): Promise<void> {
  const via: ID[] = [];
  await scrivi('eliminare la cartella', () =>
    db.transaction(
      'rw',
      [db.cartelle, db.progetti, db.foto, db.annotazioni, db.preventivi, db.nesting, db.disegni, db.porte],
      async () => {
        const madre = alberatura(await db.cartelle.toArray()).madre(id);
        const cartelle = await idCartelleDiscendenti(id);
        const progetti = await db.progetti.where('cartellaId').anyOf(cartelle).primaryKeys();
        const foto = await db.foto.where('progettoId').anyOf(progetti).primaryKeys();
        const porte = await db.porte.where('progettoId').anyOf(progetti).primaryKeys();
        await db.annotazioni.where('fotoId').anyOf(foto).delete();
        await db.foto.bulkDelete(foto);
        await db.porte.bulkDelete(porte);
        await db.preventivi.where('progettoId').anyOf(progetti).modify({ progettoId: null });
        // piani di taglio e disegni non si buttano via con la cartella (è la
        // regola di `eliminaProgetto`): salgono in quella che la conteneva.
        // Restavano attaccati a una cartella che non c'era più, e nessuna
        // schermata li mostrava
        await db.nesting.where('progettoId').anyOf(progetti).modify({ progettoId: null, cartellaId: madre });
        await db.nesting.where('cartellaId').anyOf(cartelle).modify({ cartellaId: madre });
        await db.disegni.where('progettoId').anyOf(progetti).modify({ progettoId: null, cartellaId: madre });
        await db.disegni.where('cartellaId').anyOf(cartelle).modify({ cartellaId: madre });
        await db.progetti.bulkDelete(progetti);
        await db.cartelle.bulkDelete(cartelle);
        via.push(...cartelle, ...progetti, ...foto, ...porte);
      }
    )
  );
  segnaEliminati(via);
}

/** Conteggio del contenuto, per messaggi di conferma espliciti */
export async function contenutoCartella(
  id: ID
): Promise<{ progetti: number; foto: number; allegati: number }> {
  const cartelle = await idCartelleDiscendenti(id);
  const progetti = await db.progetti.where('cartellaId').anyOf(cartelle).primaryKeys();
  const foto = await db.foto.where('progettoId').anyOf(progetti).count();
  // piani di taglio e disegni: restano, nella cartella che contiene questa
  const allegati = new Set<ID>();
  for (const tabella of [db.nesting, db.disegni]) {
    for (const k of await tabella.where('cartellaId').anyOf(cartelle).primaryKeys()) allegati.add(k);
    for (const k of await tabella.where('progettoId').anyOf(progetti).primaryKeys()) allegati.add(k);
  }
  return { progetti: progetti.length, foto, allegati: allegati.size };
}

// ---------------------------------------------------------------------------
// Progetti
// ---------------------------------------------------------------------------

export async function creaProgetto(
  dati: Pick<Progetto, 'nome' | 'cliente' | 'luogo'> &
    Partial<Pick<Progetto, 'note' | 'stato' | 'clienteId' | 'tipo' | 'preset'>>,
  cartellaId: ID | null
): Promise<Progetto> {
  const p: Progetto = {
    id: nuovoId(),
    cartellaId,
    nome: dati.nome.trim(),
    cliente: dati.cliente.trim(),
    clienteId: dati.clienteId ?? null,
    luogo: dati.luogo.trim(),
    stato: dati.stato ?? 'bozza',
    note: dati.note ?? '',
    ...(dati.tipo ? { tipo: dati.tipo } : {}),
    ...(dati.preset ? { preset: dati.preset } : {}),
    creatoIl: ora(),
    modificatoIl: ora()
  };
  await scrivi('creare il progetto', () => db.progetti.add(p));
  return p;
}

export async function aggiornaProgetto(
  id: ID,
  modifiche: Partial<Omit<Progetto, 'id' | 'creatoIl'>>
): Promise<void> {
  await scrivi('salvare il progetto', () =>
    db.progetti.update(id, { ...modifiche, modificatoIl: ora() })
  );
}

export async function spostaProgetto(id: ID, cartellaId: ID | null): Promise<void> {
  await aggiornaProgetto(id, { cartellaId });
  // quello che sta dentro il progetto viaggia con lui: la cartella segnata
  // serve a ritrovarlo se un giorno il progetto non c'è più
  await scrivi('spostare il contenuto del progetto', async () => {
    await db.nesting.where('progettoId').equals(id).modify({ cartellaId });
    await db.disegni.where('progettoId').equals(id).modify({ cartellaId });
  });
}

// --- Sezioni interne del progetto (piani/aree) -----------------------------

/** Crea una nuova sezione (es. "Piano 1") in coda a quelle del progetto */
export async function creaSezione(progettoId: ID, nome: string, etichetta?: string): Promise<Sezione> {
  const p = await db.progetti.get(progettoId);
  if (!p) throw new Error('Progetto non trovato.');
  const sezioni = p.sezioni ?? [];
  const sez: Sezione = {
    id: nuovoId(),
    nome: nome.trim() || 'Sezione',
    etichetta: etichetta?.trim() || undefined,
    ordine: sezioni.length
  };
  await aggiornaProgetto(progettoId, { sezioni: [...sezioni, sez] });
  return sez;
}

/** Aggiorna nome/etichetta di una sezione */
export async function aggiornaSezione(
  progettoId: ID,
  sezioneId: ID,
  dati: { nome?: string; etichetta?: string; esposizione?: Esposizione | null }
): Promise<void> {
  const p = await db.progetti.get(progettoId);
  if (!p) return;
  const sezioni = (p.sezioni ?? []).map((s) =>
    s.id === sezioneId
      ? {
          ...s,
          nome: dati.nome !== undefined ? dati.nome.trim() || s.nome : s.nome,
          etichetta: dati.etichetta !== undefined ? dati.etichetta.trim() || undefined : s.etichetta,
          esposizione:
            dati.esposizione !== undefined ? dati.esposizione ?? undefined : s.esposizione
        }
      : s
  );
  await aggiornaProgetto(progettoId, { sezioni });
}

/** Elimina una sezione; le sue foto tornano "senza sezione" (non vengono perse) */
export async function eliminaSezione(progettoId: ID, sezioneId: ID): Promise<void> {
  await scrivi('eliminare la sezione', () =>
    db.transaction('rw', [db.progetti, db.foto], async () => {
      const p = await db.progetti.get(progettoId);
      if (!p) return;
      const sezioni = (p.sezioni ?? []).filter((s) => s.id !== sezioneId);
      await db.progetti.update(progettoId, { sezioni, modificatoIl: ora() });
      for (const f of await fotoLeggere(progettoId)) {
        if (f.sezioneId === sezioneId) {
          await db.foto.update(f.id, { sezioneId: undefined, modificataIl: ora() });
        }
      }
    })
  );
}

/** Assegna una foto a una sezione (o la toglie, con null) */
export async function assegnaFotoSezione(fotoId: ID, sezioneId: ID | null): Promise<void> {
  await scrivi('spostare la foto', () =>
    aggiornaMetaFoto(fotoId, { sezioneId: sezioneId ?? undefined })
  );
}

export async function eliminaProgetto(id: ID): Promise<void> {
  const via: ID[] = [id];
  await scrivi('eliminare il progetto', () =>
    db.transaction(
      'rw',
      [db.progetti, db.foto, db.annotazioni, db.preventivi, db.nesting, db.disegni, db.porte],
      async () => {
        const foto = await db.foto.where('progettoId').equals(id).primaryKeys();
        via.push(...foto, ...(await db.porte.where('progettoId').equals(id).primaryKeys()));
        await db.porte.where('progettoId').equals(id).delete();
        await db.annotazioni.where('fotoId').anyOf(foto).delete();
        await db.foto.bulkDelete(foto);
        // i preventivi sono documenti commerciali: si scollegano, non si eliminano
        await db.preventivi.where('progettoId').equals(id).modify({ progettoId: null });
        // piani di taglio e disegni che stavano dentro: tornano sciolti nella
        // cartella, non si buttano via col progetto
        await db.nesting.where('progettoId').equals(id).modify({ progettoId: null });
        await db.disegni.where('progettoId').equals(id).modify({ progettoId: null });
        await db.progetti.delete(id);
      }
    )
  );
  segnaEliminati(via);
}

/**
 * COPIA UN GRUPPO DI FOTO, LEGAMI COMPRESI.
 *
 * Una foto non è sola: può essere il DETTAGLIO di un'altra (e allora punta
 * alla sua etichetta), può essere la PIANTA ricalcata su un'altra, e il suo
 * piano prospettico può seguire le forme da cui è nato. Copiare le foto
 * lasciando gli id vecchi fa puntare le copie agli originali — la pianta
 * copiata resterebbe attaccata alla foto di prima, in un altro progetto — e
 * nessuno se ne accorge finché non si guarda il report.
 *
 * Qui gli id si rifanno tutti e i riferimenti si riscrivono: quelli interni
 * al gruppo seguono le copie, quelli che escono dal gruppo si sciolgono.
 *
 * Le immagini si leggono UNA ALLA VOLTA, mentre si copiano: con un progetto da
 * duecento foto, tenerle tutte insieme faceva chiudere l'app a metà copia.
 */
async function copiaFoto(
  originali: FotoLeggera[],
  aProgettoId: ID,
  sezioneDi: (f: FotoLeggera) => ID | undefined,
  daOrdine: number,
  /** dove è finita una porta copiata insieme alle foto (assente: stessa porta) */
  portaDi?: (vecchio: ID) => ID | undefined,
  /** come si chiama di là il materiale di una forma (assente: i materiali sono gli stessi) */
  materialeDi: (vecchio: ID) => ID = (m) => m
): Promise<{ foto: number; legamiSciolti: number; nuoveFoto: Map<ID, ID>; nuoveAnnotazioni: Annotazione[] }> {
  const nuoveFoto = new Map<ID, ID>(originali.map((f) => [f.id, nuovoId()]));
  const nuoveAnn = new Map<ID, ID>();
  const annPerFoto = new Map<ID, Annotazione[]>();
  for (const f of originali) {
    const ann = await db.annotazioni.where('fotoId').equals(f.id).toArray();
    annPerFoto.set(f.id, ann);
    for (const a of ann) nuoveAnn.set(a.id, nuovoId());
  }

  const copiate: Annotazione[] = [];
  let ordine = daOrdine;
  let legamiSciolti = 0;
  for (const f of originali) {
    const id = nuoveFoto.get(f.id) as ID;
    const intera = await db.foto.get(f.id);
    if (!intera) continue;
    const copia: Foto = {
      ...intera,
      id,
      progettoId: aProgettoId,
      sezioneId: sezioneDi(f),
      ordine: ordine++,
      creataIl: ora(),
      modificataIl: ora()
    };
    // il collage del rilievo porta segue la porta copiata
    if (copia.collagePorta && portaDi?.(copia.collagePorta.portaId)) {
      copia.collagePorta = { ...copia.collagePorta, portaId: portaDi(copia.collagePorta.portaId) as ID };
    }
    legamiSciolti += riscriviLegami(
      copia,
      (vecchio) => nuoveFoto.get(vecchio),
      (vecchio) => nuoveAnn.get(vecchio)
    );
    await db.foto.add(copia);
    for (const a of annPerFoto.get(f.id) ?? []) {
      copiate.push({
        ...a,
        id: nuoveAnn.get(a.id) as ID,
        fotoId: id,
        ...(a.materialeId ? { materialeId: materialeDi(a.materialeId) } : {}),
        ...(a.tipo === 'etichetta' && a.portaId && portaDi?.(a.portaId)
          ? { portaId: portaDi(a.portaId) }
          : {})
      });
    }
  }
  // le misure ripetute fanno famiglia per conto loro: con lo stesso gruppo di
  // quelle di partenza l'app le contava tutte insieme, in uno solo dei due
  // sopralluoghi. Una copia il cui originale non è fra queste foto lo riceve
  const daProgetto = originali[0]?.progettoId;
  const casa =
    daProgetto && copiate.some(eCopiaEtichetta)
      ? await db.annotazioni.where('fotoId').anyOf(await db.foto.where('progettoId').equals(daProgetto).primaryKeys()).toArray()
      : [];
  const misure = new Map<ID, { forma: QuotaPoligono; foto: Foto | null }>();
  for (const a of casa) {
    if (a.tipo !== 'quotaPoligono' || eCopiaEtichetta(a) || misure.has(famigliaDi(a))) continue;
    if (copiate.some((c) => eCopiaEtichetta(c) && famigliaDi(c) === famigliaDi(a))) {
      misure.set(famigliaDi(a), {
        forma: { ...a, ...(a.materialeId ? { materialeId: materialeDi(a.materialeId) } : {}) },
        foto: (await db.foto.get(a.fotoId)) ?? null
      });
    }
  }
  const nuoveAnnotazioni = famiglieCopiate(copiate, { nuovoGruppo: nuovoId, originaleDi: (k) => misure.get(k) });
  await db.annotazioni.bulkAdd(nuoveAnnotazioni);
  return { foto: originali.length, legamiSciolti, nuoveFoto, nuoveAnnotazioni };
}

/**
 * Riscrive i riferimenti di una foto, in loco.
 *
 * `foto(id)` e `ann(id)` dicono dove è finito un vecchio id: `undefined`
 * significa «fuori dal gruppo», e allora il legame si scioglie invece di
 * restare appeso a un id che in questo progetto non esiste.
 */
function riscriviLegami(
  f: Foto,
  foto: (id: ID) => ID | undefined,
  ann: (id: ID) => ID | undefined
): number {
  let sciolti = 0;
  if (f.dettaglioDi) {
    const principale = foto(f.dettaglioDi.fotoId);
    if (principale === undefined) {
      delete f.dettaglioDi;
      sciolti++;
    } else {
      f.dettaglioDi = {
        ...f.dettaglioDi,
        fotoId: principale,
        etichettaId: ann(f.dettaglioDi.etichettaId) ?? f.dettaglioDi.etichettaId
      };
    }
  }
  if (f.piantaDi !== undefined) {
    const sorgente = foto(f.piantaDi);
    if (sorgente === undefined) {
      delete f.piantaDi;
      sciolti++;
    } else {
      f.piantaDi = sorgente;
    }
  }
  // il piano prospettico segue le forme da cui è nato: anche quelle hanno
  // cambiato id
  const rifai = (p: PianoProspettiva): PianoProspettiva =>
    p.origini ? { ...p, origini: p.origini.map((o) => ann(o) ?? o) } : p;
  if (f.piano) f.piano = rifai(f.piano);
  if (f.piani) f.piani = f.piani.map(rifai);
  return sciolti;
}

/**
 * Duplica un progetto come modello: copia dati, foto e annotazioni
 * con nuovi id, mantenendo tutte le relazioni.
 */
export async function duplicaProgetto(id: ID, nuovoNome?: string): Promise<Progetto> {
  return scrivi('duplicare il progetto', () =>
    db.transaction('rw', [db.progetti, db.foto, db.annotazioni, db.porte], async () => {
      const orig = await db.progetti.get(id);
      if (!orig) throw new Error('Progetto non trovato');
      const copia: Progetto = {
        ...orig,
        id: nuovoId(),
        nome: nuovoNome ?? `${orig.nome} (copia)`,
        creatoIl: ora(),
        modificatoIl: ora()
      };
      await db.progetti.add(copia);
      // in fila com'erano: l'archivio le rende in ordine sparso, e la copia
      // nasceva con le foto mescolate e i codici (A1, B1…) scambiati
      const fotoOrig = (await fotoLeggere(id)).sort((a, b) => a.ordine - b.ordine);
      // le porte rilevate si copiano anche loro: modificare una porta della
      // copia non deve cambiare quella del progetto di partenza
      const porte = await db.porte.where('progettoId').equals(id).toArray();
      const nuovePorte = new Map<ID, ID>(porte.map((p) => [p.id, nuovoId()]));
      // le sezioni del progetto copiato sono le stesse: le foto le ritrovano
      const { nuoveFoto } = await copiaFoto(fotoOrig, copia.id, (f) => f.sezioneId, 0, (v) =>
        nuovePorte.get(v)
      );
      await db.porte.bulkAdd(
        porte.map((p) => ({
          ...p,
          id: nuovePorte.get(p.id) as ID,
          // la famiglia si ritrova fra le porte copiate
          famiglia: nuovePorte.get(p.famiglia ?? p.id) ?? (nuovePorte.get(p.id) as ID),
          progettoId: copia.id,
          fotoRilievoId: p.fotoRilievoId ? nuoveFoto.get(p.fotoRilievoId) ?? null : null,
          creatoIl: ora(),
          modificatoIl: ora()
        }))
      );
      return copia;
    })
  );
}

// ---------------------------------------------------------------------------
// Traslochi: foto e sezioni che cambiano progetto
// ---------------------------------------------------------------------------

/** cos'è successo in un trasloco, per dirlo a chi l'ha chiesto */
export interface EsitoTrasloco {
  /** quante foto sono state spostate o copiate */
  foto: number;
  /** quanti legami fra foto si sono dovuti sciogliere */
  legamiSciolti: number;
  /** quante porte rilevate sono andate con le foto (spostate, o copiate) */
  porte: number;
  /** i materiali che nel progetto di arrivo non ci sono: quelle forme restano senza */
  materialiMancanti: string[];
}

/** l'ordine da dare alla prossima foto di un progetto: in fondo alla fila */
async function ordineInCoda(progettoId: ID): Promise<number> {
  return (await fotoLeggere(progettoId)).reduce((max, f) => Math.max(max, f.ordine + 1), 0);
}

/**
 * La sezione del progetto di arrivo che corrisponde a quella di partenza.
 *
 * Se ce n'è già una con lo stesso nome le foto vanno lì — spostare «Piano 1»
 * in un progetto che ha già il suo «Piano 1» non deve lasciare due sezioni
 * identiche — altrimenti la sezione si crea.
 */
async function sezioneGemella(aProgettoId: ID, modello: Sezione | null): Promise<ID | undefined> {
  if (!modello) return undefined;
  const dest = await db.progetti.get(aProgettoId);
  if (!dest) return undefined;
  const sezioni = dest.sezioni ?? [];
  const uguale = (a: string, b: string) =>
    a.trim().toLocaleLowerCase('it') === b.trim().toLocaleLowerCase('it');
  const gia = sezioni.find((s) => uguale(s.nome, modello.nome));
  if (gia) return gia.id;
  const nuova: Sezione = {
    id: nuovoId(),
    nome: modello.nome,
    etichetta: modello.etichetta,
    ordine: sezioni.length
  };
  await db.progetti.update(aProgettoId, {
    sezioni: [...sezioni, nuova],
    modificatoIl: ora()
  });
  return nuova.id;
}

/**
 * SCIOGLIE I LEGAMI CHE IL TRASLOCO LASCEREBBE NEL VUOTO.
 *
 * Una foto di dettaglio punta a un'altra foto dello STESSO progetto, e una
 * pianta ricalcata alla foto da cui è nata. Portandone via una sola, il
 * legame punterebbe fuori: qui le due foto tornano autonome, di qua e di là.
 * È la stessa regola di `eliminaFoto` — mai un riferimento a vuoto — e vale
 * nei due sensi: chi parte lascia il legame verso chi resta, chi resta lo
 * lascia verso chi parte.
 */
async function sciogliLegamiTrasloco(mosse: FotoLeggera[], daProgettoId: ID): Promise<number> {
  const parte = new Set(mosse.map((f) => f.id));
  let sciolti = 0;
  const scollega = async (f: FotoLeggera, verso: (id: ID) => boolean) => {
    const via: Partial<Foto> = {};
    if (f.dettaglioDi && verso(f.dettaglioDi.fotoId)) via.dettaglioDi = undefined;
    if (f.piantaDi !== undefined && verso(f.piantaDi)) via.piantaDi = undefined;
    if (!Object.keys(via).length) return;
    // con `undefined` l'update toglie proprio il campo, senza rileggere i pixel
    await db.foto.update(f.id, { ...via, modificataIl: ora() });
    sciolti++;
  };
  for (const f of mosse) await scollega(f, (id) => !parte.has(id));
  const rimaste = await fotoLeggere(daProgettoId);
  for (const r of rimaste) {
    if (parte.has(r.id)) continue;
    await scollega(r, (id) => parte.has(id));
  }
  return sciolti;
}

/**
 * I MATERIALI DI UN SOPRALLUOGO DETTI NELL'ALTRO, per nome.
 *
 * Ogni progetto ha i suoi, con id suoi: il «Solare» di qui e quello di là sono
 * la stessa pellicola ma due id diversi. Una foto che trasloca con l'id
 * vecchio finiva «Senza materiale» nel piano di taglio, sulla bobina
 * sbagliata. Se di là il materiale non c'è l'id resta quello: riportando la
 * foto indietro lo ritrova, e intanto si dice quale manca.
 */
function traduttoreMateriali(
  da: PresetProgetto | undefined,
  a: PresetProgetto | undefined
): { di: (id: ID) => ID; mancanti: Set<string> } {
  const uguale = (x: string, y: string) =>
    x.trim().toLocaleLowerCase('it') === y.trim().toLocaleLowerCase('it');
  const arrivo = materialiDelPreset(a);
  const mancanti = new Set<string>();
  return {
    mancanti,
    di: (id) => {
      if (arrivo.some((m) => m.id === id)) return id;
      const nome = materialiDelPreset(da).find((m) => m.id === id)?.nome;
      if (!nome) return id;
      const gemello = arrivo.find((m) => uguale(m.nome, nome));
      if (!gemello) mancanti.add(nome);
      return gemello?.id ?? id;
    }
  };
}

/** una porta coi materiali detti nel progetto di arrivo */
function portaTradotta(p: Porta, di: (id: ID) => ID): Porta {
  const materiali = p.materiali
    ? (Object.fromEntries(Object.entries(p.materiali).map(([posto, m]) => [posto, m ? di(m) : m])) as Porta['materiali'])
    : undefined;
  return {
    ...p,
    ...(p.materialeId ? { materialeId: di(p.materialeId) } : {}),
    ...(materiali ? { materiali } : {})
  };
}

/** la porta con una lettera libera di là: la sua, se non è già presa */
async function conLetteraLibera(p: Porta, aProgettoId: ID): Promise<Porta> {
  const usate = (await db.porte.where('progettoId').equals(aProgettoId).toArray())
    .filter((x) => x.id !== p.id)
    .map((x) => x.lettera);
  if (!usate.includes(p.lettera)) return p;
  const lettera = prossimaLetteraPorta(usate);
  return { ...p, lettera, nome: p.nome === `Porta ${p.lettera}` ? `Porta ${lettera}` : p.nome };
}

/** il foglio delle foto del rilievo di una porta, fra le foto di un progetto */
async function foglioDellaPorta(portaId: ID, progettoId: ID): Promise<Foto | undefined> {
  return db.foto
    .where('progettoId')
    .equals(progettoId)
    .filter((f) => f.collagePorta?.portaId === portaId)
    .first();
}

/**
 * QUELLO CHE LE FOTO SI PORTANO DIETRO cambiando sopralluogo.
 *
 * Una foto non è solo i suoi pixel: ci sono sopra misure ripetute altrove,
 * etichette di porte rilevate, materiali del preset. Spostando la sola foto,
 * di qua le copie restavano senza misura, di là l'etichetta puntava a una
 * porta di un altro progetto (e salvandola si riscriveva quella), e il
 * materiale diventava «nessuno». Qui, nella stessa transazione:
 * - le famiglie di copie a cavallo si dividono, ognuna col suo originale;
 * - una porta va con la foto se di qua non resta nessuna sua etichetta;
 *   altrimenti di là ne nasce una copia;
 * - i materiali si ritrovano per nome.
 */
async function traslocaContenuto(
  mosse: FotoLeggera[],
  da: Progetto,
  a: Progetto
): Promise<Pick<EsitoTrasloco, 'porte' | 'materialiMancanti'>> {
  const parte = new Set(mosse.map((f) => f.id));
  const calibrazioni = new Map<ID, Pick<Foto, 'scala' | 'piano' | 'piani'>>();
  await db.foto.where('progettoId').equals(da.id).each((f) => {
    calibrazioni.set(f.id, { scala: f.scala, piano: f.piano, piani: f.piani });
  });
  const tutte = await db.annotazioni.where('fotoId').anyOf([...calibrazioni.keys()]).toArray();
  const via = new Map(tutte.filter((x) => parte.has(x.fotoId)).map((x) => [x.id, x]));
  const qui = tutte.filter((x) => !parte.has(x.fotoId));

  // 1. le misure ripetute
  const divise = dividiFamiglie([...via.values()], qui, {
    nuovoGruppo: nuovoId,
    fotoDi: (id) => calibrazioni.get(id) ?? null
  });
  await riscriviAnnotazioni(divise.restano);
  const cambiate = new Map<ID, Annotazione>(divise.partono.map((x) => [x.id, x]));
  const adesso = (id: ID) => cambiate.get(id) ?? via.get(id)!;

  // 2. i materiali
  const materiali = traduttoreMateriali(da.preset, a.preset);
  for (const id of via.keys()) {
    const x = adesso(id);
    if (!x.materialeId) continue;
    const m = materiali.di(x.materialeId);
    if (m !== x.materialeId) cambiate.set(id, { ...x, materialeId: m });
  }

  // 3. le porte rilevate, dalle loro etichette
  const eEtichettaDi = (x: Annotazione, portaId: ID): x is Etichetta => x.tipo === 'etichetta' && x.portaId === portaId;
  const citate = new Set<ID>();
  for (const x of via.values()) if (x.tipo === 'etichetta' && x.portaId) citate.add(x.portaId);
  const famiglie = new Map<ID, ID>();
  let porte = 0;
  for (const portaId of citate) {
    const porta = await db.porte.get(portaId);
    if (!porta || porta.progettoId === a.id) continue;
    const resta = porta.progettoId !== da.id || qui.some((x) => eEtichettaDi(x, portaId));
    const foglio = await foglioDellaPorta(portaId, da.id);
    const rilievo = porta.fotoRilievoId && parte.has(porta.fotoRilievoId) ? porta.fotoRilievoId : null;
    const id = resta ? nuovoId() : porta.id;
    if (resta && !famiglie.has(porta.famiglia ?? porta.id)) famiglie.set(porta.famiglia ?? porta.id, id);
    const nuova = await conLetteraLibera(
      {
        ...portaTradotta(porta, materiali.di),
        id,
        progettoId: a.id,
        fotoRilievoId: rilievo,
        ...(resta ? { famiglia: famiglie.get(porta.famiglia ?? porta.id), creatoIl: ora() } : {}),
        modificatoIl: ora()
      },
      a.id
    );
    await db.porte.put(nuova);
    porte++;
    for (const x of via.values()) {
      const e = adesso(x.id);
      if (!eEtichettaDi(e, portaId)) continue;
      cambiate.set(x.id, { ...e, portaId: id, lettera: e.lettera === porta.nome ? nuova.nome : e.lettera });
    }
    // il foglio con le foto del rilievo va con la sua porta
    if (foglio && !(resta && !parte.has(foglio.id))) {
      const mossa = mosse.find((f) => f.id === foglio.id);
      const collagePorta = { ...foglio.collagePorta!, portaId: id };
      if (mossa) await db.foto.update(foglio.id, { collagePorta });
      else {
        await aggiornaMetaFoto(foglio.id, {
          collagePorta,
          progettoId: a.id,
          sezioneId: undefined,
          ordine: await ordineInCoda(a.id)
        });
      }
    } else if (foglio) {
      await db.foto.add({
        ...foglio,
        id: nuovoId(),
        progettoId: a.id,
        sezioneId: undefined,
        ordine: await ordineInCoda(a.id),
        collagePorta: { ...foglio.collagePorta!, portaId: id },
        creataIl: ora(),
        modificataIl: ora()
      });
    }
  }
  await riscriviAnnotazioni([...cambiate.values()]);
  return { porte, materialiMancanti: [...materiali.mancanti] };
}

/** le foto di una sezione; con `null` quelle che stanno fuori da ogni sezione */
async function fotoDellaSezione(progettoId: ID, sezioneId: ID | null): Promise<FotoLeggera[]> {
  const p = await db.progetti.get(progettoId);
  const valide = new Set((p?.sezioni ?? []).map((s) => s.id));
  const tutte = await fotoLeggere(progettoId);
  const ordinate = tutte.sort((a, b) => a.ordine - b.ordine);
  if (sezioneId !== null) return ordinate.filter((f) => f.sezioneId === sezioneId);
  // «senza sezione» è il gruppo che si vede in pagina: le piante stanno in un
  // gruppo loro e non si portano via insieme alle foto
  return ordinate.filter((f) => !f.ePianta && (!f.sezioneId || !valide.has(f.sezioneId)));
}

/**
 * Sposta UNA foto in un altro progetto (e, volendo, in una sua sezione).
 *
 * Succede: si scattano venti foto nel progetto sbagliato e ci si accorge
 * dopo. La foto si porta dietro tutto — annotazioni, misure, piani — e in
 * arrivo si mette in fondo alla fila.
 */
export async function spostaFotoInProgetto(
  fotoId: ID,
  aProgettoId: ID,
  aSezioneId: ID | null = null
): Promise<EsitoTrasloco> {
  return scrivi('spostare la foto in un altro progetto', () =>
    db.transaction('rw', [db.progetti, db.foto, db.annotazioni, db.porte], async () => {
      const f = await db.foto.get(fotoId);
      if (!f) throw new Error('Foto non trovata.');
      const dest = await db.progetti.get(aProgettoId);
      if (!dest) throw new Error('Progetto di destinazione non trovato.');
      const sezione = (dest.sezioni ?? []).some((s) => s.id === aSezioneId)
        ? (aSezioneId as ID)
        : undefined;
      if (f.progettoId === aProgettoId) {
        // stesso progetto: è solo un cambio di sezione
        await aggiornaMetaFoto(fotoId, { sezioneId: sezione });
        return { foto: 1, legamiSciolti: 0, porte: 0, materialiMancanti: [] };
      }
      const da = await db.progetti.get(f.progettoId);
      const legamiSciolti = await sciogliLegamiTrasloco([f], f.progettoId);
      const contenuto = da ? await traslocaContenuto([f], da, dest) : { porte: 0, materialiMancanti: [] };
      await aggiornaMetaFoto(fotoId, {
        progettoId: aProgettoId,
        sezioneId: sezione,
        ordine: await ordineInCoda(aProgettoId)
      });
      await db.progetti.update(f.progettoId, { modificatoIl: ora() });
      await db.progetti.update(aProgettoId, { modificatoIl: ora() });
      return { foto: 1, legamiSciolti, ...contenuto };
    })
  );
}

/**
 * Sposta un'intera sezione in un altro progetto, con tutte le sue foto.
 *
 * Nel progetto di arrivo la sezione si ricrea com'era (o si riusa quella con
 * lo stesso nome, se c'è già) e in partenza sparisce. Con `sezioneId` a null
 * si spostano le foto che non stanno in nessuna sezione.
 */
export async function spostaSezioneInProgetto(
  daProgettoId: ID,
  sezioneId: ID | null,
  aProgettoId: ID
): Promise<EsitoTrasloco> {
  return scrivi('spostare la sezione in un altro progetto', () =>
    db.transaction('rw', [db.progetti, db.foto, db.annotazioni, db.porte], async () => {
      if (daProgettoId === aProgettoId) throw new Error('La sezione è già in questo progetto.');
      const da = await db.progetti.get(daProgettoId);
      const a = await db.progetti.get(aProgettoId);
      if (!da || !a) throw new Error('Progetto non trovato.');
      const modello = (da.sezioni ?? []).find((s) => s.id === sezioneId) ?? null;
      if (sezioneId !== null && !modello) throw new Error('Sezione non trovata.');

      const mosse = await fotoDellaSezione(daProgettoId, sezioneId);
      const legamiSciolti = await sciogliLegamiTrasloco(mosse, daProgettoId);
      const contenuto = await traslocaContenuto(mosse, da, a);
      const sezione = await sezioneGemella(aProgettoId, modello);
      let ordine = await ordineInCoda(aProgettoId);
      for (const f of mosse) {
        await aggiornaMetaFoto(f.id, { progettoId: aProgettoId, sezioneId: sezione, ordine: ordine++ });
      }
      // la sezione svuotata non resta in giro: le sue foto sono tutte partite
      if (modello) {
        await db.progetti.update(daProgettoId, {
          sezioni: (da.sezioni ?? []).filter((s) => s.id !== modello.id)
        });
      }
      await db.progetti.update(daProgettoId, { modificatoIl: ora() });
      await db.progetti.update(aProgettoId, { modificatoIl: ora() });
      return { foto: mosse.length, legamiSciolti, ...contenuto };
    })
  );
}

/**
 * Duplica un'intera sezione in un altro progetto: le foto restano anche qui.
 *
 * Serve per i lavori che si somigliano — lo stesso stabile, due committenti —
 * dove il rilievo di partenza è lo stesso e da lì in poi le strade si
 * dividono.
 */
export async function duplicaSezioneInProgetto(
  daProgettoId: ID,
  sezioneId: ID | null,
  aProgettoId: ID
): Promise<EsitoTrasloco> {
  return scrivi('duplicare la sezione in un altro progetto', () =>
    db.transaction('rw', [db.progetti, db.foto, db.annotazioni, db.porte], async () => {
      const da = await db.progetti.get(daProgettoId);
      const a = await db.progetti.get(aProgettoId);
      if (!da || !a) throw new Error('Progetto non trovato.');
      const modello = (da.sezioni ?? []).find((s) => s.id === sezioneId) ?? null;
      if (sezioneId !== null && !modello) throw new Error('Sezione non trovata.');

      const originali = await fotoDellaSezione(daProgettoId, sezioneId);
      const sezione = await sezioneGemella(aProgettoId, modello);
      // i legami interni alla sezione seguono le copie; quelli che uscivano
      // dalla sezione si sciolgono, e `copiaFoto` li conta
      const materiali = traduttoreMateriali(da.preset, a.preset);
      // le porte rilevate si copiano con le loro etichette: puntare a quelle
      // di partenza vorrebbe dire che, correggendone una di là, cambia anche qui
      const citate = new Set<ID>();
      for (const x of await db.annotazioni.where('fotoId').anyOf(originali.map((f) => f.id)).toArray()) {
        if (x.tipo === 'etichetta' && x.portaId) citate.add(x.portaId);
      }
      for (const f of originali) if (f.collagePorta) citate.add(f.collagePorta.portaId);
      const porte = (await db.porte.bulkGet([...citate])).filter((p): p is Porta => !!p);
      const nuovePorte = new Map<ID, ID>(porte.map((p) => [p.id, nuovoId()]));
      const fogli = new Map<ID, Foto>();
      for (const p of porte) {
        const foglio = await foglioDellaPorta(p.id, daProgettoId);
        if (foglio && !originali.some((f) => f.id === foglio.id)) fogli.set(foglio.id, foglio);
      }
      const esito = await copiaFoto(
        [...originali, ...fogli.values()],
        aProgettoId,
        (f) => (fogli.has(f.id) ? undefined : sezione),
        await ordineInCoda(aProgettoId),
        (v) => nuovePorte.get(v),
        materiali.di
      );
      const nomi = new Map<ID, { prima: string; dopo: string }>();
      for (const p of porte) {
        const nuova = await conLetteraLibera(
          {
            ...portaTradotta(p, materiali.di),
            id: nuovePorte.get(p.id) as ID,
            famiglia: nuovePorte.get(p.famiglia ?? p.id) ?? (nuovePorte.get(p.id) as ID),
            progettoId: aProgettoId,
            fotoRilievoId: p.fotoRilievoId ? (esito.nuoveFoto.get(p.fotoRilievoId) ?? null) : null,
            creatoIl: ora(),
            modificatoIl: ora()
          },
          aProgettoId
        );
        await db.porte.add(nuova);
        nomi.set(nuova.id, { prima: p.nome, dopo: nuova.nome });
      }
      // di là la porta può aver preso un'altra lettera: l'etichetta la segue
      await db.annotazioni.bulkPut(
        esito.nuoveAnnotazioni.flatMap((x) => {
          const n = x.tipo === 'etichetta' && x.portaId ? nomi.get(x.portaId) : undefined;
          return n && x.tipo === 'etichetta' && x.lettera === n.prima && n.prima !== n.dopo
            ? [{ ...x, lettera: n.dopo }]
            : [];
        })
      );
      await db.progetti.update(aProgettoId, { modificatoIl: ora() });
      return {
        foto: originali.length,
        legamiSciolti: esito.legamiSciolti,
        porte: porte.length,
        materialiMancanti: [...materiali.mancanti]
      };
    })
  );
}

// ---------------------------------------------------------------------------
// Foto
// ---------------------------------------------------------------------------

/**
 * La foto viene creata già collegata al progetto, in transazione:
 * non può esistere una foto orfana o sul progetto sbagliato.
 */
export async function aggiungiFoto(
  progettoId: ID,
  dati: Omit<Foto, 'id' | 'progettoId' | 'ordine' | 'creataIl' | 'modificataIl'>
): Promise<Foto> {
  return scrivi('salvare la foto', () =>
    db.transaction('rw', [db.progetti, db.foto], async () => {
      const progetto = await db.progetti.get(progettoId);
      if (!progetto) throw new Error('Progetto non trovato: foto non salvata');
      const ordine = await ordineInCoda(progettoId);
      const f: Foto = {
        ...dati,
        id: nuovoId(),
        progettoId,
        ordine,
        creataIl: ora(),
        modificataIl: ora()
      };
      await db.foto.add(f);
      await db.progetti.update(progettoId, { modificatoIl: ora() });
      return f;
    })
  );
}

/** Tela bianca PNG (per le piante, che non hanno una vera foto). */
async function immagineBianca(w: number, h: number): Promise<ArrayBuffer> {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
  }
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
  return blob ? blob.arrayBuffer() : new ArrayBuffer(0);
}

/**
 * Crea una PIANTA stanza (§12): una "foto" con tela bianca, su cui si
 * disegna lo schizzo della stanza. Riusa interamente l'editor e il PDF.
 */
export async function creaPianta(
  progettoId: ID,
  opzioni?: { larghezza?: number; altezza?: number }
): Promise<Foto> {
  const larghezzaPx = opzioni?.larghezza ?? 2000;
  const altezzaPx = opzioni?.altezza ?? 1500;
  const origine = await immagineBianca(larghezzaPx, altezzaPx);
  const miniatura = await immagineBianca(240, 180);
  return aggiungiFoto(progettoId, {
    origine,
    origineTipo: 'image/png',
    miniatura,
    miniaturaTipo: 'image/png',
    larghezzaPx,
    altezzaPx,
    dataScatto: ora(),
    geotag: null,
    didascalia: 'Pianta stanza',
    noteDato: '',
    scala: null,
    ePianta: true
  });
}

/**
 * Crea una PIANTA tracciata su una FOTO reale: copia l'immagine (e la
 * calibrazione, scala/piano) della foto sorgente in una nuova pianta. Così lo
 * schizzo nasce ben proporzionato e, se la foto è calibrata, i lati si
 * misurano già in reale. Lo sfondo è mostrato e si può nascondere a piacere.
 */
export async function creaPiantaDaFoto(progettoId: ID, sorgente: Foto): Promise<Foto> {
  // accessori robusti ai record legacy (origine ancora come Blob su iOS)
  const blobO = blobOrigine(sorgente);
  const blobM = blobMiniatura(sorgente);
  return aggiungiFoto(progettoId, {
    origine: await blobO.arrayBuffer(),
    origineTipo: blobO.type || sorgente.origineTipo || 'image/jpeg',
    miniatura: await blobM.arrayBuffer(),
    miniaturaTipo: blobM.type || sorgente.miniaturaTipo || 'image/jpeg',
    larghezzaPx: sorgente.larghezzaPx,
    altezzaPx: sorgente.altezzaPx,
    dataScatto: ora(),
    geotag: null,
    didascalia: 'Pianta su foto',
    noteDato: '',
    scala: sorgente.scala ? { ...sorgente.scala } : null,
    piano: sorgente.piano ?? null,
    // la calibrazione si copia INTERA: se la foto aveva due pareti, la pianta
    // ricalcata sopra deve avere le stesse due
    piani: sorgente.piani?.map((p) => ({ ...p })),
    ePianta: true,
    piantaDi: sorgente.id,
    sfondoNascosto: false,
    // PRIVACY: copiando i pixel si copiano anche le regioni oscurate, altrimenti
    // lo sfondo della pianta mostrerebbe i volti scoperti
    censure: sorgente.censure?.map((c) => ({ ...c })),
    voltiCercati: sorgente.voltiCercati
  });
}

/**
 * Imposta (o sostituisce) la FOTO DI RIFERIMENTO di una pianta esistente:
 * copia immagine, miniatura, dimensioni e calibrazione della foto sorgente
 * nella pianta, così lo schizzo si può ricalcare sopra una geometria reale.
 * `aggiornaFoto` non tocca `origine`/`origineTipo`, quindi qui si scrive
 * direttamente la tabella. Le annotazioni esistenti restano invariate.
 */
export async function impostaSfondoPianta(piantaId: ID, sorgente: Foto): Promise<void> {
  const blobO = blobOrigine(sorgente);
  const blobM = blobMiniatura(sorgente);
  const origine = await blobO.arrayBuffer();
  const miniatura = await blobM.arrayBuffer();
  await scrivi('impostare la foto di riferimento', () =>
    db.foto.update(piantaId, {
      origine,
      origineTipo: blobO.type || sorgente.origineTipo || 'image/jpeg',
      miniatura,
      miniaturaTipo: blobM.type || sorgente.miniaturaTipo || 'image/jpeg',
      larghezzaPx: sorgente.larghezzaPx,
      altezzaPx: sorgente.altezzaPx,
      scala: sorgente.scala ? { ...sorgente.scala } : null,
      piano: sorgente.piano ?? null,
      piani: sorgente.piani?.map((p) => ({ ...p })),
      // la pianta adesso è ricalcata su QUESTA foto: la porta «Pianta della
      // stanza» deve partire da qui, non dalla foto di prima
      piantaDi: sorgente.id,
      sfondoNascosto: false,
      // PRIVACY: le regioni oscurate seguono i pixel della foto di riferimento
      censure: sorgente.censure?.map((c) => ({ ...c })),
      voltiCercati: sorgente.voltiCercati,
      pixelIl: ora(),
      modificataIl: ora()
    })
  );
}

/**
 * PRIVACY — rende DEFINITIVO l'oscuramento: riscrive i pixel archiviati con
 * la versione già oscurata e cancella le regioni (non c'è più nulla da
 * applicare, né da togliere). Da qui in poi il volto non esiste più sul
 * dispositivo, quindi non può finire in un backup né in una sincronizzazione.
 *
 * Operazione IRREVERSIBILE: è l'unico punto in cui `origine` viene riscritto
 * dopo l'acquisizione, ed è volutamente separato da `aggiornaFoto` (che i
 * pixel non li tocca per contratto).
 */
export async function incorporaCensureFoto(
  id: ID,
  origine: ArrayBuffer,
  miniatura: ArrayBuffer
): Promise<void> {
  await scrivi('rendere definitivo l’oscuramento dei volti', () =>
    db.foto.update(id, {
      origine,
      origineTipo: 'image/jpeg',
      miniatura,
      miniaturaTipo: 'image/jpeg',
      censure: undefined,
      voltiCercati: true,
      pixelIl: ora(),
      modificataIl: ora()
    })
  );
}

export async function aggiornaFoto(
  id: ID,
  modifiche: Partial<Omit<Foto, 'id' | 'progettoId' | 'origine' | 'origineTipo' | 'creataIl'>>
): Promise<void> {
  await scrivi('salvare le modifiche alla foto', () =>
    db.transaction('rw', db.foto, () => aggiornaMetaFoto(id, modifiche))
  );
}

/**
 * RIORDINA LE FOTO DI UN SOPRALLUOGO, in un colpo solo.
 *
 * L'ordine delle foto non è un vezzo: è quello che decide le LETTERE (A, B,
 * C…) e l'ordine delle pagine nel PDF. Chi misura un albergo entra nelle
 * stanze come può — quella libera prima, quella occupata dopo — e si ritrova
 * la parete A nella stanza 3. Rimetterle in fila dopo vuol dire riscrivere
 * l'ordine di tutte insieme, non una per volta.
 *
 * Si riscrivono solo quelle che cambiano posto: riscrivere una foto vuol dire
 * riscriverne i pixel, e con cento foto ogni freccia della nomenclatura
 * rimetteva in archivio centosessanta mega.
 */
export async function riordinaFoto(inFila: Array<Pick<Foto, 'id' | 'ordine'>>): Promise<void> {
  // i posti restano quelli che ci sono, se sono già tutti diversi
  const posti = inFila.map((f) => f.ordine).sort((a, b) => a - b);
  const distinti = posti.every((p, i) => i === 0 || p > posti[i - 1]);
  const modifiche = inFila
    .map((f, i) => ({ id: f.id, prima: f.ordine, ordine: distinti ? posti[i] : i }))
    .filter((m) => m.ordine !== m.prima);
  if (modifiche.length === 0) return;
  await scrivi('riordinare le foto', async () => {
    const adesso = ora();
    await db.transaction('rw', db.foto, async () => {
      for (const m of modifiche) await aggiornaMetaFoto(m.id, { ordine: m.ordine, modificataIl: adesso });
    });
  });
}

/**
 * Scrive l'etichetta di più foto insieme (vuota = torna la lettera automatica).
 * Serve ai due comandi della nomenclatura: «prendi i nomi» e «rimetti le
 * lettere», che su un albergo toccano trenta foto in una volta.
 */
export async function scriviEtichetteFoto(
  modifiche: Array<{ id: ID; etichetta: string | undefined }>
): Promise<void> {
  if (modifiche.length === 0) return;
  await scrivi('salvare le etichette delle foto', async () => {
    const adesso = ora();
    await db.transaction('rw', db.foto, async () => {
      for (const m of modifiche) {
        await aggiornaMetaFoto(m.id, { etichetta: m.etichetta, modificataIl: adesso });
      }
    });
  });
}

export async function eliminaFoto(id: ID): Promise<void> {
  await scrivi('eliminare la foto', () =>
    db.transaction('rw', [db.foto, db.annotazioni], async () => {
      // una misura presa qui e ripetuta sulle altre foto del sopralluogo non se
      // ne va con questa: passa a una delle sue copie, se no restavano codici
      // senza misura e il piano di taglio le perdeva
      const f0 = await db.foto.get(id);
      if (f0) {
        const via = await db.annotazioni.where('fotoId').equals(id).toArray();
        const altre = (await db.foto.where('progettoId').equals(f0.progettoId).primaryKeys()).filter((x) => x !== id);
        const qui = await db.annotazioni.where('fotoId').anyOf(altre).toArray();
        await riscriviAnnotazioni(dividiFamiglie(via, qui, { nuovoGruppo: nuovoId, fotoDi: () => f0 }).restano);
      }
      await db.annotazioni.where('fotoId').equals(id).delete();
      // le foto di DETTAGLIO collegate a questa foto tornano autonome (non
      // vengono cancellate né lasciate orfane verso un id inesistente)
      const collegate = await db.foto
        .where('progettoId')
        .equals(f0?.progettoId ?? '')
        .filter((f) => f.dettaglioDi?.fotoId === id)
        .toArray();
      for (const f of collegate) {
        const { dettaglioDi: _d, ...resto } = f;
        await db.foto.put({ ...resto, modificataIl: ora() });
      }
      await db.foto.delete(id);
    })
  );
  segnaEliminati([id]);
}

// ---------------------------------------------------------------------------
// Annotazioni
// ---------------------------------------------------------------------------

export async function salvaAnnotazione(a: Annotazione): Promise<void> {
  await scrivi("salvare l'annotazione", () =>
    db.transaction('rw', [db.annotazioni, db.foto], () => riscriviAnnotazioni([a]))
  );
}

/**
 * Sostituisce in transazione l'intero set di annotazioni di una foto.
 * Usata dall'autosave dell'editor: lo stato visibile a schermo e quello
 * su disco coincidono sempre, anche dopo undo/redo.
 */
export async function salvaAnnotazioniFoto(fotoId: ID, annotazioni: Annotazione[]): Promise<void> {
  await scrivi('salvare le annotazioni', () =>
    db.transaction('rw', [db.annotazioni, db.foto], async () => {
      const incoerenti = annotazioni.filter((a) => a.fotoId !== fotoId);
      if (incoerenti.length > 0) throw new Error('Annotazione non collegata alla foto corretta');
      await db.annotazioni.where('fotoId').equals(fotoId).delete();
      await db.annotazioni.bulkAdd(annotazioni);
      await toccaAnnotazioni([fotoId]);
    })
  );
}

/**
 * IL PRESET PORTATO SU TUTTO QUELLO CHE C'È GIÀ.
 *
 * È il comando «applica a tutto»: su un sopralluogo da cinquanta stanze
 * aprire ogni parete, scrivere le stesse abbondanze e rifare la stessa
 * divisione in teli è esattamente il lavoro che il preset doveva togliere.
 *
 * Fa DUE cose su ogni forma del sopralluogo:
 *
 * 1. le ABBONDANZE del preset, riscritte. Quello che una forma aveva addosso
 *    — perimetrale, per lato o sulle misure — va via, e al suo posto va il
 *    preset: lasciare mezze abbondanze vecchie vorrebbe dire che la regola
 *    del «vince il più grande» tiene in piedi un numero che si credeva
 *    sostituito.
 *
 * 2. la DIVISIONE IN TELI, rifatta con la fascia del supporto, il sormonto e
 *    il verso del preset. Le giunzioni spostate a mano si perdono: è il
 *    senso del comando. Una forma che sta in un telo solo resta intera, e
 *    una divisione vecchia le viene tolta.
 *
 * Torna quante forme ha guardato e quante ne ha cambiate, perché chi lo
 * lancia su cinquanta stanze deve poter vedere che è successo qualcosa.
 */
export async function applicaPresetATutto(
  progettoId: ID,
  preset: PresetProgetto
): Promise<{ forme: number; abbondanze: number; teli: number }> {
  return scrivi('applicare il preset al sopralluogo', async () => {
    const foto = await fotoLeggere(progettoId);
    let forme = 0;
    let abbondanze = 0;
    let teli = 0;
    await db.transaction('rw', [db.annotazioni, db.foto], async () => {
      const toccate = new Set<ID>();
      for (const f of foto) {
        const dentro = await db.annotazioni.where('fotoId').equals(f.id).toArray();
        for (const a of dentro) {
          if (a.tipo === 'quotaRaggio') {
            // un oblò non si divide in teli, ma l'abbondanza ce l'ha anche lui
            forme++;
            const tondo = conAbbondanzaDelPreset(a, presetDelMateriale(preset, a.materialeId), true);
            if (tondo) {
              abbondanze++;
              await db.annotazioni.put(tondo);
              toccate.add(a.fotoId);
            }
            continue;
          }
          if (a.tipo !== 'quotaPoligono' && a.tipo !== 'quotaRett') continue;
          // le copie «solo etichetta» non sono forme: sono il codice di una
          // forma che sta altrove, e la misura è di quella
          if (a.tipo === 'quotaPoligono' && a.soloEtichetta) continue;
          forme++;
          // ogni forma col preset del SUO materiale
          const suo = presetDelMateriale(preset, a.materialeId);
          const conAbb = conAbbondanzaDelPreset(a, suo, true);
          let nuova = conAbb ?? a;
          if (conAbb) abbondanze++;
          if (suo?.teli) {
            // i teli si contano DOPO le abbondanze: sono le abbondanze a
            // decidere quanto materiale serve, e quindi quanti teli
            const pann = teliDelPreset(nuova, f, preset) ?? undefined;
            if (!stessiTeli(nuova.pannelli, pann)) {
              nuova = { ...nuova, pannelli: pann };
              teli++;
            }
            // da qui la divisione è del preset: si rifà da sola quando
            // cambiano le misure; senza teli, non è di nessuno
            if (pann) nuova = { ...nuova, teliDa: 'preset' };
            else if (nuova.teliDa !== undefined) {
              const { teliDa: _via, ...resto } = nuova;
              nuova = resto;
            }
          }
          if (nuova !== a) {
            await db.annotazioni.put(nuova);
            toccate.add(a.fotoId);
          }
        }
      }
      await toccaAnnotazioni(toccate);
    });
    return { forme, abbondanze, teli };
  });
}

export async function eliminaAnnotazione(id: ID): Promise<void> {
  await scrivi("eliminare l'annotazione", () =>
    db.transaction('rw', [db.annotazioni, db.foto], async () => {
      const a = await db.annotazioni.get(id);
      await db.annotazioni.delete(id);
      if (a) await toccaAnnotazioni([a.fotoId]);
    })
  );
}

// ---------------------------------------------------------------------------
// Anagrafica clienti (Fase 3)
// ---------------------------------------------------------------------------

export async function creaCliente(
  dati: Partial<Omit<Cliente, 'id' | 'creatoIl' | 'modificatoIl'>> & Pick<Cliente, 'nome'>
): Promise<Cliente> {
  const c: Cliente = {
    id: nuovoId(),
    nome: dati.nome.trim(),
    telefono: dati.telefono ?? '',
    email: dati.email ?? '',
    indirizzo: dati.indirizzo ?? '',
    partitaIva: dati.partitaIva,
    codiceFiscale: dati.codiceFiscale,
    pec: dati.pec,
    sdi: dati.sdi,
    note: dati.note ?? '',
    creatoIl: ora(),
    modificatoIl: ora()
  };
  await scrivi('creare il cliente', () => db.clienti.add(c));
  return c;
}

export async function aggiornaCliente(
  id: ID,
  modifiche: Partial<Omit<Cliente, 'id' | 'creatoIl'>>
): Promise<void> {
  await scrivi('salvare il cliente', () =>
    db.transaction('rw', [db.clienti, db.progetti], async () => {
      await db.clienti.update(id, { ...modifiche, modificatoIl: ora() });
      // il nome denormalizzato sui progetti collegati resta allineato
      if (modifiche.nome !== undefined) {
        await db.progetti
          .where('clienteId')
          .equals(id)
          .modify({ cliente: modifiche.nome.trim(), modificatoIl: ora() });
      }
    })
  );
}

/**
 * Eliminazione cliente: i progetti e i preventivi collegati NON vengono
 * eliminati, solo scollegati (il nome resta come testo sui progetti).
 */
export async function eliminaCliente(id: ID): Promise<void> {
  await scrivi('eliminare il cliente', () =>
    db.transaction('rw', [db.clienti, db.progetti, db.preventivi], async () => {
      await db.progetti.where('clienteId').equals(id).modify({ clienteId: null });
      await db.preventivi.where('clienteId').equals(id).modify({ clienteId: null });
      await db.clienti.delete(id);
    })
  );
  segnaEliminati([id]);
}

// ---------------------------------------------------------------------------
// Preventivi (Fase 3)
// ---------------------------------------------------------------------------

/** Numero progressivo per anno: "2026-001", "2026-002", … */
export async function prossimoNumeroPreventivo(): Promise<string> {
  const anno = new Date().getFullYear();
  const tutti = await db.preventivi.toArray();
  const prefisso = `${anno}-`;
  let max = 0;
  for (const p of tutti) {
    if (p.numero.startsWith(prefisso)) {
      const n = Number(p.numero.slice(prefisso.length));
      if (Number.isFinite(n)) max = Math.max(max, n);
    }
  }
  return `${prefisso}${String(max + 1).padStart(3, '0')}`;
}

export async function creaPreventivo(
  progettoId: ID | null,
  clienteId: ID | null
): Promise<Preventivo> {
  const numero = await prossimoNumeroPreventivo();
  const impostazioni = await leggiImpostazioni();
  const fisc = impostazioni.fiscale;
  const p: Preventivo = {
    id: nuovoId(),
    progettoId,
    clienteId,
    numero,
    data: ora(),
    stato: 'bozza',
    regime: fisc.regime,
    voci: [],
    scontoPercento: 0,
    ivaPercento: fisc.ivaDefault,
    cassaAttiva: fisc.cassaAttiva,
    cassaPercento: fisc.cassaPercento,
    ritenutaAttiva: fisc.ritenutaAttiva,
    ritenutaPercento: fisc.ritenutaPercento,
    bolloAttiva: false,
    bolloImporto: fisc.bolloImporto,
    coefficiente: fisc.coefficienteForfettario,
    dicituraFiscale: fisc.regime === 'forfettario' ? fisc.dicituraForfettario : '',
    note: '',
    creatoIl: ora(),
    modificatoIl: ora()
  };
  await scrivi('creare il preventivo', () => db.preventivi.add(p));
  return p;
}

export async function aggiornaPreventivo(
  id: ID,
  modifiche: Partial<Omit<Preventivo, 'id' | 'creatoIl'>>
): Promise<void> {
  await scrivi('salvare il preventivo', () =>
    db.preventivi.update(id, { ...modifiche, modificatoIl: ora() })
  );
}

export async function eliminaPreventivo(id: ID): Promise<void> {
  await scrivi('eliminare il preventivo', () => db.preventivi.delete(id));
  segnaEliminati([id]);
}

export interface TotaliPreventivo {
  imponibile: number;
  sconto: number;
  scontato: number;
  iva: number;
  totale: number;
}

export function totaliPreventivo(p: Pick<Preventivo, 'voci' | 'scontoPercento' | 'ivaPercento'>): TotaliPreventivo {
  const imponibile = p.voci.reduce((s, v) => s + v.quantita * v.prezzoUnitario, 0);
  const sconto = (imponibile * (p.scontoPercento || 0)) / 100;
  const scontato = imponibile - sconto;
  const iva = (scontato * (p.ivaPercento || 0)) / 100;
  return { imponibile, sconto, scontato, iva, totale: scontato + iva };
}

// ---------------------------------------------------------------------------
// Impostazioni
// ---------------------------------------------------------------------------

export async function leggiImpostazioni(): Promise<Impostazioni> {
  return completaImpostazioni(await db.impostazioni.get('app'));
}

/**
 * Salva le modifiche SOPRA quello che c'è in archivio adesso, in un colpo solo.
 *
 * Si riscrivevano tutte le impostazioni lette prima: scrivendo il telefono
 * mentre si sincronizzava tornava il permesso di accesso già usato, e dalla
 * volta dopo il cloud rifiutava l'accesso.
 */
export async function salvaImpostazioni(
  modifiche: Partial<Impostazioni> | ((i: Impostazioni) => Partial<Impostazioni>)
): Promise<void> {
  await scrivi('salvare le impostazioni', () =>
    db.transaction('rw', db.impostazioni, async () => {
      const prima = await leggiImpostazioni();
      const dopo = { ...prima, ...(typeof modifiche === 'function' ? modifiche(prima) : modifiche), id: 'app' };
      // La data cambia solo se cambiano le IMPOSTAZIONI vere e proprie, non la
      // sola sessione cloud (token, ultimaSync…): così la sincronizzazione propaga
      // le modifiche dell'utente, ma non considera "nuove" le scritture interne.
      await db.impostazioni.put(stesseImpostazioni(prima, dopo) ? dopo : { ...dopo, modificatoIl: ora() });
    })
  );
}

// ---------------------------------------------------------------------------
// Storage: persistenza e quota
// ---------------------------------------------------------------------------

export interface StatoStorage {
  usatoByte: number;
  quotaByte: number;
  percentuale: number;
  persistente: boolean;
}

export async function statoStorage(): Promise<StatoStorage | null> {
  if (!('storage' in navigator) || !navigator.storage?.estimate) return null;
  const stima = await navigator.storage.estimate();
  const usato = stima.usage ?? 0;
  const quota = stima.quota ?? 0;
  const persistente = navigator.storage.persisted ? await navigator.storage.persisted() : false;
  return {
    usatoByte: usato,
    quotaByte: quota,
    percentuale: quota > 0 ? (usato / quota) * 100 : 0,
    persistente
  };
}

/**
 * Migra le foto salvate dalle prime versioni come Blob al formato
 * ArrayBuffer. Su iOS/WebKit i Blob in IndexedDB possono diventare
 * illeggibili dopo il riavvio: ciò che è ancora leggibile viene
 * convertito; ciò che il browser ha già corrotto viene segnalato.
 *
 * Si guarda l'archivio UNA VOLTA SOLA, e una foto per volta: rileggerlo tutto
 * a ogni avvio voleva dire aprire l'app portandosi in memoria ogni foto mai
 * scattata, e con un archivio grande il telefono la chiudeva subito.
 */
const FOTO_GUARDATE = 'sopralluoghi.fotoLegacyGuardate';

export async function migraFotoLegacy(): Promise<void> {
  type FotoLegacy = Foto & { blobOriginale?: Blob };
  try {
    if (localStorage.getItem(FOTO_GUARDATE)) return;
  } catch {
    // niente localStorage: si riguarda, una foto per volta
  }
  const tutte = await db.foto.toCollection().primaryKeys();
  let irrecuperabili = 0;
  for (const id of tutte) {
    const f = (await db.foto.get(id)) as FotoLegacy | undefined;
    if (!f) continue;
    const vecchiaOrigine = f.blobOriginale;
    const vecchiaMiniatura = f.miniatura as unknown;
    if (vecchiaOrigine === undefined && !(vecchiaMiniatura instanceof Blob)) continue;
    const { blobOriginale: _b, ...resto } = f;
    try {
      const origine =
        vecchiaOrigine instanceof Blob ? await vecchiaOrigine.arrayBuffer() : f.origine;
      const miniatura =
        vecchiaMiniatura instanceof Blob ? await vecchiaMiniatura.arrayBuffer() : f.miniatura;
      if (!origine || origine.byteLength === 0) throw new Error('contenuto perso');
      await db.foto.put({
        ...resto,
        origine,
        origineTipo: 'image/jpeg',
        miniatura,
        miniaturaTipo: 'image/jpeg'
      });
    } catch {
      // Il browser ha perso il contenuto: si marca il record come
      // danneggiato così la UI lo spiega chiaramente e ne propone
      // l'eliminazione, invece di fallire a ogni apertura.
      irrecuperabili++;
      await db.foto
        .put({
          ...resto,
          origine: new ArrayBuffer(0),
          origineTipo: 'image/jpeg',
          miniatura: new ArrayBuffer(0),
          miniaturaTipo: 'image/jpeg',
          danneggiata: true
        })
        .catch(() => {});
    }
  }
  try {
    localStorage.setItem(FOTO_GUARDATE, '1');
  } catch {
    // vedi sopra
  }
  if (irrecuperabili > 0) {
    mostraToast(
      'errore',
      `${irrecuperabili} foto delle versioni precedenti non sono più leggibili: il loro contenuto è stato perso dal browser (bug di iOS/Safari, ora aggirato) e non è recuperabile. Sono contrassegnate con ⚠️: puoi eliminarle.`
    );
  }
}

/**
 * Chiede al browser di proteggere i dati dall'eviction automatica
 * e avvisa preventivamente se lo spazio sta per esaurirsi.
 */
export async function inizializzaStorage(): Promise<void> {
  try {
    if (navigator.storage?.persist) {
      await navigator.storage.persist();
    }
    await migraFotoLegacy();
    const stato = await statoStorage();
    if (stato && stato.quotaByte > 0 && stato.percentuale > 80) {
      mostraToast(
        'errore',
        `Attenzione: spazio di archiviazione quasi esaurito (${stato.percentuale.toFixed(0)}%). Esegui un backup e libera spazio.`
      );
    }
  } catch {
    // La stima dello storage non è critica: l'app continua a funzionare
  }
}

/* ------------------------------------------------------------------ */
/* Lavori di nesting                                                    */
/* ------------------------------------------------------------------ */

/** i lavori salvati, dal più recente */
export async function elencaNesting(): Promise<LavoroNesting[]> {
  const tutti = await db.nesting.toArray();
  return tutti.sort((a, b) => b.modificatoIl - a.modificatoIl);
}

/**
 * DOVE STA UN LAVORO nell'archivio: sciolto in una cartella, oppure dentro un
 * progetto. Sono due posti diversi, non due etichette dello stesso posto: un
 * piano di taglio dentro il sopralluogo non compare più fra i file sciolti
 * della cartella, si trova aprendo il progetto.
 *
 * La cartella resta comunque segnata anche per chi sta dentro un progetto: se
 * il progetto viene eliminato, il lavoro non si perde — torna sciolto lì.
 */
export interface Destinazione {
  cartellaId: ID | null;
  progettoId: ID | null;
}

/** la destinazione di un progetto: dentro di lui, nella sua cartella */
export async function dentroProgetto(progettoId: ID): Promise<Destinazione> {
  const p = await db.progetti.get(progettoId);
  return { cartellaId: p?.cartellaId ?? null, progettoId };
}

/** i lavori dentro una cartella dell'archivio */
export async function nestingInCartella(cartellaId: ID | null): Promise<LavoroNesting[]> {
  const tutti = await db.nesting.toArray();
  return tutti
    .filter((l) => (l.cartellaId ?? null) === cartellaId && !l.progettoId)
    .sort((a, b) => b.modificatoIl - a.modificatoIl);
}

/** i piani di taglio archiviati dentro un progetto */
export async function nestingInProgetto(progettoId: ID): Promise<LavoroNesting[]> {
  const tutti = await db.nesting.toArray();
  return tutti
    .filter((l) => l.progettoId === progettoId)
    .sort((a, b) => b.modificatoIl - a.modificatoIl);
}

export async function leggiNesting(id: ID): Promise<LavoroNesting | undefined> {
  return db.nesting.get(id);
}

/**
 * Salva un lavoro: crea il record se l'id non esiste ancora, altrimenti
 * lo sovrascrive. Il chiamante decide l'id, così «salva» e «salva come»
 * sono la stessa operazione con un id diverso.
 *
 * Il PDF si passa solo quando è stato rigenerato: se manca, resta quello di
 * prima e `pdfIl` più vecchio di `modificatoIl` dice che è da rifare.
 */
export async function salvaNesting(
  id: ID,
  nome: string,
  documento: unknown,
  opzioni?: { cartellaId?: ID | null; pdf?: Blob; progettoId?: ID | null }
): Promise<LavoroNesting> {
  const esistente = await db.nesting.get(id);
  const adesso = ora();
  const record: LavoroNesting = {
    id,
    nome,
    cartellaId:
      opzioni?.cartellaId !== undefined ? opzioni.cartellaId : (esistente?.cartellaId ?? null),
    progettoId:
      opzioni?.progettoId !== undefined ? opzioni.progettoId : (esistente?.progettoId ?? null),
    creatoIl: esistente?.creatoIl ?? adesso,
    modificatoIl: adesso,
    documento,
    pdf: opzioni?.pdf ?? esistente?.pdf,
    pdfIl: opzioni?.pdf ? adesso : esistente?.pdfIl
  };
  await scrivi('salvare il lavoro di nesting', () => db.nesting.put(record));
  return record;
}

/** il piano di taglio nato da un sopralluogo, se c'è (il più recente) */
export async function nestingDiProgetto(progettoId: ID): Promise<LavoroNesting | undefined> {
  const tutti = await db.nesting.toArray();
  return tutti
    .filter((l) => l.progettoId === progettoId)
    .sort((a, b) => b.modificatoIl - a.modificatoIl)[0];
}

/**
 * Aggiorna il solo PDF di un lavoro già salvato, con la build che l'ha fatto.
 *
 * `cominciato` è il momento in cui si è letto il documento per stamparlo. Sul
 * telefono un PDF ci mette qualche secondo, e se intanto si corregge un pezzo
 * quello che esce è già vecchio: datarlo alla fine lo faceva passare per
 * buono, e dall'archivio si apriva un piano di taglio con le misure di prima.
 */
export async function salvaPdfNesting(
  id: ID,
  pdf: Blob,
  app: string,
  cominciato: number
): Promise<void> {
  await scrivi('salvare il PDF del piano di taglio', () =>
    db.nesting.update(id, { pdf, pdfIl: cominciato, pdfApp: app })
  );
}

/**
 * Il PDF salvato è ancora buono?
 *
 * No se manca, se il lavoro è stato modificato dopo l'ultima stampa, oppure
 * se l'ha prodotto una versione precedente dell'app: il disegno cambia con
 * gli aggiornamenti, e un piano di taglio vecchio è peggio di nessun piano.
 */
export function pdfDaRifare(l: LavoroNesting, app: string): boolean {
  return !l.pdf || (l.pdfIl ?? 0) < l.modificatoIl || l.pdfApp !== app;
}

export async function rinominaNesting(id: ID, nome: string): Promise<void> {
  await scrivi('rinominare il lavoro di nesting', () =>
    db.nesting.update(id, { nome, modificatoIl: ora() })
  );
}

export async function spostaNesting(id: ID, dove: Destinazione): Promise<void> {
  await scrivi('spostare il lavoro di nesting', () =>
    db.nesting.update(id, {
      cartellaId: dove.cartellaId,
      progettoId: dove.progettoId,
      modificatoIl: ora()
    })
  );
}

export async function eliminaNesting(id: ID): Promise<void> {
  await scrivi('eliminare il lavoro di nesting', () => db.nesting.delete(id));
  segnaEliminati([id]);
}

/* --- disegni SVG ----------------------------------------------------- */

/**
 * Salva un disegno: crea il record se l'id è nuovo, altrimenti lo sovrascrive.
 * Come per i piani di taglio, una cartella non indicata NON vuol dire radice:
 * vuol dire «lascialo dov'è».
 */
export async function salvaDisegno(
  id: ID,
  nome: string,
  svg: string,
  opzioni?: {
    cartellaId?: ID | null;
    larghezzaMm?: number | null;
    altezzaMm?: number | null;
    misureReali?: boolean;
    origine?: 'taglio' | 'file';
    nestingId?: ID | null;
    progettoId?: ID | null;
  }
): Promise<DisegnoSvg> {
  const esistente = await db.disegni.get(id);
  const adesso = ora();
  const record: DisegnoSvg = {
    id,
    nome,
    cartellaId:
      opzioni?.cartellaId !== undefined ? opzioni.cartellaId : (esistente?.cartellaId ?? null),
    creatoIl: esistente?.creatoIl ?? adesso,
    modificatoIl: adesso,
    svg,
    larghezzaMm: opzioni?.larghezzaMm ?? esistente?.larghezzaMm ?? null,
    altezzaMm: opzioni?.altezzaMm ?? esistente?.altezzaMm ?? null,
    misureReali: opzioni?.misureReali ?? esistente?.misureReali,
    origine: opzioni?.origine ?? esistente?.origine,
    nestingId: opzioni?.nestingId !== undefined ? opzioni.nestingId : (esistente?.nestingId ?? null),
    progettoId:
      opzioni?.progettoId !== undefined ? opzioni.progettoId : (esistente?.progettoId ?? null)
  };
  await scrivi('salvare il disegno', () => db.disegni.put(record));
  return record;
}

export async function leggiDisegno(id: ID): Promise<DisegnoSvg | undefined> {
  return db.disegni.get(id);
}

/** i disegni dentro una cartella dell'archivio, dal più recente */
export async function disegniInCartella(cartellaId: ID | null): Promise<DisegnoSvg[]> {
  const tutti = await db.disegni.toArray();
  return tutti
    .filter((d) => (d.cartellaId ?? null) === cartellaId && !d.progettoId)
    .sort((a, b) => b.modificatoIl - a.modificatoIl);
}

/** i disegni archiviati dentro un progetto */
export async function disegniInProgetto(progettoId: ID): Promise<DisegnoSvg[]> {
  const tutti = await db.disegni.toArray();
  return tutti
    .filter((d) => d.progettoId === progettoId)
    .sort((a, b) => b.modificatoIl - a.modificatoIl);
}

export async function rinominaDisegno(id: ID, nome: string): Promise<void> {
  await scrivi('rinominare il disegno', () =>
    db.disegni.update(id, { nome, modificatoIl: ora() })
  );
}

export async function spostaDisegno(id: ID, dove: Destinazione): Promise<void> {
  await scrivi('spostare il disegno', () =>
    db.disegni.update(id, {
      cartellaId: dove.cartellaId,
      progettoId: dove.progettoId,
      modificatoIl: ora()
    })
  );
}

export async function eliminaDisegno(id: ID): Promise<void> {
  await scrivi('eliminare il disegno', () => db.disegni.delete(id));
  segnaEliminati([id]);
}

// ---------------------------------------------------------------------------
// Porte rilevate (rilievo porta)
// ---------------------------------------------------------------------------

/** Le porte del progetto, in ordine di lettera (A, B, … Z, AA…). */
export async function portePerProgetto(progettoId: ID): Promise<Porta[]> {
  const porte = await db.porte.where('progettoId').equals(progettoId).toArray();
  return porte.sort(
    (a, b) => a.lettera.length - b.lettera.length || a.lettera.localeCompare(b.lettera)
  );
}

export async function leggiPorta(id: ID): Promise<Porta | undefined> {
  return db.porte.get(id);
}

/** La prossima lettera libera del progetto: A, B, … Z, AA, AB… */
export function prossimaLetteraPorta(usate: string[]): string {
  const prese = new Set(usate);
  for (let i = 0; ; i++) {
    let n = i;
    let l = '';
    do {
      l = String.fromCharCode(65 + (n % 26)) + l;
      n = Math.floor(n / 26) - 1;
    } while (n >= 0);
    if (!prese.has(l)) return l;
  }
}

/** il materiale di una porta già rilevata, cambiato (assente = nessuno) */
export async function cambiaMaterialePorta(id: ID, materialeId: ID | undefined): Promise<void> {
  await scrivi('cambiare il materiale della porta', async () => {
    const p = await db.porte.get(id);
    if (!p) return;
    // il materiale di tutta la porta: i colori diversi si azzerano
    const { materialeId: _via, materiali: _m, ...resto } = p;
    await db.porte.put({ ...resto, ...(materialeId ? { materialeId } : {}), modificatoIl: ora() });
  });
}

/** il materiale di un posto della porta (maestà/anta, esterno/interno) */
export async function cambiaMaterialePostoPorta(
  id: ID,
  posto: PostoMateriale,
  materialeId: ID
): Promise<void> {
  await scrivi('cambiare il materiale della porta', async () => {
    const p = await db.porte.get(id);
    if (!p) return;
    const materiali = { ...(p.materiali ?? {}), [posto]: materialeId };
    // senza lati diversi la maestà e l'anta valgono per i due lati
    if (!p.latiDiversi && (posto === 'maestaE' || posto === 'antaE')) {
      materiali[posto === 'maestaE' ? 'maestaI' : 'antaI'] = materialeId;
    }
    await db.porte.put({ ...p, materiali, modificatoIl: ora() });
  });
}

/** Salva una porta nuova (lettera e nome assegnati qui) o ne aggiorna una. */
export async function salvaPorta(dati: {
  id?: ID | null;
  progettoId: ID;
  descrizione: string;
  config: unknown;
  righe: Porta['righe'];
  fotoRilievoId?: ID | null;
  /** famiglia della porta da cui è copiata (assente: porta nuova) */
  famiglia?: ID;
  firma?: string;
  /** il materiale della porta nuova (fra quelli del preset) */
  materialeId?: ID;
  /** i colori diversi della porta nuova (copia di una porta) */
  materiali?: Porta['materiali'];
  /** il rilievo divide lo stipite sulla battuta */
  latiDiversi?: boolean;
  /** il rilievo dichiara l'anta di un altro colore */
  coloriAnta?: boolean;
}): Promise<Porta> {
  return scrivi('salvare la porta', () =>
    db.transaction('rw', [db.porte, db.foto, db.annotazioni], async () => {
      const trovata = dati.id ? await db.porte.get(dati.id) : undefined;
      // una porta di un ALTRO sopralluogo (un'etichetta arrivata con una foto
      // spostata, prima che le porte la seguissero) non si riscrive da qui: ne
      // nasce una di questo progetto, e le etichette di qui passano a lei
      const daAltrove = trovata && trovata.progettoId !== dati.progettoId ? trovata : undefined;
      const esistente = daAltrove ? undefined : trovata;
      if (esistente) {
        const agg: Porta = {
          ...esistente,
          descrizione: dati.descrizione,
          config: dati.config,
          righe: dati.righe,
          ...(dati.firma ? { firma: dati.firma } : {}),
          latiDiversi: !!dati.latiDiversi,
          coloriAnta: !!dati.coloriAnta,
          modificatoIl: ora()
        };
        await db.porte.put(agg);
        return agg;
      }
      const usate = (await db.porte.where('progettoId').equals(dati.progettoId).toArray()).map(
        (p) => p.lettera
      );
      const lettera = prossimaLetteraPorta(usate);
      const id = nuovoId();
      const nuova: Porta = {
        id,
        famiglia: dati.famiglia ?? id,
        ...(dati.firma ? { firma: dati.firma } : {}),
        ...(dati.materialeId ? { materialeId: dati.materialeId } : {}),
        ...(dati.materiali && Object.keys(dati.materiali).length ? { materiali: dati.materiali } : {}),
        latiDiversi: !!dati.latiDiversi,
        coloriAnta: !!dati.coloriAnta,
        progettoId: dati.progettoId,
        nome: `Porta ${lettera}`,
        lettera,
        descrizione: dati.descrizione,
        config: dati.config,
        righe: dati.righe,
        fotoRilievoId: dati.fotoRilievoId ?? null,
        creatoIl: ora(),
        modificatoIl: ora()
      };
      await db.porte.add(nuova);
      if (daAltrove || (dati.id && !trovata)) {
        const vecchia = dati.id as ID;
        const foto = await db.foto.where('progettoId').equals(dati.progettoId).primaryKeys();
        await riscriviAnnotazioni(
          (await db.annotazioni.where('fotoId').anyOf(foto).toArray()).flatMap((x) =>
            x.tipo === 'etichetta' && x.portaId === vecchia ? [{ ...x, portaId: id, lettera: nuova.nome }] : []
          )
        );
      }
      return nuova;
    })
  );
}

/** I collage delle foto del rilievo delle porte di un progetto, per porta. */
export async function collagePorteProgetto(progettoId: ID): Promise<Map<ID, Foto>> {
  const fogli = await db.foto
    .where('progettoId')
    .equals(progettoId)
    .filter((f) => !!f.collagePorta && !f.danneggiata)
    .toArray();
  return new Map(fogli.map((f) => [f.collagePorta!.portaId, f]));
}

/** Il collage delle foto del rilievo di una porta (se è stato fatto). */
export async function collageDellaPorta(porta: Pick<Porta, 'id' | 'progettoId'>): Promise<Foto | undefined> {
  return foglioDellaPorta(porta.id, porta.progettoId);
}

/**
 * Salva il collage delle foto del rilievo di una porta come foto del
 * progetto: la prima volta la aggiunge in fondo, poi la aggiorna al suo posto
 * (con le sue note e la sua sezione). `null` toglie il collage.
 */
export async function salvaCollagePorta(
  porta: Pick<Porta, 'id' | 'progettoId' | 'nome'>,
  dati: Omit<Foto, 'id' | 'progettoId' | 'ordine' | 'creataIl' | 'modificataIl' | 'didascalia' | 'noteDato' | 'scala' | 'geotag'> | null
): Promise<Foto | null> {
  const esistente = await collageDellaPorta(porta);
  if (!dati) {
    if (esistente) await eliminaFoto(esistente.id);
    return null;
  }
  const didascalia = `${porta.nome} · foto del rilievo`;
  if (esistente) {
    const agg: Foto = {
      ...esistente,
      ...dati,
      // la didascalia la tiene chi l'ha cambiata a mano
      didascalia: esistente.didascalia || didascalia,
      pixelIl: ora(),
      modificataIl: ora()
    };
    await scrivi('salvare le foto della porta', () => db.foto.put(agg));
    return agg;
  }
  return aggiungiFoto(porta.progettoId, { ...dati, didascalia, noteDato: '', scala: null, geotag: null });
}

/** Elimina una porta e tutte le sue etichette sulle foto. */
export async function eliminaPorta(id: ID): Promise<void> {
  await scrivi('eliminare la porta', () =>
    db.transaction('rw', [db.porte, db.foto, db.annotazioni], async () => {
      const porta = await db.porte.get(id);
      if (!porta) return;
      const foto = await db.foto.where('progettoId').equals(porta.progettoId).primaryKeys();
      const etichette = (await db.annotazioni.where('fotoId').anyOf(foto).toArray()).filter(
        (a) => a.tipo === 'etichetta' && a.portaId === id
      );
      await db.annotazioni.bulkDelete(etichette.map((a) => a.id));
      await toccaAnnotazioni(etichette.map((a) => a.fotoId));
      await db.porte.delete(id);
    })
  );
  segnaEliminati([id]);
}

/**
 * QUANTE PORTE DI OGNI TIPO: ogni etichetta sulle foto del progetto vale una
 * porta, o il suo moltiplicatore (×N) se rappresenta più porte uguali. Conta
 * anche l'etichetta della foto su cui la porta è stata rilevata.
 */
export async function contaPorte(progettoId: ID): Promise<Map<ID, number>> {
  const foto = await db.foto.where('progettoId').equals(progettoId).primaryKeys();
  const ann = await db.annotazioni.where('fotoId').anyOf(foto).toArray();
  const conto = new Map<ID, number>();
  for (const a of ann) {
    if (a.tipo !== 'etichetta' || !a.portaId) continue;
    conto.set(a.portaId, (conto.get(a.portaId) ?? 0) + Math.max(1, a.moltiplicatore ?? 1));
  }
  return conto;
}
