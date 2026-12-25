import {
  ingombroTaglio,
  pannelliTaglio,
  raggruppaPezzi,
  type PannelloTaglio,
  type PezzoDaMisura,
  speculaSagomaTaglio,
  type SagomaTaglio
} from '../geometry/pezziDaSopralluogo';
import { nestingDiProgetto } from '../db/repository';
import { contenutoNesting } from './nesting';
import { collageDaAllegare, contenutoPorte } from './porte';
import { essenzeDaPezzi, migraDocumento, type DocumentoNesting } from '../utils/documentoNesting';
import { pdfMake } from './engine';
import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';
import { db } from '../db/db';
import type { Annotazione, Cartella, Progetto, Punto, Quota, QuotaPoligono, StatoMisura } from '../db/types';
import { fotoLeggere, type FotoLeggera } from '../db/fotoLeggere';
import { abbondanzaTotale, segmentiPoligono, segmentoELato } from '../db/types';
import { abbondanzaDelLato, diagonaliRomboTaglio } from '../geometry/abbondanze';
import { nomeFormaPoligono, simboliPoligono, versiSegmento } from '../geometry/primitive';
import { contornoTaglioQuad, pannelliDellaForma, tagliDelleQuote } from '../geometry/formaQuadrilatera';
import {
  codiceCompletoForma,
  codiceLocaleForma,
  codicePannello,
  confrontaEtichetta,
  codiceBase,
  eCopiaEtichetta,
  eSpeculare,
  SEGNO_SPECULARE,
  eFormaEtichettabile,
  chiaviFamiglia,
  famigliaDi,
  numeriProgetto,
  percorsoDellaFoto,
  percorsoEtichette,
  vociLegenda,
  type NumeroForma
} from '../geometry/nomenclatura';
import { leggiImpostazioni } from '../db/repository';
import { rigaMisuraForma, rigaMisuraTecnica } from './righeTecniche';
import { renderFotoAnnotata } from '../render/renderAnnotata';
import { caricaImmagine, fotoIllegibile } from '../utils/image';
import { alberatura } from '../utils/cartelle';
import { calcolaCatene, sommaCatenaInUnita } from '../geometry/catene';
import {
  angoliTriangolo,
  areaElemento,
  areaReale,
  misureElemento,
  perimetroReale,
  type AreaReale
} from '../geometry/calibrazione';
import {
  daMillimetri,
  formattaData,
  formattaDataOra,
  formattaNumero,
  inMillimetri
} from '../utils/format';

const GRIGIO = '#555555';
const GRIGIO_CHIARO = '#888888';
const ROSSO_REALE = '#c0392b';
const ARANCIO_STIMATA = '#b9770e';
const VERDE_TAGLIO = '#1e7d4f';
const BLU_FORMA = '#1a4f8b';

/** Lato massimo delle immagini incorporate nel PDF (peso file contenuto) */
const LATO_MAX_PDF = 1600;

/** Layout tabella riepilogo: righe spaziate, zebra leggera, niente bordi verticali */
const righeRiepilogo = {
  hLineWidth: (i: number, node: { table: { body: unknown[] } }) =>
    i === 0 || i === 1 || i === node.table.body.length ? 0.8 : 0.4,
  vLineWidth: () => 0,
  hLineColor: (i: number) => (i <= 1 ? '#c9d4e3' : '#e6e6e6'),
  paddingTop: () => 7,
  paddingBottom: () => 7,
  paddingLeft: () => 8,
  paddingRight: () => 8,
  fillColor: (rowIndex: number) => (rowIndex === 0 ? null : rowIndex % 2 === 0 ? '#f6f8fb' : null)
};

/** Opzioni di esportazione, scelte al momento della generazione */
export interface OpzioniReport {
  /** id delle foto da includere; null = tutte */
  fotoIds: string[] | null;
  /**
   * Foto per pagina: 1 = grande con tabella misure; 2 = compatto con tabella;
   * 4 / 6 = "report fotografico" a griglia (provino), senza tabella sotto ogni
   * foto (le misure restano nel riepilogo finale).
   */
  fotoPerPagina: 1 | 2 | 4 | 6;
  /** pagina in orizzontale (utile per i report fotografici a griglia) */
  orizzontale?: boolean;
  includiIndice: boolean;
  includiRiepilogo: boolean;
  includiNoteDato: boolean;
  includiTabellaMisure: boolean;
  /** distinta di taglio: elenco dei pezzi da produrre con misure di taglio */
  includiDistinta: boolean;
  /**
   * Piano di taglio: «no» non lo tocca, «allegato» lo mette in fondo al
   * report, «separato» lo lascia al chiamante (che esporta due file).
   */
  pianoDiTaglio?: 'no' | 'allegato' | 'separato';
  /**
   * Capitolo PORTE in fondo: tipi e quantità, bobine delle porte a strisce e
   * istruzioni di montaggio di ogni porta. Assente = sì, se ci sono porte.
   */
  includiPorte?: boolean;
}

export const OPZIONI_REPORT_DEFAULT: OpzioniReport = {
  fotoIds: null,
  fotoPerPagina: 1,
  includiIndice: true,
  includiRiepilogo: true,
  includiNoteDato: true,
  includiTabellaMisure: true,
  includiDistinta: true
};

/**
 * Contesto di numerazione GLOBALE (tutto l'archivio): serve perché i codici e
 * le misure restino coerenti anche quando una misura originale è richiamata in
 * foto o cartelle diverse. Il report disegna solo le sue foto, ma numera e
 * recupera le misure guardando l'intero progetto/edificio.
 */
interface ContestoGlobale {
  numeri: Map<string, NumeroForma>;
  /** percorso (cartelle + progetto) di ogni foto */
  percorsoFoto: Map<string, string[]>;
  /** originale (misura vera) di ogni famiglia, con la sua foto (per area/scala) */
  originaleFamiglia: Map<string, { forma: Annotazione; foto: FotoLeggera }>;
  /** tutti i membri (originale + copie) di ogni famiglia */
  membriFamiglia: Map<string, Annotazione[]>;
  /** la famiglia di ogni forma, dentro il suo progetto (vedi `chiaviFamiglia`) */
  famiglia: Map<string, string>;
  /** il progetto di ogni foto */
  progettoFoto: Map<string, string>;
  /**
   * Le foto che stanno in questo documento; assente = tutte. Scegliendo solo
   * alcune foto, quantità e distinta contano le ripetizioni che si vedono: se
   * no il documento parlava di elementi che non c'erano, o li perdeva.
   */
  incluse?: Set<string>;
}

async function caricaContestoGlobale(): Promise<ContestoGlobale> {
  const [foto, ann, progetti, cartelle] = await Promise.all([
    // di tutto l'archivio servono i nomi e la calibrazione, non le immagini
    fotoLeggere(),
    db.annotazioni.toArray(),
    db.progetti.toArray(),
    db.cartelle.toArray()
  ]);
  const fotoDi = new Map(foto.map((f) => [f.id, f]));
  const annPerFoto = new Map<string, Annotazione[]>();
  for (const a of ann) {
    if (!annPerFoto.has(a.fotoId)) annPerFoto.set(a.fotoId, []);
    annPerFoto.get(a.fotoId)!.push(a);
  }
  const progettoDi = new Map(progetti.map((p) => [p.id, p]));
  const percorsoFoto = new Map<string, string[]>();
  for (const f of foto) {
    const p = progettoDi.get(f.progettoId);
    percorsoFoto.set(f.id, p ? percorsoDellaFoto(f, p, cartelle) : []);
  }

  const numeri = numeriProgetto(
    foto,
    (id) => annPerFoto.get(id) ?? [],
    (id) => percorsoFoto.get(id) ?? []
  );

  const progettoFoto = new Map(foto.map((f) => [f.id, f.progettoId]));
  const famiglia = chiaviFamiglia(
    ann.filter(eFormaEtichettabile).map((a) => ({ a, progettoId: progettoFoto.get(a.fotoId) ?? '' }))
  );
  const membriFamiglia = new Map<string, Annotazione[]>();
  for (const a of ann) {
    if (!eFormaEtichettabile(a)) continue;
    const k = famiglia.get(a.id) ?? famigliaDi(a);
    if (!membriFamiglia.has(k)) membriFamiglia.set(k, []);
    membriFamiglia.get(k)!.push(a);
  }
  const originaleFamiglia = new Map<string, { forma: Annotazione; foto: FotoLeggera }>();
  for (const [k, membri] of membriFamiglia) {
    const orig = membri.find((m) => !eCopiaEtichetta(m)) ?? membri[0];
    const f = fotoDi.get(orig.fotoId);
    if (f) originaleFamiglia.set(k, { forma: orig, foto: f });
  }
  return { numeri, percorsoFoto, originaleFamiglia, membriFamiglia, famiglia, progettoFoto };
}

/**
 * I membri di una famiglia che contano per la foto `fotoId`: quelli dello
 * stesso progetto, nella stessa cartella/sezione, fra le foto del documento.
 */
function membriVicini(ctx: ContestoGlobale, famKey: string, fotoId: string, percorso: string[]): Annotazione[] {
  const chiave = percorso.join('\u0000');
  const progetto = ctx.progettoFoto.get(fotoId);
  return (ctx.membriFamiglia.get(famKey) ?? []).filter(
    (m) =>
      ctx.progettoFoto.get(m.fotoId) === progetto &&
      (!ctx.incluse || ctx.incluse.has(m.fotoId)) &&
      (ctx.percorsoFoto.get(m.fotoId) ?? []).join('\u0000') === chiave
  );
}

/** codice locale (badge sulla foto, es. A1.2) di una forma nel contesto globale */
function codiceLocaleCtx(ctx: ContestoGlobale, a: Annotazione): string {
  return codiceLocaleForma(a, ctx.numeri);
}

/**
 * I teli di una forma ribaltata: stesso ordine di posa dall'altra parte.
 *
 * Specchiando l'elemento il primo telo diventa l'ultimo, e ognuno prende la
 * forma ribaltata. Gli indici si rinumerano, se no i codici a/b/c non
 * seguirebbero più il verso in cui si posa.
 */
function teliSpeculari(teli: PannelloTaglio[] | undefined): PannelloTaglio[] | undefined {
  if (!teli) return undefined;
  return teli
    .slice()
    .reverse()
    .map((t, i) => ({
      ...t,
      indice: i + 1,
      sagoma: t.sagoma ? speculaSagomaTaglio(t.sagoma) : undefined
    }));
}

/** elenco dei codici delle copie di una famiglia, fra quelle che contano qui */
function codiciCopie(ctx: ContestoGlobale, famKey: string, fotoId: string, percorso: string[]): string[] {
  return membriVicini(ctx, famKey, fotoId, percorso)
    .map((m) => ({ m, sub: ctx.numeri.get(m.id)?.sub ?? 0 }))
    .sort((x, y) => x.sub - y.sub)
    .map(({ m }) => codiceCompletoForma(percorso, codiceLocaleForma(m, ctx.numeri)));
}

