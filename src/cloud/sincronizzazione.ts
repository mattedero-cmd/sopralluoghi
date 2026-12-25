import { db } from '../db/db';
import {
  applicaMetadati,
  costruisciIndice,
  dataAnnotazioni,
  metadatiFoto,
  riattaccaDettagli,
  staccaDettagli,
  type AnnotazioneEsportata,
  type Avanzamento,
  type IndiceArchivio
} from '../db/backup';
import { eliminati } from '../db/eliminati';
import { leggiImpostazioni, salvaImpostazioni } from '../db/repository';
import { apriContesto, caricaOggetto, elencaNomi, scaricaOggetto, scaricaTesto } from './supabaseBackup';
import { segnaSincronizzato } from './promemoria';
import { mantieniSchermoAcceso } from '../utils/schermo';

/**
 * Sincronizzazione incrementale tra dispositivi (manuale / su richiesta).
 *
 * Niente più mega-zip: l'archivio sul cloud è fatto di oggetti singoli —
 *  - `indice.json`: struttura, quote, clienti, preventivi, impostazioni;
 *  - `foto/<id>.jpg` e `miniature/<id>.jpg`: i binari, caricati quando sono
 *    nuovi o quando i pixel sono cambiati (volti cancellati, foglio rifatto);
 *  - `dettagli/<nome>.jpg`: le foto scattate dentro un «Dettaglio».
 *
 * Ogni sync:
 *  1. PULL — scarica l'indice e unisce per id, senza cancellare: di ogni cosa
 *     vince la versione PIÙ RECENTE (l'indice sul cloud è quello della volta
 *     prima, e quello che è stato corretto dopo sta solo qui). Metadati,
 *     annotazioni e pixel di una foto si confrontano ognuno con la sua data;
 *  2. PUSH — carica i binari che il cloud non ha e riscrive l'indice.
 *
 * Così ogni notte/giornata viaggiano solo le novità: la sync diventa di pochi
 * secondi e non incontra i limiti di dimensione o i timeout dei file unici.
 */

const NOME_INDICE = 'indice.json';

let promessaInCorso: Promise<RisultatoSync> | null = null;

export interface RisultatoSync {
  /** foto nuove scaricate dal cloud */
  scaricate: number;
  /** foto nuove caricate sul cloud */
  caricate: number;
  /** totale foto presenti sul cloud dopo la sync */
  fotoCloud: number;
  /** progetti in archivio dopo la sync */
  progetti: number;
}

/**
 * Esegue la sincronizzazione. Se una sync è già in corso restituisce la STESSA
 * promessa: chi chiama attende il lavoro reale e ne riceve l'esito vero, senza
 * mai dichiarare un "successo" su un'operazione non eseguita.
 */
export function sincronizza(avanzamento?: Avanzamento): Promise<RisultatoSync> {
  if (promessaInCorso) return promessaInCorso;
  const p = eseguiSync(avanzamento);
  promessaInCorso = p;
  void p.catch(() => undefined).finally(() => {
    if (promessaInCorso === p) promessaInCorso = null;
  });
  return p;
}

function bufferDaBlob(blob: Blob): Promise<ArrayBuffer> {
  return blob.arrayBuffer();
}

async function eseguiSync(avanzamento?: Avanzamento): Promise<RisultatoSync> {
  // lo schermo resta acceso per tutta la sincronizzazione (rilasciato nel finally)
  const rilasciaSchermo = mantieniSchermoAcceso();
  try {
    return await eseguiSyncInterna(avanzamento);
  } finally {
    rilasciaSchermo();
  }
}

