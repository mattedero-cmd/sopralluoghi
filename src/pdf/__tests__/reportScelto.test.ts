import 'fake-indexeddb/auto';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { TDocumentDefinitions } from 'pdfmake/interfaces';

/** il documento così com'è un attimo prima di diventare PDF */
let documento: TDocumentDefinitions | null = null;
vi.mock('../engine', () => ({
  pdfMake: {
    createPdf: (def: TDocumentDefinitions) => ({
      getBlob: (fatto: (b: Blob) => void) => {
        documento = def;
        fatto(new Blob(['pdf']));
      }
    })
  }
}));

import { db } from '../../db/db';
import type { Annotazione, Cartella, Foto, Progetto } from '../../db/types';
import { generaReportCartella, generaReportPdf, OPZIONI_REPORT_DEFAULT, type OpzioniReport } from '../report';

/**
 * IL FOGLIO CHE SI PORTA IN LABORATORIO.
 *
 * Scegliendo solo alcune foto, la distinta deve contare i pezzi di quelle
 * foto: una misura ripetuta cinque volte in tutto il lavoro, due delle quali
 * nelle foto scelte, sono due pezzi — e se l'originale sta su una foto non
 * scelta, i suoi due pezzi ci sono lo stesso.
 */

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const progetto = { id: 'p1', cartellaId: 'c1', nome: 'Uno', cliente: '', luogo: '', stato: 'in_corso', note: '', sezioni: [], creatoIl: 1, modificatoIl: 1 } as unknown as Progetto;
const foto = (id: string, ordine: number) =>
  ({ id, progettoId: 'p1', ordine, origine: new ArrayBuffer(8), origineTipo: 'image/jpeg', miniatura: new ArrayBuffer(8), miniaturaTipo: 'image/jpeg', larghezzaPx: 1200, altezzaPx: 900, dataScatto: 1, geotag: null, didascalia: '', noteDato: '', scala: null, piano: null }) as unknown as Foto;
let z = 0;
const forma = (id: string, fotoId: string, punti: number[][], extra: object) =>
  ({
    id, fotoId, tipo: 'quotaPoligono', zIndex: ++z, creatoIl: 1000 + z, stato: 'reale', etichetta: '', unita: 'cm',
    stile: { colore: '#fc0', spessore: 3, dimensioneTesto: 28 }, punti: punti.map(([x, y]) => ({ x, y })), ...extra
  }) as unknown as Annotazione;
const RETT = [[100, 100], [300, 100], [300, 500], [100, 500]];
const copia = (id: string, fotoId: string) => forma(id, fotoId, RETT, { soloEtichetta: true, gruppoQuota: 'a1' });

/** ogni riga di ogni tabella, come testo */
function righe(nodo: unknown, dentro: string[][] = []): string[][] {
  const testo = (n: unknown): string =>
    n == null ? '' : typeof n === 'string' || typeof n === 'number' ? String(n)
      : Array.isArray(n) ? n.map(testo).join(' ')
        : [(n as { text?: unknown }).text, (n as { stack?: unknown }).stack, (n as { columns?: unknown }).columns].map(testo).filter(Boolean).join(' ');
  if (Array.isArray(nodo)) nodo.forEach((n) => righe(n, dentro));
  else if (nodo && typeof nodo === 'object') {
    const t = (nodo as { table?: { body?: unknown[][] } }).table;
    if (t?.body) for (const r of t.body) dentro.push(r.map(testo));
    for (const v of Object.values(nodo)) if (v && typeof v === 'object') righe(v, dentro);
  }
  return dentro;
}
const cache = { foto_f1: PNG, foto_f2: PNG };
const opzioni = (o: Partial<OpzioniReport>) => ({ ...OPZIONI_REPORT_DEFAULT, includiPorte: false, includiRiepilogo: false, pianoDiTaglio: 'no', ...o }) as OpzioniReport;
/** la riga della distinta (l'ultima tabella che la nomina) per il codice dato */
const distinta = (codice: string) => righe(documento!.content).filter((r) => r.some((c) => c.trim().startsWith(codice))).pop() ?? [];

beforeAll(async () => {
  await db.cartelle.put({ id: 'c1', nome: 'Cantiere', parentId: null, creatoIl: 1, modificatoIl: 1 } as unknown as Cartella);
  await db.progetti.put(progetto);
  await db.foto.bulkPut([foto('f1', 1), foto('f2', 2)]);
  await db.annotazioni.bulkPut([
    forma('a1', 'f1', RETT, { gruppoQuota: 'a1', abbPerimetro: 2, segmenti: [{ da: 0, a: 1, valore: 100 }, { da: 0, a: 3, valore: 200 }] }),
    forma('r1', 'f1', [[900, 100], [980, 160], [900, 220], [820, 160]], { abbPerimetro: 2, segmenti: [{ da: 0, a: 2, valore: 60 }, { da: 1, a: 3, valore: 80 }] }),
    copia('b1', 'f2'),
    copia('b2', 'f2')
  ]);
});

describe('la distinta conta i pezzi delle foto scelte', () => {
  it.each([
    ['tutte', null, ['2,00 m² ×3 = 6,00 m²', '4 pezzi']],
    ['solo quella dell’originale', ['f1'], ['2,00 m²', '2 pezzi']],
    ['solo quella delle copie', ['f2'], ['2,00 m² ×2 = 4,00 m²', '2 pezzi']]
  ])('%s', async (_, fotoIds, [superficie, totale]) => {
    await generaReportPdf(progetto, undefined, opzioni({ fotoIds: fotoIds as string[] | null }), cache);
    expect(distinta('A1').at(-1)).toBe(superficie);
    expect(righe(documento!.content).pop()).toContain(totale);
  });

  it('e la relazione di una cartella le conta tutte', async () => {
    await generaReportCartella('c1', undefined, opzioni({}), cache);
    expect(distinta('A1').at(-1)).toBe('2,00 m² ×3 = 6,00 m²');
  });

  it('del rombo con l’abbondanza attorno scrive le diagonali da tagliare', async () => {
    await generaReportPdf(progetto, undefined, opzioni({}), cache);
    expect(distinta('A2')).toMatchObject({ 2: 'd 60 · D 80 cm', 3: 'd 65 · D 86,67 cm', 4: "+2 tutt'intorno" });
  });
});