/**
 * Immagini annotate (data URL) di tutte le foto di un progetto, pronte per il
 * PDF. Si calcolano una volta e si riusano per l'ANTEPRIMA: cambiando le opzioni
 * di impaginazione basta ricomporre il documento (veloce), senza ri-renderizzare.
 */
/** Lato delle immagini per la sola ANTEPRIMA: più piccolo = preparazione più
 *  veloce (la qualità piena resta nel PDF finale, che non usa questa cache). */
const LATO_ANTEPRIMA = 900;

/** le foto di un progetto che si possono stampare, in ordine: le danneggiate si saltano */
async function fotoLeggibili(progettoId: string): Promise<FotoLeggera[]> {
  return (await fotoLeggere(progettoId))
    .filter((f) => !f.danneggiata)
    .sort((a, b) => a.ordine - b.ordine);
}

/** disegna una foto con le sue quote: l'originale si legge adesso, e poi si lascia andare */
async function immagineAnnotata(
  fotoId: string,
  annotazioni: Annotazione[],
  ctx: ContestoGlobale,
  qualita: number,
  latoMax: number
): Promise<string> {
  const f = await db.foto.get(fotoId);
  if (!f) throw new Error('Una foto è stata eliminata mentre si preparava il documento: riprova.');
  const blob = await renderFotoAnnotata(f, annotazioni, 'image/jpeg', qualita, (a) => codiceLocaleCtx(ctx, a));
  return blobInDataUrlRidotto(blob, latoMax);
}

export async function preparaImmaginiProgetto(progettoId: string): Promise<Record<string, string>> {
  const fotoList = await fotoLeggibili(progettoId);
  const ctx = await caricaContestoGlobale();
  const out: Record<string, string> = {};
  for (const f of fotoList) {
    const ann = await db.annotazioni.where('fotoId').equals(f.id).toArray();
    out[`foto_${f.id}`] = await immagineAnnotata(f.id, ann, ctx, 0.85, LATO_ANTEPRIMA);
  }
  return out;
}

/** Come sopra, ma per tutte le foto dell'albero di una cartella (per l'anteprima) */
export async function preparaImmaginiCartella(cartellaId: string): Promise<Record<string, string>> {
  const [tutteCartelle, tuttiProgetti] = await Promise.all([db.cartelle.toArray(), db.progetti.toArray()]);
  const { madre } = alberatura(tutteCartelle);
  const ctx = await caricaContestoGlobale();
  const out: Record<string, string> = {};
  const visita = async (id: string) => {
    for (const p of tuttiProgetti.filter((x) => x.cartellaId === id)) {
      for (const f of await fotoLeggibili(p.id)) {
        const ann = await db.annotazioni.where('fotoId').equals(f.id).toArray();
        out[`foto_${f.id}`] = await immagineAnnotata(f.id, ann, ctx, 0.85, LATO_ANTEPRIMA);
      }
    }
    for (const c of tutteCartelle.filter((x) => madre(x.id) === id)) await visita(c.id);
  };
  await visita(cartellaId);
  return out;
}

export async function generaReportPdf(
  progetto: Progetto,
  avanzamento?: (msg: string) => void,
  opzioni: OpzioniReport = OPZIONI_REPORT_DEFAULT,
  immaginiCache?: Record<string, string>
): Promise<Blob> {
  avanzamento?.('Lettura dati…');
  const impostazioni = await leggiImpostazioni();
  const BLU = impostazioni.pdf.colore || '#1a4f8b';
  // le foto danneggiate (contenuto perso dal browser) non possono
  // comparire nel report: vengono saltate, il resto del PDF si genera
  const fotoList = (await fotoLeggibili(progetto.id)).filter(
    (f) => opzioni.fotoIds === null || opzioni.fotoIds.includes(f.id)
  );
  const annotazioniPerFoto = new Map<string, Annotazione[]>();
  for (const f of fotoList) {
    annotazioniPerFoto.set(f.id, await db.annotazioni.where('fotoId').equals(f.id).toArray());
  }
  // percorso di etichette (cartelle annidate + progetto) per i codici delle forme
  const cartelle = await db.cartelle.toArray();
  const percorso = percorsoEtichette(progetto, cartelle);
  // numerazione/misure coerenti su tutto l'archivio (richiami tra foto e cartelle)
  const ctx = await caricaContestoGlobale();
  ctx.incluse = new Set(fotoList.map((f) => f.id));

  const immagini: Record<string, string> = {};
  for (let i = 0; i < fotoList.length; i++) {
    const f = fotoList[i];
    const key = `foto_${f.id}`;
    if (immaginiCache && immaginiCache[key]) {
      immagini[key] = immaginiCache[key];
      continue;
    }
    avanzamento?.(`Preparazione immagine ${i + 1} di ${fotoList.length}…`);
    immagini[key] = await immagineAnnotata(f.id, annotazioniPerFoto.get(f.id) ?? [], ctx, 0.92, LATO_MAX_PDF);
  }

  avanzamento?.('Composizione del documento…');
  const prof = impostazioni.professionista;
  const righeProf = [prof.nome, prof.azienda, prof.indirizzo, prof.telefono, prof.email].filter(
    Boolean
  );

  const contenuto: Content[] = [];

  // --- Copertina ------------------------------------------------------------
  contenuto.push(
    { text: 'RELAZIONE DI SOPRALLUOGO', style: 'copertinaTipo', margin: [0, 120, 0, 8] },
    { text: progetto.nome, style: 'copertinaTitolo' },
    {
      text: [progetto.cliente && `Cliente: ${progetto.cliente}`, progetto.luogo && `Luogo: ${progetto.luogo}`]
        .filter(Boolean)
        .join('\n'),
      style: 'copertinaDati',
      margin: [0, 18, 0, 0]
    },
    { text: `Data: ${formattaData(Date.now())}`, style: 'copertinaDati', margin: [0, 6, 0, 0] },
    progetto.note
      ? { text: progetto.note, style: 'copertinaNote', margin: [0, 24, 0, 0] }
      : { text: '' },
    righeProf.length > 0
      ? {
          text: righeProf.join('\n'),
          style: 'copertinaProf',
          absolutePosition: { x: 40, y: 700 }
        }
      : { text: '' }
  );

  // --- Indice ---------------------------------------------------------------
  if (opzioni.includiIndice) {
    contenuto.push({
      toc: { title: { text: 'Indice', style: 'h1' } },
      pageBreak: 'before'
    } as Content);
  }

  // --- Una sezione per foto ---------------------------------------------------
  // raggruppa le foto per SEZIONE del progetto (piani), con un'intestazione
  const sezioni = [...(progetto.sezioni ?? [])].sort((a, b) => a.ordine - b.ordine);
  if (opzioni.fotoPerPagina >= 4) {
    // report fotografico a griglia (provino): niente tabella sotto le foto
    const gruppi = raggruppaPerSezione(fotoList, sezioni);
    gruppi.forEach((g, gi) => {
      if (g.titolo) contenuto.push({ text: g.titolo, style: 'h2', tocItem: true, pageBreak: 'before' } as Content);
      else if (gi === 0) contenuto.push({ text: 'Foto', style: 'h1', tocItem: true, pageBreak: 'before' } as Content);
      contenuto.push(...grigliaContatti(g.foto, opzioni, impostazioni.pdf));
    });
  } else {
  const rankSez = (f: FotoLeggera) => {
    const i = sezioni.findIndex((s) => s.id === f.sezioneId);
    return i < 0 ? 1e9 : i;
  };
  const dettagliDi = new Map<string, FotoLeggera[]>();
  for (const ph of fotoList) {
    if (ph.dettaglioDi) {
      const arr = dettagliDi.get(ph.dettaglioDi.fotoId) ?? [];
      arr.push(ph);
      dettagliDi.set(ph.dettaglioDi.fotoId, arr);
    }
  }
  for (const arr of dettagliDi.values()) {
    arr.sort(
      (a, b) =>
        confrontaEtichetta(a.dettaglioDi!.lettera, b.dettaglioDi!.lettera) || a.ordine - b.ordine
    );
  }
  const principali = fotoList.filter((ph) => !ph.dettaglioDi);
  principali.sort((a, b) => rankSez(a) - rankSez(b) || a.ordine - b.ordine);
  let sezPrec: string | null | undefined = ' ';
  let indice = 0;
  // blocco di una foto di dettaglio: titolo "Dettaglio X" in cima a una pagina
  const bloccoDettaglio = (dett: FotoLeggera) => {
    const annD = annotazioniPerFoto.get(dett.id) ?? [];
    const percD = ctx.percorsoFoto.get(dett.id) ?? percorso;
    const lettera = dett.dettaglioDi?.lettera ?? '';
    const nome =
      dett.didascalia && dett.didascalia !== `Dettaglio ${lettera}` ? ` · ${dett.didascalia}` : '';
    contenuto.push(
      ...sezioneFoto(dett, indice, annD, opzioni, impostazioni.pdf, ctx, percD, {
        style: 'h3',
        toc: false,
        etichetta: '',
        titolo: `Dettaglio ${lettera}${nome}`,
        nuovaPagina: true
      })
    );
  };
  principali.forEach((f) => {
    const annotazioni = annotazioniPerFoto.get(f.id) ?? [];
    const perc = ctx.percorsoFoto.get(f.id) ?? percorso;
    const sid = f.sezioneId && sezioni.some((s) => s.id === f.sezioneId) ? f.sezioneId : null;
    let titoloSez: string | undefined;
    if (sezioni.length > 0 && sid !== sezPrec) {
      const s = sezioni.find((x) => x.id === sid);
      titoloSez = s ? `${s.nome}${s.etichetta ? ` — ${s.etichetta}` : ''}` : 'Senza sezione';
    }
    sezPrec = sid;
    contenuto.push(
      ...sezioneFoto(f, indice, annotazioni, opzioni, impostazioni.pdf, ctx, perc, undefined, titoloSez)
    );
    indice++; // numerazione progressiva SOLO delle foto principali
    // foto di dettaglio collegate alle etichette di questa foto, subito dopo
    for (const dett of dettagliDi.get(f.id) ?? []) bloccoDettaglio(dett);
    });
    // dettagli ORFANI (foto principale assente dal report perché esclusa
    // dall'export selettivo, eliminata o non presente): stampati comunque in
    // coda, così nessuna foto di dettaglio sparisce silenziosamente
    const idPrincipali = new Set(principali.map((p) => p.id));
    for (const [mainId, lista] of dettagliDi) {
      if (idPrincipali.has(mainId)) continue;
      for (const dett of lista) bloccoDettaglio(dett);
    }
  }

  // ogni foto usa il proprio percorso (cartelle + progetto + sezione)
  const info: InfoFoto = (f) => ({ ctx, percorso: ctx.percorsoFoto.get(f.id) ?? percorso });

  // --- Tabella riassuntiva delle misure ---------------------------------------
  if (opzioni.includiRiepilogo) {
    contenuto.push(...tabellaRiassuntiva(fotoList, annotazioniPerFoto, info));
  }

  // --- Distinta di taglio (pezzi da produrre) ---------------------------------
  if (opzioni.includiDistinta) {
    contenuto.push(...distintaTaglio(fotoList, annotazioniPerFoto, info));
  }

  // --- Piano di taglio allegato ----------------------------------------------
  // le pagine del nesting entrano nello stesso documento: un file solo da
  // portare in cantiere e in laboratorio
  if (opzioni.pianoDiTaglio === 'allegato') {
    const taglio = await documentoTaglioProgetto(progetto);
    // le bobine delle porte le racconta il capitolo Porte, qui sotto
    if (taglio)
      contenuto.push(
        ...contenutoNesting(
          opzioni.includiPorte === false ? taglio : { ...taglio, porte: undefined }
        )
      );
  }

  // --- Porte: bobine e istruzioni di montaggio, alla fine ----------------------
  if (opzioni.includiPorte !== false) {
    try {
      const { porteDelReport } = await import('../utils/porteDocumento');
      const porte = await porteDelReport(progetto.id, avanzamento);
      if (porte) {
        // la foto del rilievo di ogni porta una volta sola: fra le foto del
        // report se c'è, altrimenti nelle sue istruzioni di montaggio
        const { collagePorteProgetto } = await import('../db/repository');
        const collage = await collagePorteProgetto(progetto.id);
        const daAllegare = collageDaAllegare(
          porte.porte.map((p) => p.porta.id),
          collage,
          new Set(fotoList.map((f) => f.id))
        );
        const fotoRilievo = new Map<string, string>();
        for (const [portaId, fotoId] of daAllegare) {
          const f = [...collage.values()].find((x) => x.id === fotoId);
          if (!f || fotoIllegibile(f)) continue;
          const ann = await db.annotazioni.where('fotoId').equals(f.id).toArray();
          const blob = await renderFotoAnnotata(f, ann, 'image/jpeg', 0.92, (a) => codiceLocaleCtx(ctx, a));
          fotoRilievo.set(portaId, await blobInDataUrlRidotto(blob, 2200));
        }
        contenuto.push(
          ...contenutoPorte(porte, { bobine: true, orizzontale: opzioni.orizzontale, fotoRilievo })
        );
      }
    } catch (e) {
      // senza il rilievo porta (o con un errore suo) il report si fa lo stesso
      console.error(e);
      contenuto.push({
        text: 'Porte: non è stato possibile preparare le istruzioni di montaggio.',
        style: 'dati',
        pageBreak: 'before'
      } as Content);
    }
  }

  const pieDiPagina = impostazioni.pdf.pieDiPagina.trim() || prof.azienda || prof.nome || '';
  const def = documentoReport({
    BLU,
    titoloInfo: `Report — ${progetto.nome}`,
    autore: prof.nome || 'Sopralluoghi',
    pieDiPagina,
    contenuto,
    immagini,
    orizzontale: opzioni.orizzontale
  });

  avanzamento?.('Generazione PDF…');
  return creaBlobPdf(def);
}

