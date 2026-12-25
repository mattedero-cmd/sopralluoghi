/**
 * ZIP SCRITTI E LETTI UN FILE ALLA VOLTA.
 *
 * Il backup di qualche centinaio di foto pesa mezzo giga. La libreria che si
 * usava lo teneva in memoria tutto intero, più volte: tutte le foto, tutto il
 * pacchetto, e in lettura di nuovo tutto. Un telefono a quel punto chiude
 * l'app — cioè proprio il backup, e il ripristino sul telefono nuovo, non
 * riuscivano a chi ne aveva più bisogno.
 *
 * Qui ogni file si aggiunge e si lascia andare (il pacchetto lo tiene il
 * browser, fuori dalla memoria della pagina), e in lettura si apre solo
 * l'indice: i file si prendono uno per uno. Niente compressione: sono JPEG e
 * PDF, già compressi.
 */

const FIRMA_FILE = 0x04034b50;
const FIRMA_INDICE = 0x02014b50;
const FIRMA_FINE = 0x06054b50;
/** nomi in UTF-8 */
const BANDIERA_UTF8 = 0x0800;

let tabella: Uint32Array | null = null;

export function crc32(byte: Uint8Array): number {
  if (!tabella) {
    tabella = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      tabella[n] = c >>> 0;
    }
  }
  const t = tabella;
  let c = 0xffffffff;
  for (let i = 0; i < byte.length; i++) c = t[(c ^ byte[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export class ScrittoreZip {
  private pezzi: Blob[] = [];
  private indice: Blob[] = [];
  private lunghezzaIndice = 0;
  private posizione = 0;
  private nomi = new Set<string>();
  private readonly quando = (() => {
    const d = new Date();
    return {
      ora: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
      data: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
    };
  })();

  /** Aggiunge un file. Due con lo stesso nome restano tutti e due: «foto (2).jpg». */
  async aggiungi(nome: string, dati: string | ArrayBuffer | Blob): Promise<void> {
    const byte =
      typeof dati === 'string'
        ? new TextEncoder().encode(dati)
        : new Uint8Array(dati instanceof Blob ? await dati.arrayBuffer() : dati);
    let libero = nome;
    for (let n = 2; this.nomi.has(libero); n++) libero = nome.replace(/(\.[^./]*)?$/, ` (${n})$1`);
    this.nomi.add(libero);
    const etichetta = new TextEncoder().encode(libero);
    const comune = (v: DataView, da: number) => {
      v.setUint16(da, 20, true); // versione per estrarre
      v.setUint16(da + 2, BANDIERA_UTF8, true);
      v.setUint16(da + 4, 0, true); // senza compressione
      v.setUint16(da + 6, this.quando.ora, true);
      v.setUint16(da + 8, this.quando.data, true);
      v.setUint32(da + 10, crc, true);
      v.setUint32(da + 14, byte.length, true);
      v.setUint32(da + 18, byte.length, true);
      v.setUint16(da + 22, etichetta.length, true);
    };
    const crc = crc32(byte);

    const testa = new DataView(new ArrayBuffer(30));
    testa.setUint32(0, FIRMA_FILE, true);
    comune(testa, 4);

    const voce = new DataView(new ArrayBuffer(46));
    voce.setUint32(0, FIRMA_INDICE, true);
    voce.setUint16(4, 20, true);
    comune(voce, 6);
    voce.setUint32(42, this.posizione, true);

    this.pezzi.push(new Blob([testa, etichetta, byte]));
    this.indice.push(new Blob([voce, etichetta]));
    this.posizione += 30 + etichetta.length + byte.length;
    this.lunghezzaIndice += 46 + etichetta.length;
    // oltre i 4 GB o i 65.535 file questo formato mente sulle posizioni: meglio
    // fermarsi che consegnare un pacchetto che non si apre
    if (this.posizione > 0xffffffff || this.indice.length > 0xfffe) {
      throw new Error('Il pacchetto supera i 4 GB: dividilo, una cartella alla volta.');
    }
  }

  chiudi(): Blob {
    const fine = new DataView(new ArrayBuffer(22));
    fine.setUint32(0, FIRMA_FINE, true);
    fine.setUint16(8, this.indice.length, true);
    fine.setUint16(10, this.indice.length, true);
    fine.setUint32(12, this.lunghezzaIndice, true);
    fine.setUint32(16, this.posizione, true);
    return new Blob([...this.pezzi, ...this.indice, fine], { type: 'application/zip' });
  }
}

export interface LettoreZip {
  ha(nome: string): boolean;
  /** il contenuto di un file, o null se non c'è */
  leggi(nome: string): Promise<ArrayBuffer | null>;
  testo(nome: string): Promise<string | null>;
}

interface Voce {
  posizione: number;
  lunghezza: number;
}

/**
 * Apre uno ZIP leggendone solo l'indice. Quelli che non ha scritto quest'app
 * (compressi: il backup spacchettato e rifatto al computer) li apre la libreria
 * di prima, tutti interi. Se non è uno ZIP, solleva.
 */
export async function apriZip(file: Blob): Promise<LettoreZip> {
  const voci = await indiceDi(file);
  const lettore = voci ? lettoreDiretto(file, voci) : await lettoreIntero(file);
  return {
    ...lettore,
    async testo(nome) {
      const dati = await lettore.leggi(nome);
      return dati && new TextDecoder().decode(dati);
    }
  };
}

function lettoreDiretto(file: Blob, voci: Map<string, Voce>): Omit<LettoreZip, 'testo'> {
  return {
    ha: (nome) => voci.has(nome),
    async leggi(nome) {
      const v = voci.get(nome);
      if (!v) return null;
      const testa = new DataView(await file.slice(v.posizione, v.posizione + 30).arrayBuffer());
      if (testa.byteLength < 30 || testa.getUint32(0, true) !== FIRMA_FILE) {
        throw new Error(`Il file «${nome}» del pacchetto non è leggibile.`);
      }
      const da = v.posizione + 30 + testa.getUint16(26, true) + testa.getUint16(28, true);
      const dati = await file.slice(da, da + v.lunghezza).arrayBuffer();
      if (dati.byteLength !== v.lunghezza) throw new Error(`Il file «${nome}» del pacchetto è incompleto.`);
      return dati;
    }
  };
}

async function lettoreIntero(file: Blob): Promise<Omit<LettoreZip, 'testo'>> {
  const zip = await (await import('jszip')).default.loadAsync(await file.arrayBuffer());
  return {
    ha: (nome) => !!zip.file(nome),
    leggi: async (nome) => (await zip.file(nome)?.async('arraybuffer')) ?? null
  };
}

/** dove sta ogni file; null = non è uno ZIP di quelli semplici, senza compressione */
async function indiceDi(file: Blob): Promise<Map<string, Voce> | null> {
  // l'indice si trova dalla fine: 22 byte, più un commento che può esserci
  const coda = new DataView(await file.slice(Math.max(0, file.size - 65_557)).arrayBuffer());
  let fine = coda.byteLength - 22;
  while (fine >= 0 && coda.getUint32(fine, true) !== FIRMA_FINE) fine--;
  if (fine < 0) return null;
  const quante = coda.getUint16(fine + 10, true);
  const lunghezza = coda.getUint32(fine + 12, true);
  const da = coda.getUint32(fine + 16, true);
  if (quante === 0xffff || da === 0xffffffff) return null; // zip64
  const v = new DataView(await file.slice(da, da + lunghezza).arrayBuffer());
  const voci = new Map<string, Voce>();
  let i = 0;
  for (let n = 0; n < quante; n++) {
    if (i + 46 > v.byteLength || v.getUint32(i, true) !== FIRMA_INDICE) return null;
    if (v.getUint16(i + 10, true) !== 0) return null; // compresso
    const lNome = v.getUint16(i + 28, true);
    const nome = new TextDecoder().decode(new Uint8Array(v.buffer, i + 46, lNome));
    voci.set(nome, { posizione: v.getUint32(i + 42, true), lunghezza: v.getUint32(i + 20, true) });
    i += 46 + lNome + v.getUint16(i + 30, true) + v.getUint16(i + 32, true);
  }
  return voci;
}
