import type {
  Annotazione,
  Foto,
  QuotaPoligono,
  QuotaTecnica,
  SegmentoQuota,
  StatoMisura
} from '../db/types';
import { segmentiPoligono } from '../db/types';
import { applicaValoriAuto, haCalibrazione } from './calibrazione';
import { ricalcolaTecniche } from './quotaTecnica';

/**
 * CHI HA SCRITTO UN NUMERO: chi rileva, o la foto.
 *
 * Un numero preso dalla foto segue la foto: si sposta un angolo, si ricalibra,
 * e si rifà. Un numero scritto col metro in mano non si tocca più. Finché la
 * distinzione teneva a metà ne uscivano due guai opposti: l'altezza misurata
 * che tornava quella dei pixel al primo spostamento, e la misura dei pixel che
 * restava ferma su una forma ormai diversa, solo perché le si era aggiunta
 * una nota.
 *
 * Su una foto le regole sono queste:
 *  - `valoreAuto` vero: la forma segue la foto, tranne i lati `manuale`;
 *  - `valoreAuto` falso: i numeri sono tutti di chi rileva, e non li tocca
 *    nessuno.
 * La pianta fa storia a sé: là i lati `manuale` comandano il disegno.
 */

type FotoCalibrata = Pick<Foto, 'scala' | 'piano' | 'piani'> &
  Partial<Pick<Foto, 'larghezzaPx' | 'altezzaPx' | 'ePianta'>>;

/** Tutti i numeri che vengono dalla foto, riletti con questa calibrazione. */
export function rimisura(annotazioni: Annotazione[], foto: FotoCalibrata): Annotazione[] {
  return ricalcolaTecniche(applicaValoriAuto(annotazioni, foto), foto);
}

/**
 * UN LATO SCRITTO A MANO: quello resta, gli altri continuano a seguire la foto.
 *
 * Un lato svuotato resta «?»: chi lo svuota vuole andare a misurarlo, e
 * rimetterci il numero dei pixel al primo tocco sarebbe rispondere per lui.
 */
export function latoScritto(
  q: QuotaPoligono,
  indice: number,
  valore: number | null
): Pick<QuotaPoligono, 'segmenti' | 'valoreAuto'> {
  const segue = q.valoreAuto === true;
  const segmenti = segmentiPoligono(q).map((s, i): SegmentoQuota =>
    i === indice ? { ...s, valore, manuale: segue ? true : s.manuale } : s
  );
  return { segmenti, valoreAuto: segue && segmenti.some((s) => !s.manuale) };
}

const senzaNumeri = (q: QuotaTecnica): boolean =>
  q.quote.every((x) => x.valore === null) &&
  (!q.foro || (q.foro.raggioReale === null && q.foro.diametroReale === null)) &&
  (!q.smusso || q.smusso.catetoReale === null);

/**
 * SI È CALIBRATO: chi una misura non ce l'ha la prende da lì.
 *
 * Le forme disegnate prima di calibrare nascevano senza numeri e senza
 * calibrazione, cioè «a mano» — e a mano restavano. Si calibrava, l'app
 * diceva «le quote senza valore vengono calcolate», e sulla foto i «?»
 * restavano tutti: l'unica era cancellare e ridisegnare.
 *
 * I lati già scritti col metro non si toccano. E un numero che viene dalla
 * foto è una STIMA: chi legge la distinta lo deve sapere prima di tagliare.
 * (Nella pianta no: là il disegno è in scala, e la misura è quella.)
 */
export function inAttesaDellaFoto(annotazioni: Annotazione[], foto: FotoCalibrata): Annotazione[] {
  if (!haCalibrazione(foto)) return annotazioni;
  const stimata = (s: StatoMisura): StatoMisura => (foto.ePianta ? s : 'stimata');
  return annotazioni.map((a) => {
    switch (a.tipo) {
      case 'quota':
      case 'quotaRaggio':
      case 'quotaAngolo':
        return a.valore === null ? { ...a, valoreAuto: true, stato: stimata(a.stato) } : a;
      case 'quotaRett':
        return a.valoreBase === null && a.valoreAltezza === null
          ? { ...a, valoreAuto: true, stato: stimata(a.stato) }
          : a;
      case 'quotaTecnica':
        return a.valoreAuto === false && senzaNumeri(a) ? { ...a, valoreAuto: true } : a;
      case 'quotaPoligono': {
        // una copia non ha misure sue: legge quelle dell'originale
        if (a.soloEtichetta) return a;
        const segs = segmentiPoligono(a);
        if (segs.every((s) => s.valore !== null)) return a;
        const tuttiAMano = a.valoreAuto !== true;
        return {
          ...a,
          lati: undefined,
          offsetLati: undefined,
          valoreAuto: true,
          stato: stimata(a.stato),
          segmenti: segs.map((s) => ({
            ...s,
            manuale: s.valore === null ? undefined : tuttiAMano ? true : s.manuale
          }))
        };
      }
      default:
        return a;
    }
  });
}

type Misurabile = Extract<Annotazione, { stato: StatoMisura; valoreAuto?: boolean }>;

const numeriDi = (a: Misurabile): Array<number | null> =>
  a.tipo === 'quotaPoligono'
    ? segmentiPoligono(a).map((s) => s.valore)
    : a.tipo === 'quotaRett'
      ? [a.valoreBase, a.valoreAltezza]
      : [a.valore];

/**
 * «REALE» È UNA FIRMA. Chi la mette ha controllato il numero col metro: da lì
 * non è più una lettura della foto, e ricalibrare non lo deve cambiare sotto
 * la scritta «Reale».
 *
 * Tornando a «≈ Stimata» la misura riprende a seguire la foto, ma solo se il
 * numero è ancora quello che la foto dà: un tocco di troppo si disfa, e un
 * numero scritto a mano resta scritto.
 */
export function conStato<T extends Misurabile>(a: T, stato: StatoMisura, foto: FotoCalibrata): T {
  if (a.stato === stato) return a;
  const cambiata = { ...a, stato };
  if (foto.ePianta) return cambiata;
  if (stato === 'reale') {
    return numeriDi(a).some((v) => v !== null) ? { ...cambiata, valoreAuto: false } : cambiata;
  }
  // un angolo si legge anche senza calibrazione, una lunghezza no
  const leggibile = haCalibrazione(foto) || a.tipo === 'quotaAngolo';
  if (a.valoreAuto === true || !leggibile || numeriDi(a).some((v) => v === null)) return cambiata;
  const libera: Annotazione =
    cambiata.tipo === 'quotaPoligono'
      ? {
          ...cambiata,
          valoreAuto: true,
          segmenti: segmentiPoligono(cambiata).map((s) => ({ ...s, manuale: undefined }))
        }
      : { ...cambiata, valoreAuto: true };
  const letta = applicaValoriAuto([libera], foto)[0] as T;
  const prima = numeriDi(a);
  return numeriDi(letta).every((v, i) => v === prima[i]) ? letta : cambiata;
}