/** Stili e impalcatura comuni a tutti i report (singolo progetto o cartella) */
function documentoReport(args: {
  BLU: string;
  titoloInfo: string;
  autore: string;
  pieDiPagina: string;
  contenuto: Content[];
  immagini: Record<string, string>;
  orizzontale?: boolean;
}): TDocumentDefinitions {
  const { BLU } = args;
  return {
    pageSize: 'A4',
    pageOrientation: args.orizzontale ? 'landscape' : 'portrait',
    pageMargins: [40, 50, 40, 50],
    info: { title: args.titoloInfo, author: args.autore },
    footer: (pagina, totale) => ({
      columns: [
        { text: args.pieDiPagina, style: 'pie' },
        { text: `Pagina ${pagina} di ${totale}`, style: 'pie', alignment: 'right' }
      ],
      margin: [40, 16, 40, 0]
    }),
    content: args.contenuto,
    images: args.immagini,
    styles: {
      copertinaTipo: { fontSize: 13, color: GRIGIO, alignment: 'center', characterSpacing: 2 },
      copertinaTitolo: { fontSize: 30, bold: true, alignment: 'center', color: BLU },
      copertinaDati: { fontSize: 14, alignment: 'center', color: '#222222' },
      copertinaNote: { fontSize: 11, alignment: 'center', color: GRIGIO, italics: true },
      copertinaProf: { fontSize: 10, color: GRIGIO },
      h1: { fontSize: 20, bold: true, color: BLU, margin: [0, 0, 0, 12] },
      h2: { fontSize: 15, bold: true, color: BLU, margin: [0, 0, 0, 6] },
      h3: { fontSize: 12.5, bold: true, color: '#33424f', margin: [0, 0, 0, 4] },
      didascalia: { fontSize: 10, color: GRIGIO, italics: true, margin: [0, 4, 0, 10] },
      corpo: { fontSize: 11, lineHeight: 1.25, margin: [0, 4, 0, 10] },
      th: { fontSize: 9, bold: true, color: '#ffffff', fillColor: BLU },
      td: { fontSize: 10 },
      // usati dalle pagine del piano di taglio allegato in coda al report
      dati: { fontSize: 10, color: GRIGIO, lineHeight: 1.3 },
      sottotitolo: { fontSize: 10, color: GRIGIO },
      tdNum: { fontSize: 11, bold: true, color: GRIGIO_CHIARO, alignment: 'center' },
      tdForma: { fontSize: 11, bold: true, color: BLU_FORMA },
      pie: { fontSize: 9, color: GRIGIO }
    },
    defaultStyle: { fontSize: 11 }
  };
}

function creaBlobPdf(def: TDocumentDefinitions): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    try {
      pdfMake.createPdf(def).getBlob((blob) => resolve(blob));
    } catch (e) {
      reject(e instanceof Error ? e : new Error('Errore nella generazione del PDF.'));
    }
  });
}

/**
 * Report di una CARTELLA: struttura a capitoli che rispecchia l'albero delle
 * cartelle. La cartella scelta è il documento; le sue sottocartelle sono i
 * capitoli (1, 2…), le loro sottocartelle i sottocapitoli (1.1, 1.2…). Per
 * ogni cartella: nome = titolo, note = descrizione, foto dei progetti =
 * contenuto, misure = distinta inline. In coda riepilogo e distinta globali.
 */