async function eseguiSyncInterna(avanzamento?: Avanzamento): Promise<RisultatoSync> {
  const ctx = await apriContesto();

  // ----- PULL: indice + foto mancanti -----
  avanzamento?.('Lettura indice dal cloud…', 0);
  let scaricate = 0;
  /** di quando sono i pixel che il cloud ha già, foto per foto */
  const pixelCloud = new Map<string, number>();
  const testo = await scaricaTesto(ctx, NOME_INDICE);
  if (testo) {
    const indice = JSON.parse(testo) as IndiceArchivio;
    await applicaMetadati(indice);
    const locali = new Map((await metadatiFoto()).map((f) => [f.id, f]));
    const buttate = eliminati();
    const annRemote = new Map<string, AnnotazioneEsportata[]>();
    for (const a of indice.annotazioni) {
      const lista = annRemote.get(a.fotoId);
      if (lista) lista.push(a);
      else annRemote.set(a.fotoId, [a]);
    }
    const annotazioniDi = (id: string) =>
      riattaccaDettagli(
        annRemote.get(id) ?? [],
        async (nome) => {
          const b = await scaricaOggetto(ctx, `dettagli/${nome}`);
          return b ? bufferDaBlob(b) : null;
        },
        (annId) => db.annotazioni.get(annId)
      );
    /** i pixel di una foto dal cloud, o null se non ci sono */
    const pixelDi = async (id: string) => {
      const orig = await scaricaOggetto(ctx, `foto/${id}.jpg`);
      if (!orig) return null; // foto referenziata ma binario assente
      const mini = await scaricaOggetto(ctx, `miniature/${id}.jpg`);
      const origine = await bufferDaBlob(orig);
      return { origine, miniatura: mini ? await bufferDaBlob(mini) : origine.slice(0) };
    };

    // foto che ci sono già: metadati, annotazioni e pixel, ognuno se più recente
    for (const meta of indice.foto) {
      const l = locali.get(meta.id);
      if (!l) continue;
      const metaNuovi = meta.modificataIl > l.modificataIl;
      const annNuove = dataAnnotazioni(meta) > dataAnnotazioni(l);
      const pixelNuovi = (meta.pixelIl ?? 0) > (l.pixelIl ?? 0);
      if (!metaNuovi && !annNuove && !pixelNuovi) continue;
      const pixel = pixelNuovi ? await pixelDi(meta.id) : null;
      const annotazioni = annNuove ? await annotazioniDi(meta.id) : null;
      await db.transaction('rw', [db.foto, db.annotazioni], async () => {
        const qui = await db.foto.get(meta.id);
        if (!qui) return;
        // dei metadati remoti si prende tutto: un campo che di là è stato tolto
        // (sezione, etichetta) deve sparire anche qui
        const base = metaNuovi ? meta : qui;
        await db.foto.put({
          ...base,
          origine: pixel?.origine ?? qui.origine,
          miniatura: pixel?.miniatura ?? qui.miniatura,
          pixelIl: pixel ? meta.pixelIl : qui.pixelIl,
          annotateIl: annotazioni ? dataAnnotazioni(meta) : dataAnnotazioni(qui)
        });
        if (annotazioni) {
          await db.annotazioni.where('fotoId').equals(meta.id).delete();
          await db.annotazioni.bulkPut(annotazioni);
        }
      });
    }

    // foto che mancano: si scaricano, tranne quelle eliminate qui
    const daScaricare = indice.foto.filter(
      (f) => !locali.has(f.id) && (buttate.get(f.id) ?? -1) < f.modificataIl
    );
    for (let i = 0; i < daScaricare.length; i++) {
      const meta = daScaricare[i];
      avanzamento?.('Scaricamento foto…', daScaricare.length ? i / daScaricare.length : 1);
      const pixel = await pixelDi(meta.id);
      if (!pixel) continue;
      const annotazioni = await annotazioniDi(meta.id);
      await db.transaction('rw', [db.foto, db.annotazioni], async () => {
        await db.foto.put({
          ...meta,
          ...pixel,
          origineTipo: meta.origineTipo || 'image/jpeg',
          miniaturaTipo: meta.miniaturaTipo || 'image/jpeg'
        });
        await db.annotazioni.bulkPut(annotazioni);
      });
      scaricate++;
    }
    for (const f of indice.foto) pixelCloud.set(f.id, f.pixelIl ?? 0);
  }

  // ----- PUSH: foto nuove + indice aggiornato -----
  avanzamento?.('Confronto con il cloud…', 0.45);
  const idCloud = new Set((await elencaNomi(ctx, 'foto/')).map((n) => n.replace(/\.jpg$/i, '')));
  // nuove, oppure coi pixel cambiati: i volti cancellati per sempre qui
  // restavano scoperti nella copia sul cloud
  const daCaricare = (await metadatiFoto())
    .filter((f) => !idCloud.has(f.id) || (f.pixelIl ?? 0) > (pixelCloud.get(f.id) ?? 0))
    .map((f) => f.id);
  let caricate = 0;
  for (let i = 0; i < daCaricare.length; i++) {
    const id = daCaricare[i];
    const foto = await db.foto.get(id);
    if (!foto) continue;
    avanzamento?.('Caricamento foto…', 0.45 + 0.45 * (daCaricare.length ? i / daCaricare.length : 1));
    await caricaOggetto(ctx, `foto/${id}.jpg`, new Blob([foto.origine], { type: 'image/jpeg' }), 'image/jpeg');
    await caricaOggetto(
      ctx,
      `miniature/${id}.jpg`,
      new Blob([foto.miniatura], { type: 'image/jpeg' }),
      'image/jpeg'
    );
    caricate++;
  }

  const { dettagli } = staccaDettagli(await db.annotazioni.toArray());
  if (dettagli.size) {
    const giaSu = new Set(await elencaNomi(ctx, 'dettagli/'));
    for (const [nome, dati] of dettagli) {
      if (giaSu.has(nome)) continue;
      avanzamento?.('Caricamento foto dei dettagli…', 0.9);
      await caricaOggetto(ctx, `dettagli/${nome}`, new Blob([dati], { type: 'image/jpeg' }), 'image/jpeg');
    }
  }

  avanzamento?.('Aggiornamento indice…', 0.93);
  const indiceLocale = await costruisciIndice();
  await caricaOggetto(
    ctx,
    NOME_INDICE,
    new Blob([JSON.stringify(indiceLocale)], { type: 'application/json' }),
    'application/json'
  );

  // orario dell'ultima sincronizzazione + niente più modifiche in sospeso
  const imp = await leggiImpostazioni();
  const adesso = Date.now();
  if (imp.cloud) {
    await salvaImpostazioni({ ...imp, cloud: { ...imp.cloud, ultimaSync: adesso, ultimoBackup: adesso } });
  }
  segnaSincronizzato();
  avanzamento?.('Completato', 1);

  return {
    scaricate,
    caricate,
    fotoCloud: new Set([...idCloud, ...daCaricare]).size,
    progetti: indiceLocale.progetti.length
  };
}
