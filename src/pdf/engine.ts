import pdfMake from 'pdfmake/build/pdfmake';
import type { TDocumentDefinitions } from 'pdfmake/interfaces';
import pdfFonts from 'pdfmake/build/vfs_fonts';

// vfs_fonts esporta direttamente la mappa dei font; alcune versioni
// la annidano in pdfMake.vfs: si gestiscono entrambe le forme.
const vfs =
  (pdfFonts as unknown as { pdfMake?: { vfs?: Record<string, string> } }).pdfMake?.vfs ??
  (pdfFonts as unknown as Record<string, string>);
pdfMake.vfs = vfs;

/**
 * Il PDF finito, o il motivo per cui non è riuscito.
 *
 * Con `getBlob()` pdfmake compone il documento dentro una promessa sua: con
 * un'immagine guasta, o la memoria del telefono finita, l'errore si perdeva e
 * si restava su «Preparazione…» per sempre. Con `getStream()` lo compone
 * subito, e l'errore arriva qui.
 */
export function creaBlobPdf(def: TDocumentDefinitions): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    const guasto = (e: unknown) => {
      console.error('PDF non riuscito', e);
      reject(new Error('Il PDF non è riuscito: di solito manca memoria. Chiudi le altre app, oppure scegli meno foto, e riprova.'));
    };
    try {
      const pezzi: Uint8Array[] = [];
      const doc = pdfMake.createPdf(def).getStream();
      doc.on('data', (p: Uint8Array) => pezzi.push(p));
      doc.on('end', () => resolve(new Blob(pezzi, { type: 'application/pdf' })));
      doc.on('error', guasto);
      doc.end();
    } catch (e) {
      guasto(e);
    }
  });
}

export const COLORI_PDF = {
  grigio: '#555555',
  blu: '#1a4f8b',
  rossoReale: '#c0392b',
  arancioStimata: '#b9770e'
};