export async function generaReportCartella(
  cartellaId: string,
  avanzamento?: (msg: string) => void,
  opzioni: OpzioniReport = OPZIONI_REPORT_DEFAULT,
  immaginiCache?: Record<string, string>
): Promise<Blob> {
  avanzamento?.('Lettura dati…');
  const impostazioni = await leggiImpostazioni();
  const BLU = impostazioni.pdf.colore || '#1a4f8b';
  const prof = impostazioni.professionista;

  const tutteCartelle = await db.cartelle.toArray();
  const tuttiProgetti = await db.progetti.toArray();
  const radice = tutteCartelle.find((c) => c.id === cartellaId);
  if (!radice) throw new Error('Cartella non trovata.');

  const { madre } = alberatura(tutteCartelle);
  const figlie = (id: string) =>
    tutteCartelle.filter((c) => madre(c.id) === id).sort((a, b) => a.nome.localeCompare(b.nome));
  const progettiIn = (id: string) =>
    tuttiProgetti.filter((p) => p.cartellaId === id).sort((a, b) => a.nome.localeCompare(b.nome));

  // numerazione/misure coerenti su tutto l'archivio (richiami tra cartelle)
  const ctx = await caricaContestoGlobale();

  const fotoPerProgetto = new Map<string, FotoLeggera[]>();
  const annotPerFoto = new Map<string, Annotazione[]>();
  const tutteFoto: FotoLeggera[] = [];

  const caricaProgetto = async (p: Progetto) => {
    const lista = await fotoLeggibili(p.id);
    fotoPerProgetto.set(p.id, lista);
    for (const f of lista) {
      annotPerFoto.set(f.id, await db.annotazioni.where('fotoId').equals(f.id).toArray());
      tutteFoto.push(f);
    }
  };
  const raccogli = async (id: string) => {
    for (const p of progettiIn(id)) await caricaProgetto(p);
    for (const c of figlie(id)) await raccogli(c.id);
  };
  await raccogli(radice.id);
  ctx.incluse = new Set(tutteFoto.map((f) => f.id));

  if (tutteFoto.length === 0) {
    throw new Error('La cartella non contiene foto da inserire nel report.');
  }

  const immagini: Record<string, string> = {};
  for (let i = 0; i < tutteFoto.length; i++) {
    const f = tutteFoto[i];
    const key = `foto_${f.id}`;
    if (immaginiCache && immaginiCache[key]) {
      immagini[key] = immaginiCache[key];
      continue;
    }
    avanzamento?.(`Preparazione immagine ${i + 1} di ${tutteFoto.length}…`);
    immagini[key] = await immagineAnnotata(f.id, annotPerFoto.get(f.id) ?? [], ctx, 0.92, LATO_MAX_PDF);
  }

  avanzamento?.('Composizione del documento…');
  let indiceFoto = 0;

  // foto di tutti i progetti DIRETTI di una cartella (contenuto della sezione)
  const fotoDiretteDi = (folder: Cartella): Content[] => {
    const out: Content[] = [];
    for (const p of progettiIn(folder.id)) {
      const lista = fotoPerProgetto.get(p.id) ?? [];
      if (lista.length === 0) continue;
      out.push({ text: p.nome, style: 'h3', margin: [0, 8, 0, 4] });
      if (p.note.trim()) out.push({ text: p.note.trim(), style: 'corpo', italics: true });
      // foto raggruppate per sezione del progetto, con una riga d'intestazione
      const sezioni = [...(p.sezioni ?? [])].sort((a, b) => a.ordine - b.ordine);
      if (opzioni.fotoPerPagina >= 4) {
        // report fotografico a griglia: niente tabella sotto le foto
        for (const g of raggruppaPerSezione(lista, sezioni)) {
          if (g.titolo) out.push({ text: g.titolo, style: 'corpo', bold: true, margin: [0, 6, 0, 2] } as Content);
          out.push(...grigliaContatti(g.foto, opzioni, impostazioni.pdf));
        }
        continue;
      }
      const rankSez = (f: FotoLeggera) => {
        const i = sezioni.findIndex((s) => s.id === f.sezioneId);
        return i < 0 ? 1e9 : i;
      };
      // foto di dettaglio raggruppate per principale (come nel report di progetto)
      const dettagliDi = new Map<string, FotoLeggera[]>();
      for (const ph of lista) {
        if (ph.dettaglioDi) {
          const arr = dettagliDi.get(ph.dettaglioDi.fotoId) ?? [];
          arr.push(ph);
          dettagliDi.set(ph.dettaglioDi.fotoId, arr);
        }
      }
      for (const arr of dettagliDi.values()) {
        arr.sort(
          (a, b) =>
            confrontaEtichetta(a.dettaglioDi!.lettera, b.dettaglioDi!.lettera) || a.ordine - b.ordine
        );
      }
      const bloccoDett = (dett: FotoLeggera) => {
        const lettera = dett.dettaglioDi?.lettera ?? '';
        const nome =
          dett.didascalia && dett.didascalia !== `Dettaglio ${lettera}`
            ? ` · ${dett.didascalia}`
            : '';
        out.push(
          ...sezioneFoto(
            dett,
            indiceFoto,
            annotPerFoto.get(dett.id) ?? [],
            opzioni,
            impostazioni.pdf,
            ctx,
            ctx.percorsoFoto.get(dett.id) ?? [],
            { style: 'h3', toc: false, etichetta: '', titolo: `Dettaglio ${lettera}${nome}`, nuovaPagina: true }
          )
        );
      };
      const principali = lista.filter((ph) => !ph.dettaglioDi);
      const ordinata = [...principali].sort((a, b) => rankSez(a) - rankSez(b) || a.ordine - b.ordine);
      let sezPrec: string | null | undefined = ' ';
      for (const f of ordinata) {
        const sid = f.sezioneId && sezioni.some((s) => s.id === f.sezioneId) ? f.sezioneId : null;
        if (sezioni.length > 0 && sid !== sezPrec) {
          const s = sezioni.find((x) => x.id === sid);
          out.push({
            text: s ? `${s.nome}${s.etichetta ? ` — ${s.etichetta}` : ''}` : 'Senza sezione',
            style: 'corpo',
            bold: true,
            margin: [0, 6, 0, 2]
          });
        }
        sezPrec = sid;
        out.push(
          ...sezioneFoto(f, indiceFoto++, annotPerFoto.get(f.id) ?? [], opzioni, impostazioni.pdf, ctx, ctx.percorsoFoto.get(f.id) ?? [], {
            style: 'h3',
            toc: false,
            etichetta: ''
          })
        );
        for (const dett of dettagliDi.get(f.id) ?? []) bloccoDett(dett);
      }
      // dettagli orfani (principale non presente): stampati comunque in coda
      const idPr = new Set(principali.map((p) => p.id));
      for (const [mid, l] of dettagliDi) {
        if (idPr.has(mid)) continue;
        for (const dett of l) bloccoDett(dett);
      }
    }
    return out;
  };

  // capitolo ricorsivo: depth 0 = capitolo (h1), 1 = sottocapitolo (h2), ≥2 = h3
  const sezioneCartella = (folder: Cartella, numero: string, depth: number): Content[] => {
    const stile = depth === 0 ? 'h1' : depth === 1 ? 'h2' : 'h3';
    const prefisso = depth === 0 ? `Capitolo ${numero} — ` : `${numero} — `;
    const out: Content[] = [
      {
        text: `${prefisso}${folder.nome}`,
        style: stile,
        tocItem: depth <= 1,
        ...(depth === 0 ? { pageBreak: 'before' } : { margin: [0, 14, 0, 4] })
      } as Content
    ];
    if (folder.note?.trim()) out.push({ text: folder.note.trim(), style: 'corpo', italics: true });
    out.push(...fotoDiretteDi(folder));
    figlie(folder.id).forEach((c, i) => out.push(...sezioneCartella(c, `${numero}.${i + 1}`, depth + 1)));
    return out;
  };

  const contenuto: Content[] = [];
  const righeProf = [prof.nome, prof.azienda, prof.indirizzo, prof.telefono, prof.email].filter(Boolean);
  contenuto.push(
    { text: 'RELAZIONE DI SOPRALLUOGO', style: 'copertinaTipo', margin: [0, 120, 0, 8] },
    { text: radice.nome, style: 'copertinaTitolo' },
    { text: `Data: ${formattaData(Date.now())}`, style: 'copertinaDati', margin: [0, 18, 0, 0] },
    radice.note?.trim()
      ? { text: radice.note.trim(), style: 'copertinaNote', margin: [0, 24, 0, 0] }
      : { text: '' },
    righeProf.length > 0
      ? { text: righeProf.join('\n'), style: 'copertinaProf', absolutePosition: { x: 40, y: 700 } }
      : { text: '' }
  );
  if (opzioni.includiIndice) {
    contenuto.push({ toc: { title: { text: 'Indice', style: 'h1' } }, pageBreak: 'before' } as Content);
  }

  // i progetti direttamente nella cartella radice fanno da introduzione;
  // le sottocartelle diventano i capitoli numerati
  const introRadice = fotoDiretteDi(radice);
  if (introRadice.length > 0) {
    contenuto.push({ text: radice.nome, style: 'h1', tocItem: true, pageBreak: 'before' } as Content);
    if (radice.note?.trim()) contenuto.push({ text: radice.note.trim(), style: 'corpo', italics: true });
    contenuto.push(...introRadice);
  }
  figlie(radice.id).forEach((c, i) => contenuto.push(...sezioneCartella(c, String(i + 1), 0)));

  const info: InfoFoto = (f) => ({ ctx, percorso: ctx.percorsoFoto.get(f.id) ?? [] });
  if (opzioni.includiRiepilogo) {
    contenuto.push(...tabellaRiassuntiva(tutteFoto, annotPerFoto, info));
  }
  if (opzioni.includiDistinta) {
    contenuto.push(...distintaTaglio(tutteFoto, annotPerFoto, info));
  }

  const pieDiPagina = impostazioni.pdf.pieDiPagina.trim() || prof.azienda || prof.nome || '';
  const def = documentoReport({
    BLU,
    titoloInfo: `Report — ${radice.nome}`,
    autore: prof.nome || 'Sopralluoghi',
    pieDiPagina,
    contenuto,
    immagini,
    orizzontale: opzioni.orizzontale
  });
  avanzamento?.('Generazione PDF…');
  return creaBlobPdf(def);
}

interface RigaMisura {
  /** codice strutturato della forma (es. "P1.A1"); assente per le quote lineari */
  codice?: string;
  /** nome della forma/quota (es. "Rettangolo 1", "Cerchio", "Lineare orizz.") */
  forma: string;
  /** misure reali rilevate (es. "b 200 · h 100 cm") */
  reale: string;
  /** misure per il taglio (con abbondanze), se presenti */
  taglio?: string;
  /** dettaglio abbondanze: dove e quanto (es. "h: +2 sopra, +1 sotto") */
  abbondanze?: string;
  /** perimetro reale (ed eventualmente abbondato) */
  perimetro?: string;
  /** angoli ai vertici (solo triangolo): es. "α 60° · β 60° · γ 60°" */
  angoli?: string;
  /** superficie in m² */
  area?: string;
  /** true se l'area è un calcolo esatto; false se è una stima dai pixel */
  areaAffidabile?: boolean;
  /** superficie numerica in m² (per i totali della distinta di taglio) */
  areaM2?: number;
  /** true se è un PEZZO da produrre (poligono, elemento, cerchio): entra
   *  nella distinta di taglio. Le quote lineari e gli angoli no. */
  pezzo?: boolean;
  /** elementi RIPETUTI: quantità totale di copie uguali (>1) della famiglia */
  quantita?: number;
  /** codici delle copie collegate (es. ["A1.1","A1.2",…]) */
  collegati?: string[];
  /** copia richiamata: codice della misura ORIGINALE da cui deriva (es. "A1") */
  derivaDa?: string;
  /**
   * Ingombro DI TAGLIO in millimetri (abbondanze comprese): il rettangolo da
   * cui ricavare il pezzo, più — quando le quote la descrivono — la SAGOMA
   * vera, che il nesting usa per incastrare i pezzi invece di affiancare gli
   * ingombri. Nel PDF non si stampa: lì contano le misure vere della forma.
   */
  taglioMm?: { larghezza: number; altezza: number; sagoma?: SagomaTaglio; stimato?: boolean };
  /**
   * TELI di una forma pannellizzata, in millimetri di taglio. Quando ci sono,
   * nella distinta vanno loro e non la forma intera: è quello che si taglia.
   */
  pannelli?: PannelloTaglio[];
  /** il materiale della forma (preset del lavoro): il piano di taglio la mette lì */
  materialeId?: string;
  /** i teli scritti per esteso: «4 teli · A1.a 137 · A1.b 137 … (sormonto 2)» */
  teli?: string;
  stato: StatoMisura;
}

/** il sormonto con cui sono state calcolate le misure dei teli, non quello scritto */
function sormontoDi(a: Annotazione): number {
  return pannelliDellaForma(a)?.pann.sormonto ?? 0;
}

/**
 * I teli di una forma pannellizzata, scritti per il report.
 *
 * Nel PDF la riga resta una — la parete è una — ma sotto la misura di taglio
 * compare l'elenco dei teli con il loro codice: è quello che si porta in
 * laboratorio e si scrive sul rotolo prima di tagliarlo.
 */
function testoTeli(
  pannelli: PannelloTaglio[] | undefined,
  codice: string | undefined,
  sormonto: number,
  unita: Quota['unita']
): string | undefined {
  if (!pannelli || pannelli.length < 2) return undefined;
  const misura = (v: number) => formattaNumero(daMillimetri(v, unita), unita);
  const elenco = pannelli
    .map(
      (t) =>
        `${codice ? codicePannello(codice, t.indice - 1) : `${t.indice}`} ${misura(t.larghezza)}×${misura(t.altezza)}`
    )
    .join(' · ');
  return `${pannelli.length} teli · ${elenco} ${unita} · sormonto ${formattaNumero(sormonto, unita)} ${unita}`;
}

/** Converte un'area da (unità lineari)² a m² */
function areaLineareInM2(area: number, unita: Quota['unita']): number {
  const mmPerUnita = inMillimetri(1, unita);
  return (area * mmPerUnita * mmPerUnita) / 1_000_000;
}

/** Testo della superficie in m² (più decimali per le aree piccole) */
function formattaArea(a: AreaReale): string {
  const v = a.m2;
  const txt = v >= 1 ? v.toFixed(2) : v >= 0.01 ? v.toFixed(3) : v.toFixed(4);
  return `${txt.replace('.', ',')} m²`;
}

/** descrizione "dove e quanto" delle abbondanze ai due estremi di un segmento */
function dettaglioAbb(
  simbolo: string,
  abbInizio: number | undefined,
  abbFine: number | undefined,
  p1: Punto,
  p2: Punto
): string {
  const [vA, vB] = versiSegmento(p1, p2);
  const parti = [
    abbInizio ? `+${formattaNumero(abbInizio)} ${vA}` : '',
    abbFine ? `+${formattaNumero(abbFine)} ${vB}` : ''
  ].filter(Boolean);
  return parti.length ? `${simbolo}: ${parti.join(', ')}` : '';
}

/** Misure (lati, taglio, perimetro, angoli, area) di un poligono, dalla forma
 *  ORIGINALE: condivise da tutte le istanze della famiglia (fonte unica). */
function dettaglioPoligono(formaMis: QuotaPoligono, fotoMis: FotoLeggera): Partial<RigaMisura> {
  const n = (v: number | null) => (v === null ? '?' : formattaNumero(v, formaMis.unita));
  const simboli = simboliPoligono(formaMis);
  const segs = segmentiPoligono(formaMis);
  const out: Partial<RigaMisura> = {
    forma: nomeFormaPoligono(formaMis),
    reale: `${segs.map((s, i) => `${simboli[i]} ${n(s.valore)}`).join(' · ')} ${formaMis.unita}`
  };
  // il taglio riguarda solo i LATI: le diagonali non si tagliano
  const nVert = formaMis.punti.length;
  const lati = segs.map((s, i) => ({ s, i })).filter(({ s }) => segmentoELato(s, nVert));
  /**
   * SI GUARDANO TUTTE E TRE le abbondanze, non solo quella sulla misura.
   * Un lato spostato in fuori allunga i suoi vicini esattamente come
   * un'abbondanza scritta sulla loro quota, e il foglio che va in cantiere
   * deve dire la stessa misura che taglia la macchina: la calcola
   * `tagliDelleQuote`, dallo stesso contorno che va nella distinta.
   */
  const tagli = tagliDelleQuote(formaMis, fotoMis);
  const abbTot = lati.reduce(
    (acc, { s }) => acc + Math.max(abbondanzaTotale(s), abbondanzaDelLato(formaMis, s)),
    0
  );
  // UN ROMBO non ha lati quotati, ha le diagonali: l'abbondanza attorno lo
  // ingrandisce, e il foglio deve dire le diagonali che si tagliano davvero
  const giroRombo = nVert === 4 && lati.length === 0 ? Math.max(0, formaMis.abbPerimetro ?? 0) : 0;
  if (giroRombo > 0 && segs.length === 2 && segs.every((s) => (s.valore ?? 0) > 0)) {
    const d = diagonaliRomboTaglio(formaMis, segs.map((s) => s.valore! + abbondanzaTotale(s)));
    out.taglio = `${d.map((v, i) => `${simboli[i]} ${n(v)}`).join(' · ')} ${formaMis.unita}`;
    out.abbondanze = `+${n(giroRombo)} tutt'intorno`;
  }
  if (abbTot > 0) {
    out.taglio = `${lati
      .map(({ i }) => `${simboli[i]} ${n(tagli[i])}`)
      .join(' · ')} ${formaMis.unita}`;
    const giro = formaMis.abbPerimetro ?? 0;
    const voci: string[] = [];
    if (giro > 0) voci.push(`+${n(giro)} tutt'intorno`);
    for (const { s, i } of lati) {
      const parti: string[] = [];
      const suo = s.abbLato;
      // il lato che non segue il giro lo si dice, anche quando va a filo
      if (suo !== undefined && suo !== giro) {
        parti.push(suo > 0 ? `+${n(suo)} in fuori` : 'a filo');
      }
      const sulla = dettaglioAbb(
        '',
        s.abbInizio,
        s.abbFine,
        formaMis.punti[s.da],
        formaMis.punti[s.a]
      );
      if (sulla) parti.push(sulla.replace(/^:\s*/, ''));
      if (parti.length) voci.push(`${simboli[i]}: ${parti.join(', ')}`);
    }
    // chi rifà la somma a mente deve sapere perché non torna
    if (contornoTaglioQuad(formaMis)) voci.push('(misure al bordo del pezzo: i lati obliqui continuano)');
    out.abbondanze = voci.join('   ');
  }
  // l'ingombro di taglio segue la stessa fonte della misura: l'originale
  out.taglioMm = ingombroTaglio(formaMis, fotoMis) ?? undefined;
  out.pannelli = pannelliTaglio(formaMis, fotoMis) ?? undefined;
  // l'elenco dei teli lo scrive chi conosce il codice della riga: vedi
  // righeMisureFoto, che chiama testoTeli sui due rami
  const perimetro = perimetroReale(formaMis);
  if (perimetro !== null) out.perimetro = `perim. ${n(perimetro)} ${formaMis.unita}`;
  const angoli = angoliTriangolo(formaMis);
  if (angoli) {
    const lett = ['α', 'β', 'γ'];
    out.angoli = angoli.map((g, i) => `${lett[i]} ${formattaNumero(g)}°`).join(' · ');
  }
  const area = areaReale(formaMis, fotoMis);
  if (area) {
    out.area = formattaArea(area);
    out.areaAffidabile = area.affidabile;
    out.areaM2 = area.m2;
  }
  return out;
}

/**
 * Tutte le misure di una foto in forma STRUTTURATA.
 * - `modo` 'perFoto': una riga per OGNI istanza presente nella foto (le copie
 *   richiamate compaiono sotto la foto dove sono state usate, con il rimando
 *   alla misura originale);
 * - `modo` 'aggregato' (default): la famiglia compare UNA volta per cartella,
 *   con quantità e sotto-elenco — per riepilogo generale e distinta di taglio.
 */
function righeMisureFoto(
  annotazioni: Annotazione[],
  foto: FotoLeggera,
  ctx: ContestoGlobale,
  percorso: string[] = [],
  modo: 'perFoto' | 'aggregato' = 'aggregato'
): RigaMisura[] {
  const numeri = ctx.numeri;
  // codice strutturato completo di una forma (percorso cartelle + etich.+numero)
  const codiceForma = (a: Annotazione): string =>
    codiceCompletoForma(percorso, codiceLocaleForma(a, numeri));
  const righe: RigaMisura[] = [];
  /** il materiale della forma che sta scrivendo righe (di una copia: quello dell'originale) */
  let materiale: string | undefined;
  const metti = (r: RigaMisura) => righe.push(materiale ? { ...r, materialeId: materiale } : r);
  for (const a of [...annotazioni].sort((x, y) => x.zIndex - y.zIndex)) {
    materiale =
      a.tipo === 'quotaPoligono'
        ? (ctx.originaleFamiglia.get(ctx.famiglia.get(a.id) ?? famigliaDi(a))?.forma.materialeId ?? a.materialeId)
        : a.materialeId;
    // Le misure lineari semplici (quota) restano disegnate sulla foto ma non
    // vengono mai trascritte nel PDF come voci separate (scelta di progetto).
    if (a.tipo === 'quota') continue;
    if (a.tipo === 'quotaAngolo') {
      metti({
        forma: a.nota ? `Angolo (${a.nota})` : 'Angolo',
        reale: a.valore === null ? '—' : `${formattaNumero(a.valore)}°`,
        stato: a.stato
      });
    } else if (a.tipo === 'quotaRaggio') {
      const diam = a.modo === 'diametro' ? a.valore : a.valore === null ? null : a.valore * 2;
      const ragg = a.modo === 'diametro' ? (a.valore === null ? null : a.valore / 2) : a.valore;
      const f = (v: number | null) => (v === null ? '?' : formattaNumero(v, a.unita));
      const circ = diam === null ? null : Math.round(Math.PI * diam * 10) / 10;
      const margine = a.margine ?? 0;
      const riga: RigaMisura = {
        forma: a.nota ? `Cerchio (${a.nota})` : 'Cerchio',
        reale: `D ${f(diam)} · r ${f(ragg)} ${a.unita}`,
        perimetro: circ === null ? undefined : `circonf. ${f(circ)} ${a.unita}`,
        stato: a.stato
      };
      if (margine > 0 && diam !== null) {
        riga.taglio = `D ${f(diam + 2 * margine)} ${a.unita}`;
        riga.abbondanze = `+${f(margine)} tutt'intorno`;
      }
      // area del cerchio = π r² dalla misura reale
      riga.pezzo = true;
      riga.taglioMm = ingombroTaglio(a, foto) ?? undefined;
      if (ragg !== null) {
        const m2 = areaLineareInM2(Math.PI * ragg * ragg, a.unita);
        riga.area = formattaArea({ m2, affidabile: true, metodo: 'rettangolo' });
        riga.areaAffidabile = true;
        riga.areaM2 = m2;
      }
      metti(riga);
    } else if (a.tipo === 'quotaRett') {
      const m = misureElemento(a);
      const n = (v: number | null) => (v === null ? '?' : formattaNumero(v, a.unita));
      const nome =
        m.forma === 'rettangolo' ? 'Rettangolo' : m.forma === 'trapezio' ? 'Trapezio' : 'Quadrilatero';
      let reale: string;
      if (m.forma === 'rettangolo') reale = `b ${n(m.baseSup)} · h ${n(m.latoSx)} ${a.unita}`;
      else if (m.forma === 'trapezio')
        reale = `B ${n(m.baseSup)} · b ${n(m.baseInf)} · h ${n(m.latoSx)} ${a.unita}`;
      else reale = `${n(m.baseSup)} · ${n(m.latoDx)} · ${n(m.baseInf)} · ${n(m.latoSx)} ${a.unita}`;
      const rigaR: RigaMisura = { codice: codiceForma(a), forma: nome, reale, stato: a.stato, pezzo: true };
      // la quota elemento non ha quote per lato: l'unica abbondanza che può
      // avere è quella perimetrale, e si scrive come quella del cerchio
      const giroR = a.abbPerimetro ?? 0;
      if (giroR > 0) {
        const piu = (v: number | null) => (v === null ? '?' : n(v + 2 * giroR));
        rigaR.taglio =
          m.forma === 'rettangolo'
            ? `b ${piu(m.baseSup)} · h ${piu(m.latoSx)} ${a.unita}`
            : m.forma === 'trapezio'
              ? `B ${piu(m.baseSup)} · b ${piu(m.baseInf)} · h ${piu(m.latoSx)} ${a.unita}`
              : `${piu(m.baseSup)} · ${piu(m.latoDx)} · ${piu(m.baseInf)} · ${piu(m.latoSx)} ${a.unita}`;
        rigaR.abbondanze = `+${n(giroR)} tutt'intorno`;
      }
      rigaR.taglioMm = ingombroTaglio(a, foto) ?? undefined;
      rigaR.pannelli = pannelliTaglio(a, foto) ?? undefined;
      rigaR.teli = testoTeli(rigaR.pannelli, rigaR.codice, sormontoDi(a), a.unita);
      const areaR = areaElemento(a, foto);
      if (areaR) {
        rigaR.area = formattaArea(areaR);
        rigaR.areaAffidabile = areaR.affidabile;
        rigaR.areaM2 = areaR.m2;
      }
      metti(rigaR);
    } else if (a.tipo === 'quotaPoligono') {
      const infoFam = numeri.get(a.id);
      // la MISURA è sempre quella dell'ORIGINALE della famiglia (fonte unica)
      const famKey = ctx.famiglia.get(a.id) ?? famigliaDi(a);
      const orig = ctx.originaleFamiglia.get(famKey);
      const formaMis = orig && orig.forma.tipo === 'quotaPoligono' ? orig.forma : a;
      const fotoMis = orig?.foto ?? foto;
      const base = infoFam ? codiceBase(infoFam.etichettaFoto, infoFam.numero) : '';
      const det = dettaglioPoligono(formaMis, fotoMis);
      if (modo === 'perFoto') {
        // una riga per OGNI istanza presente in QUESTA foto, nella sua posizione
        // reale. Le copie richiamate indicano la misura originale da cui derivano.
        const riga: RigaMisura = {
          ...det,
          forma: det.forma ?? '',
          reale: det.reale ?? '',
          codice: codiceForma(a),
          stato: formaMis.stato,
          pezzo: true
        };
        riga.teli = testoTeli(riga.pannelli, riga.codice, sormontoDi(formaMis), formaMis.unita);
        if (eCopiaEtichetta(a) && infoFam) riga.derivaDa = codiceCompletoForma(percorso, base);
        metti(riga);
      } else {
        /**
         * AGGREGATO: la famiglia compare una sola volta per cartella — ma le
         * copie SPECULARI fanno riga a sé.
         *
         * Due finestre sotto falda affacciate hanno le stesse misure e forme
         * ribaltate: sommarle in una riga sola vorrebbe dire tagliarne due
         * uguali, e in cantiere una delle due non entra. Si divide quindi la
         * famiglia in dritte e speculari, e scrive la riga il primo membro di
         * ciascun gruppo.
         */
        const inCartella = membriVicini(ctx, famKey, a.fotoId, percorso);
        const subDi = (m: Annotazione) => ctx.numeri.get(m.id)?.sub ?? 1;
        const gruppo = inCartella
          .filter((m) => eSpeculare(m) === eSpeculare(a))
          .sort((x, y) => subDi(x) - subDi(y) || x.id.localeCompare(y.id));
        if (gruppo.length > 0 && gruppo[0].id !== a.id) continue;
        const specchiata = eSpeculare(a);
        const riga: RigaMisura = {
          ...det,
          forma: det.forma ?? '',
          reale: det.reale ?? '',
          codice: codiceForma(a),
          stato: formaMis.stato,
          pezzo: true
        };
        if (specchiata) {
          // stesse misure, forma ribaltata: è un pezzo diverso da tagliare
          riga.taglioMm = det.taglioMm && {
            ...det.taglioMm,
            sagoma: det.taglioMm.sagoma
              ? speculaSagomaTaglio(det.taglioMm.sagoma)
              : undefined
          };
          riga.pannelli = teliSpeculari(det.pannelli);
        }
        if (gruppo.length > 1) {
          riga.quantita = gruppo.length; // copie di questo verso in cartella
          if (!specchiata) {
            riga.codice = codiceCompletoForma(percorso, base); // "A1" senza sotto-indice
            riga.collegati = codiciCopie(ctx, famKey, a.fotoId, percorso).filter(
              (c) => !c.endsWith(SEGNO_SPECULARE)
            );
          }
        }
        riga.teli = testoTeli(riga.pannelli, riga.codice, sormontoDi(formaMis), formaMis.unita);
        metti(riga);
      }
    } else if (a.tipo === 'quotaTecnica') {
      // entrano nel riepilogo solo le quote tecniche strutturate
      // (partePerimetro=true); le altre restano disegnate sulla foto
      const r = rigaMisuraTecnica(a);
      if (r) metti({ forma: r.forma, reale: r.reale, stato: r.stato });
    } else if (a.tipo === 'forma') {
      // le forme con la spunta "nel PDF" entrano nel riepilogo (con le
      // dimensioni reali se la foto è calibrata)
      const r = rigaMisuraForma(a, foto);
      if (r) metti({ forma: r.forma, reale: r.reale, stato: r.stato });
    }
  }
  return righe;
}

/**
 * Cella "codice": la misura originale come riferimento principale e, sotto, il
 * sotto-elenco dei codici delle copie collegate (A1 → A1.1, A1.2, A1.3…).
 */
function cellaCodice(m: RigaMisura, fallback: string): Content {
  const base = m.codice ?? fallback;
  // `noWrap` impedisce che il codice vada a capo (es. "P2.A5.1"): la colonna
  // "Cod." è a larghezza automatica, quindi si allarga quanto basta.
  if (!m.collegati || m.collegati.length <= 1) {
    return { text: base, style: m.codice ? 'tdForma' : 'tdNum', noWrap: true };
  }
  return {
    stack: [
      { text: base, style: 'tdForma', noWrap: true },
      ...m.collegati.map(
        (c) =>
          ({
            text: `• ${c}`,
            fontSize: 8.5,
            color: GRIGIO,
            noWrap: true,
            margin: [6, 1, 0, 0]
          }) as Content
      )
    ]
  };
}

/** Cella "stato" del riepilogo: pallino colorato + etichetta */
function cellaStato(stato: StatoMisura): Content {
  const reale = stato === 'reale';
  return {
    text: reale ? '● Reale' : '◐ Stimata',
    color: reale ? ROSSO_REALE : ARANCIO_STIMATA,
    bold: true,
    fontSize: 9
  };
}

// --- Celle della tabella per-foto (dati distribuiti su più colonne) ---------

/** Colonna "Elemento": nome + eventuale rimando alla misura originale */
function cellaElemento(m: RigaMisura): Content {
  const linee: Content[] = [{ text: m.forma, style: 'tdForma' }];
  if (m.derivaDa) {
    linee.push({
      text: [
        { text: 'copia di ', color: GRIGIO_CHIARO, fontSize: 8 },
        { text: m.derivaDa, color: BLU_FORMA, bold: true, fontSize: 8.5 }
      ],
      margin: [0, 1, 0, 0]
    });
  }
  if (m.quantita && m.quantita > 1) {
    linee.push({ text: `${m.quantita} elementi uguali`, color: BLU_FORMA, bold: true, fontSize: 8.5, margin: [0, 1, 0, 0] });
  }
  return { stack: linee };
}

/** Colonna "Misure": misura reale + perimetro + angoli */
function cellaReale(m: RigaMisura): Content {
  const linee: Content[] = [{ text: m.reale, bold: true, fontSize: 10, color: '#1a1a1a' }];
  if (m.angoli) linee.push({ text: m.angoli, color: GRIGIO, fontSize: 8.5, margin: [0, 1, 0, 0] });
  if (m.perimetro) linee.push({ text: m.perimetro, color: GRIGIO, fontSize: 8.5, italics: true });
  return { stack: linee };
}

/** Colonna "Taglio": misura di taglio + dettaglio abbondanze */
function cellaTaglio(m: RigaMisura): Content {
  if (!m.taglio && !m.abbondanze && !m.teli) return { text: '—', color: GRIGIO_CHIARO, fontSize: 9 };
  const linee: Content[] = [];
  if (m.taglio) linee.push({ text: m.taglio, color: VERDE_TAGLIO, bold: true, fontSize: 9.5 });
  if (m.abbondanze) linee.push({ text: m.abbondanze, color: GRIGIO, fontSize: 8, margin: [0, 1, 0, 0] });
  if (m.teli) linee.push({ text: m.teli, color: VERDE_TAGLIO, fontSize: 8, margin: [0, 1, 0, 0] });
  return { stack: linee };
}

/** Colonna "Superficie": area in m² (con nota "stima" se prospettiva non corretta) */
function cellaSuperficie(m: RigaMisura): Content {
  if (!m.area) return { text: '—', color: GRIGIO_CHIARO, fontSize: 9, alignment: 'right' };
  const stima = m.areaAffidabile === false;
  const linee: Content[] = [
    { text: m.area, color: stima ? ARANCIO_STIMATA : BLU_FORMA, bold: true, fontSize: 9.5, alignment: 'right' }
  ];
  if (stima) linee.push({ text: 'stima', color: ARANCIO_STIMATA, fontSize: 7.5, italics: true, alignment: 'right' });
  return { stack: linee };
}

/** Raggruppa le foto per SEZIONE del progetto, in ordine, con il titolo pronto */
function raggruppaPerSezione(
  fotoList: FotoLeggera[],
  sezioni: { id: string; nome: string; etichetta?: string; ordine: number }[]
): { titolo?: string; foto: FotoLeggera[] }[] {
  const ordinate = [...sezioni].sort((a, b) => a.ordine - b.ordine);
  const rank = (f: FotoLeggera) => {
    const i = ordinate.findIndex((s) => s.id === f.sezioneId);
    return i < 0 ? 1e9 : i;
  };
  const ordinata = [...fotoList].sort((a, b) => rank(a) - rank(b) || a.ordine - b.ordine);
  const gruppi: { sid: string | null; titolo?: string; foto: FotoLeggera[] }[] = [];
  for (const f of ordinata) {
    const sid = f.sezioneId && ordinate.some((s) => s.id === f.sezioneId) ? f.sezioneId : null;
    let cur = gruppi[gruppi.length - 1];
    if (!cur || cur.sid !== sid) {
      const s = ordinate.find((x) => x.id === sid);
      cur = {
        sid,
        titolo:
          ordinate.length > 0 ? (s ? `${s.nome}${s.etichetta ? ` — ${s.etichetta}` : ''}` : 'Senza sezione') : undefined,
        foto: []
      };
      gruppi.push(cur);
    }
    cur.foto.push(f);
  }
  return gruppi.map(({ titolo, foto }) => ({ titolo, foto }));
}

/**
 * "Report fotografico" a griglia (provino): più foto per pagina (4 o 6),
 * eventualmente in orizzontale, con piccola didascalia. Niente tabella misure
 * sotto le foto (le misure restano nel riepilogo/distinta finali).
 */
function grigliaContatti(
  fotoSezione: FotoLeggera[],
  opzioni: OpzioniReport,
  pdfImp: { mostraDataScatto: boolean }
): Content[] {
  const orizz = !!opzioni.orizzontale;
  const cols = orizz ? (opzioni.fotoPerPagina >= 6 ? 3 : 2) : 2;
  const rows = Math.max(1, Math.ceil(opzioni.fotoPerPagina / cols));
  // spazio utile della pagina (A4 meno margini, intestazioni e piè di pagina)
  const usableW = orizz ? 752 : 515;
  const usableH = orizz ? 455 : 690;
  const captionH = pdfImp.mostraDataScatto ? 26 : 14;
  const cellW = usableW / cols;
  // altezza dell'immagine così che `rows` righe stiano in una pagina
  const imgH = Math.max(64, Math.floor(usableH / rows) - captionH - 10);

  // griglia come TABELLA senza bordi: pdfmake dispone le righe e va a capo
  // pagina da solo → una vera griglia (non una sola riga)
  const body: Content[][] = [];
  for (let i = 0; i < fotoSezione.length; i += cols) {
    const gruppo = fotoSezione.slice(i, i + cols);
    const celle: Content[] = gruppo.map((f) => ({
      stack: [
        { image: `foto_${f.id}`, fit: [cellW - 12, imgH], alignment: 'center' },
        { text: f.didascalia || ' ', style: 'didascalia', alignment: 'center', margin: [0, 3, 0, 0] },
        ...(pdfImp.mostraDataScatto
          ? [{ text: formattaData(f.dataScatto), fontSize: 8, color: GRIGIO, alignment: 'center' } as Content]
          : [])
      ],
      margin: [2, 4, 2, 6]
    }));
    while (celle.length < cols) celle.push({ text: '' });
    body.push(celle);
  }
  if (body.length === 0) return [];
  return [
    {
      table: { widths: Array(cols).fill('*'), dontBreakRows: true, body },
      layout: 'noBorders',
      margin: [0, 6, 0, 0]
    } as Content
  ];
}

function sezioneFoto(
  f: FotoLeggera,
  indice: number,
  annotazioni: Annotazione[],
  opzioni: OpzioniReport,
  pdfImp: { mostraGeotag: boolean; mostraDataScatto: boolean },
  ctx: ContestoGlobale,
  percorso: string[],
  /** stile del titolo della foto e voce indice: nel report di cartella le foto
   *  sono "contenuto" dei capitoli, quindi titolo più piccolo e fuori indice */
  titoloFoto: {
    style: string;
    toc: boolean;
    etichetta: string;
    /** titolo completo, se va costruito a parte (es. foto di dettaglio) */
    titolo?: string;
    /** forza l'inizio del blocco in cima a una nuova pagina */
    nuovaPagina?: boolean;
  } = {
    style: 'h2',
    toc: true,
    etichetta: `${indice + 1}. `
  },
  /** intestazione di sezione (es. "Piano 1 — P1") da mostrare sopra questa foto:
   *  presente solo sulla PRIMA foto di ogni sezione del progetto */
  sezioneTitolo?: string
): Content[] {
  const titolo = titoloFoto.titolo ?? `${titoloFoto.etichetta}${f.didascalia || `Foto ${indice + 1}`}`;
  // sotto la foto: SOLO gli elementi realmente presenti in questa foto (le copie
  // richiamate compaiono qui, non sotto la foto della misura originale)
  const misure = righeMisureFoto(annotazioni, f, ctx, percorso, 'perFoto');
  const callouts = annotazioni.filter((a) => a.tipo === 'callout');
  const catene = calcolaCatene(annotazioni);
  // layout compatto: due foto per pagina, immagine più bassa
  const altezzaFoto = opzioni.fotoPerPagina === 2 ? 290 : 540;
  const interrompi = opzioni.fotoPerPagina === 2 ? indice % 2 === 0 : true;

  const out: Content[] = [];
  // intestazione di sezione: porta lei l'interruzione di pagina, così resta
  // attaccata alla sua prima foto (niente titolo orfano in fondo alla pagina)
  if (sezioneTitolo) {
    out.push({
      text: sezioneTitolo,
      style: 'h2',
      tocItem: true,
      ...(interrompi ? { pageBreak: 'before' } : { margin: [0, 16, 0, 2] })
    } as Content);
  }

  // BLOCCO INDIVISIBILE: titolo + note + foto + dati restano sulla stessa pagina.
  // - le NOTE della foto stanno sotto il titolo (sopra l'immagine);
  // - i DATI (data di scatto) stanno sotto la foto, allineati a destra (no GPS).
  const blocco: Content[] = [
    {
      text: titolo,
      style: titoloFoto.style,
      tocItem: titoloFoto.toc,
      margin: [0, sezioneTitolo ? 2 : 4, 0, 4]
    } as Content
  ];
  if (opzioni.includiNoteDato && f.noteDato.trim()) {
    blocco.push({ text: f.noteDato.trim(), style: 'corpo', margin: [0, 0, 0, 8] });
  }
  blocco.push({ image: `foto_${f.id}`, fit: [515, altezzaFoto], alignment: 'center' });
  if (pdfImp.mostraDataScatto) {
    blocco.push({
      text: `Scattata il ${formattaDataOra(f.dataScatto)}`,
      style: 'didascalia',
      alignment: 'right',
      margin: [0, 4, 0, 0]
    });
  }
  out.push({
    stack: blocco,
    unbreakable: true,
    ...((titoloFoto.nuovaPagina || interrompi) && !sezioneTitolo ? { pageBreak: 'before' } : {})
  } as Content);

  // Legenda: trascritta come elenco separato (lettera = descrizione), PRIMA
  // delle forme. Sulla foto restano disegnate solo le etichette.
  const legenda = vociLegenda(annotazioni);
  if (legenda.length > 0) {
    out.push({ text: 'Legenda', style: 'th', margin: [0, 10, 0, 3] } as Content);
    out.push({
      table: {
        headerRows: 1,
        dontBreakRows: true,
        widths: ['auto', '*', 'auto'],
        body: [
          [
            { text: 'Cod.', style: 'th' },
            { text: 'Descrizione', style: 'th' },
            { text: 'Q.tà', style: 'th', alignment: 'center' }
          ],
          ...legenda.map((v) => [
            { text: v.lettera, style: 'td', bold: true, alignment: 'center', noWrap: true },
            { text: v.descrizione || '—', style: 'td' },
            { text: String(v.quantita), style: 'td', alignment: 'center', noWrap: true }
          ])
        ]
      },
      layout: righeRiepilogo,
      margin: [0, 0, 0, 4]
    } as Content);
  }

  if (opzioni.includiTabellaMisure && misure.length > 0) {
    const corpoTabella = misure.map((m, i) => [
      cellaCodice(m, String(i + 1)),
      cellaElemento(m),
      cellaReale(m),
      cellaTaglio(m),
      cellaSuperficie(m),
      cellaStato(m.stato)
    ]);
    out.push({
      table: {
        headerRows: 1,
        dontBreakRows: true,
        widths: ['auto', 'auto', '*', 'auto', 'auto', 'auto'],
        body: [
          [
            { text: 'Cod.', style: 'th' },
            { text: 'Elemento', style: 'th' },
            { text: 'Misure', style: 'th' },
            { text: 'Taglio', style: 'th' },
            { text: 'Superficie', style: 'th' },
            { text: 'Stato', style: 'th' }
          ],
          ...corpoTabella
        ]
      },
      layout: righeRiepilogo,
      margin: [0, 10, 0, 4]
    });
  }

  if (opzioni.includiTabellaMisure) {
    for (const c of catene) {
      const sommaU = sommaCatenaInUnita(c);
      if (sommaU !== null) {
        out.push({
          text: `Catena di ${c.quote.length} quote — totale: ${formattaNumero(sommaU, c.unita)} ${c.unita}${
            c.completa ? '' : ' (parziale: alcune quote sono senza valore)'
          }`,
          style: 'corpo',
          bold: true
        });
      }
    }
  }

  if (callouts.length > 0) {
    out.push({
      text: `Dettagli ingranditi: ${callouts
        .map((c) => (c.tipo === 'callout' ? c.etichetta : ''))
        .filter(Boolean)
        .join(', ')}`,
      style: 'didascalia'
    });
  }

  return out;
}

/** per ogni foto: il contesto di numerazione e il percorso di etichette */
type InfoFoto = (f: FotoLeggera) => { ctx: ContestoGlobale; percorso: string[] };

function tabellaRiassuntiva(
  fotoList: FotoLeggera[],
  annotazioniPerFoto: Map<string, Annotazione[]>,
  info: InfoFoto
): Content[] {
  const righe: Content[][] = [];
  fotoList.forEach((f, indice) => {
    const { ctx, percorso } = info(f);
    const misure = righeMisureFoto(annotazioniPerFoto.get(f.id) ?? [], f, ctx, percorso);
    misure.forEach((m, i) => {
      righe.push([
        cellaCodice(m, `${indice + 1}.${i + 1}`),
        { text: f.didascalia || `Foto ${indice + 1}`, fontSize: 8.5, color: GRIGIO_CHIARO },
        cellaElemento(m),
        cellaReale(m),
        cellaTaglio(m),
        cellaSuperficie(m),
        cellaStato(m.stato)
      ]);
    });
    for (const c of calcolaCatene(annotazioniPerFoto.get(f.id) ?? [])) {
      const sommaU = sommaCatenaInUnita(c);
      if (sommaU !== null) {
        righe.push([
          { text: '', style: 'tdNum' },
          { text: f.didascalia || `Foto ${indice + 1}`, fontSize: 8.5, color: GRIGIO_CHIARO },
          { text: `Catena (${c.quote.length})`, style: 'tdForma', italics: true },
          {
            text: `${formattaNumero(sommaU, c.unita)} ${c.unita}${c.completa ? '' : ' (parziale)'}`,
            bold: true,
            fontSize: 10
          },
          { text: '' },
          { text: '' },
          { text: '' }
        ]);
      }
    }
  });

  // --- Riepilogo delle LEGENDE: tutte le etichette del report, aggregate per
  // lettera+descrizione (la stessa lettera con descrizioni diverse in foto
  // diverse resta su righe distinte), con le foto in cui compaiono.
  const legende: Array<{ lettera: string; descrizione: string; quantita: number; foto: string[] }> =
    [];
  fotoList.forEach((f, indice) => {
    const nomeFoto = f.didascalia || `Foto ${indice + 1}`;
    for (const v of vociLegenda(annotazioniPerFoto.get(f.id) ?? [])) {
      const gia = legende.find(
        (x) => x.lettera === v.lettera && x.descrizione === (v.descrizione || '')
      );
      if (gia) {
        gia.quantita += v.quantita;
        if (!gia.foto.includes(nomeFoto)) gia.foto.push(nomeFoto);
      } else {
        legende.push({
          lettera: v.lettera,
          descrizione: v.descrizione || '',
          quantita: v.quantita,
          foto: [nomeFoto]
        });
      }
    }
  });
  legende.sort((a, b) => confrontaEtichetta(a.lettera, b.lettera));

  if (righe.length === 0 && legende.length === 0) return [];
  const out: Content[] = [];
  if (righe.length > 0) {
    out.push(
      {
        text: 'Riepilogo delle misure',
        style: 'h1',
        tocItem: true,
        pageBreak: 'before'
      } as Content,
      {
        table: {
          headerRows: 1,
          dontBreakRows: true,
          widths: ['auto', 'auto', 'auto', '*', 'auto', 'auto', 'auto'],
          body: [
            [
              { text: 'Cod.', style: 'th' },
              { text: 'Foto', style: 'th' },
              { text: 'Elemento', style: 'th' },
              { text: 'Misure', style: 'th' },
              { text: 'Taglio', style: 'th' },
              { text: 'Superficie', style: 'th' },
              { text: 'Stato', style: 'th' }
            ],
            ...righe
          ]
        },
        layout: righeRiepilogo
      }
    );
  }
  if (legende.length > 0) {
    out.push(
      {
        text: 'Riepilogo delle legende',
        style: righe.length > 0 ? 'h2' : 'h1',
        tocItem: true,
        // senza tabella misure la sezione apre comunque la pagina del riepilogo
        ...(righe.length > 0 ? { margin: [0, 14, 0, 4] } : { pageBreak: 'before' })
      } as Content,
      {
        table: {
          headerRows: 1,
          dontBreakRows: true,
          widths: ['auto', '*', 'auto', 'auto'],
          body: [
            [
              { text: 'Cod.', style: 'th' },
              { text: 'Descrizione', style: 'th' },
              { text: 'Q.tà', style: 'th', alignment: 'center' },
              { text: 'Foto', style: 'th' }
            ],
            ...legende.map((v) => [
              { text: v.lettera, style: 'td', bold: true, alignment: 'center', noWrap: true },
              { text: v.descrizione || '—', style: 'td' },
              { text: String(v.quantita), style: 'td', alignment: 'center', noWrap: true },
              { text: v.foto.join(', '), fontSize: 8.5, color: GRIGIO_CHIARO }
            ])
          ]
        },
        layout: righeRiepilogo
      } as Content
    );
  }
  return out;
}

/**
 * Distinta di taglio: elenco di TUTTI i pezzi da produrre (poligoni, elementi,
 * cerchi) con la misura reale, la misura DI TAGLIO (reale + abbondanze) e la
 * superficie. In coda i totali: numero pezzi e superficie complessiva.
 */
function distintaTaglio(
  fotoList: FotoLeggera[],
  annotazioniPerFoto: Map<string, Annotazione[]>,
  info: InfoFoto
): Content[] {
  const righe: Content[][] = [];
  let nPezzi = 0;
  let areaTot = 0;
  let areaCompleta = true; // false se a qualche pezzo manca l'area

  fotoList.forEach((f) => {
    const { ctx, percorso } = info(f);
    const misure = righeMisureFoto(annotazioniPerFoto.get(f.id) ?? [], f, ctx, percorso).filter(
      (m) => m.pezzo
    );
    misure.forEach((m) => {
      const qta = m.quantita && m.quantita > 1 ? m.quantita : 1;
      // una parete divisa in quattro teli sono quattro pezzi da tagliare
      nPezzi += qta * Math.max(1, m.pannelli?.length ?? 1);
      if (m.areaM2 !== undefined) areaTot += m.areaM2 * qta;
      else areaCompleta = false;
      righe.push([
        cellaCodice(m, ''),
        {
          stack: [
            { text: m.forma, style: 'tdForma' },
            ...(qta > 1
              ? [{ text: `${qta} elementi uguali`, fontSize: 8.5, color: BLU_FORMA, bold: true } as Content]
              : [])
          ]
        },
        { text: m.reale, fontSize: 9.5, color: '#1a1a1a' },
        {
          stack: [
            {
              // misura di taglio: con abbondanze se presenti, altrimenti = reale
              text: m.taglio ?? m.reale,
              bold: true,
              fontSize: 10,
              color: m.taglio ? VERDE_TAGLIO : '#1a1a1a'
            },
            // i teli si tagliano uno per uno: qui ci sono le loro misure
            ...(m.teli
              ? [{ text: m.teli, fontSize: 8, color: VERDE_TAGLIO, margin: [0, 1, 0, 0] } as Content]
              : [])
          ]
        },
        { text: m.abbondanze ?? '—', fontSize: 8.5, color: GRIGIO },
        {
          text: !m.area
            ? '—'
            : qta > 1 && m.areaM2 !== undefined
              ? `${m.area} ×${qta} = ${formattaArea({ m2: m.areaM2 * qta, affidabile: m.areaAffidabile !== false, metodo: 'piano' })}${m.areaAffidabile === false ? ' (stima)' : ''}`
              : m.areaAffidabile === false
                ? `${m.area} (stima)`
                : m.area,
          fontSize: 9,
          color: m.areaAffidabile === false ? ARANCIO_STIMATA : BLU_FORMA,
          alignment: 'right'
        }
      ]);
    });
  });

  if (righe.length === 0) return [];

  // riga totali
  righe.push([
    { text: '', style: 'tdNum' },
    { text: `${nPezzi} pezzi`, bold: true, fontSize: 10, color: BLU_FORMA },
    { text: '', style: 'td' },
    { text: '', style: 'td' },
    { text: 'Superficie totale', fontSize: 9, color: GRIGIO, alignment: 'right' },
    {
      text: areaTot > 0 ? `${formattaArea({ m2: areaTot, affidabile: true, metodo: 'piano' })}${areaCompleta ? '' : ' +'}` : '—',
      bold: true,
      fontSize: 10.5,
      color: BLU_FORMA,
      alignment: 'right'
    }
  ]);

  return [
    {
      text: 'Distinta di taglio',
      style: 'h1',
      tocItem: true,
      pageBreak: 'before'
    } as Content,
    {
      text: 'Pezzi da produrre con la misura di taglio (misura reale + abbondanze). Le superfici "stima" non correggono la prospettiva: calibra un piano per averle esatte.',
      style: 'corpo',
      color: GRIGIO
    },
    {
      table: {
        headerRows: 1,
        dontBreakRows: true,
        widths: ['auto', 'auto', '*', '*', 'auto', 'auto'],
        body: [
          [
            { text: 'Codice', style: 'th' },
            { text: 'Pezzo', style: 'th' },
            { text: 'Misura reale', style: 'th' },
            { text: 'Misura di taglio', style: 'th' },
            { text: 'Abbondanze', style: 'th' },
            { text: 'Superficie', style: 'th' }
          ],
          ...righe
        ]
      },
      layout: righeRiepilogo
    }
  ];
}


/** Converte il blob in dataURL JPEG ridimensionato per contenere il peso del PDF */
async function blobInDataUrlRidotto(blob: Blob, latoMax: number): Promise<string> {
  const img = await caricaImmagine(blob);
  const fattore = Math.min(1, latoMax / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.naturalWidth * fattore));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * fattore));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas non disponibile.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.82);
}

// ---------------------------------------------------------------------------
// DAL SOPRALLUOGO AL PIANO DI TAGLIO
// ---------------------------------------------------------------------------

/**
 * I pezzi di un progetto, ricavati con LO STESSO MOTORE della distinta di
 * taglio del PDF.
 *
 * Passare di qui, invece di leggere le annotazioni una per una, porta con sé
 * tutto quello che il report sa già fare:
 * - le forme riconosciute per quello che sono (triangolo, rettangolo,
 *   trapezio, rombo, esagono…) invece di un generico «poligono»;
 * - il codice della forma (es. «A1», «P2.3»), che lega il pezzo alla foto;
 * - le FAMIGLIE di copie: una forma richiamata più volte compare una volta
 *   sola, con la quantità giusta, invece di sparire o moltiplicarsi;
 * - le misure DI TAGLIO, abbondanze comprese, prese dall'originale della
 *   famiglia, che è la fonte unica della misura.
 */
export async function pezziDaProgetto(progettoId: string): Promise<PezzoDaMisura[]> {
  const progetto = await db.progetti.get(progettoId);
  if (!progetto) return [];
  const foto = (await fotoLeggere(progettoId)).sort((a, b) => a.ordine - b.ordine);
  if (foto.length === 0) return [];
  const cartelle = await db.cartelle.toArray();
  const percorsoBase = percorsoEtichette(progetto, cartelle);
  const ctx = await caricaContestoGlobale();

  const pezzi: PezzoDaMisura[] = [];
  for (const f of foto) {
    const annotazioni = await db.annotazioni.where('fotoId').equals(f.id).toArray();
    const percorso = ctx.percorsoFoto.get(f.id) ?? percorsoBase;
    for (const r of righeMisureFoto(annotazioni, f, ctx, percorso)) {
      if (!r.pezzo || !r.taglioMm) continue;
      const quantita = Math.max(1, Math.round(r.quantita ?? 1));
      // stesso identificativo del report: prima il codice, poi la forma,
      // come nelle due colonne della distinta di taglio
      const nome = [r.codice, r.forma, r.taglioMm.stimato ? '≈' : ''].filter(Boolean).join(' ');
      // una forma divisa in teli entra nel piano di taglio come i suoi teli:
      // la parete intera non starebbe in nessuna bobina
      if (r.pannelli && r.pannelli.length > 1) {
        for (const t of r.pannelli) {
          pezzi.push({
            nome: r.codice
              ? [codicePannello(r.codice, t.indice - 1), r.forma].filter(Boolean).join(' ')
              : codicePannello(nome, t.indice - 1),
            larghezza: t.larghezza,
            altezza: t.altezza,
            quantita,
            conAbbondanze: !!r.abbondanze,
            ...(r.materialeId ? { materialeId: r.materialeId } : {}),
            // il telo di una falda è un trapezio: senza la sua sagoma il
            // nesting lo impaginerebbe — e lo taglierebbe — come il
            // rettangolo che lo contiene
            sagoma: t.sagoma
          });
        }
        continue;
      }
      pezzi.push({
        nome,
        larghezza: r.taglioMm.larghezza,
        altezza: r.taglioMm.altezza,
        quantita,
        conAbbondanze: !!r.abbondanze,
        sagoma: r.taglioMm.sagoma,
        ...(r.taglioMm.stimato ? { stimato: true } : {}),
        ...(r.materialeId ? { materialeId: r.materialeId } : {})
      });
    }
  }
  return pezzi;
}

/**
 * Il piano di taglio da allegare al report di un sopralluogo.
 *
 * Se dal sopralluogo è già nato un piano salvato, si usa quello — ha i
 * materiali e le abbondanze scelti a mano. Altrimenti se ne compone uno al
 * volo dalle misure quotate, così il report è completo comunque.
 */
export async function documentoTaglioProgetto(
  progetto: Progetto
): Promise<DocumentoNesting | null> {
  const salvato = await nestingDiProgetto(progetto.id);
  if (salvato) {
    const doc = migraDocumento(salvato.documento);
    if (doc) return { ...doc, nome: salvato.nome };
  }
  const pezzi = raggruppaPezzi(await pezziDaProgetto(progetto.id));
  if (pezzi.length === 0) return null;
  // un'essenza per materiale del preset, ognuna col suo supporto
  const materiali = essenzeDaPezzi(pezzi, progetto.preset, {
    materiale: (i) => `m${i + 1}`,
    pezzo: (i) => `p${i + 1}`
  });
  const nome = `Taglio — ${progetto.nome}`;
  return { versione: 2, nome, attivo: materiali[0].id, materiali };
}
