/**
 * LE FAMIGLIE DI COPIE, quando qualcuno se ne va.
 *
 * Una misura ripetuta si scrive una volta sola: l'ORIGINALE ha le quote, le
 * COPIE sono solo un codice posato sulla foto, e la misura la leggono da lui.
 * Finché l'originale c'è va tutto bene. Ma se si eliminava la foto dove stava
 * — sfocata, doppia — o la si spostava in un altro sopralluogo, le copie
 * restavano sulle altre foto coi loro codici e nessuna misura: il piano di
 * taglio le perdeva, senza dire niente.
 *
 * La regola è una: chi resta senza originale ne riceve uno. Una delle copie
 * prende le misure e diventa lei la forma misurata, nel punto dove stava; le
 * altre continuano a leggere da lì.
 */

import type { Annotazione, Foto, ID, QuotaPoligono } from '../db/types';
import { eCopiaEtichetta, famigliaDi } from '../geometry/nomenclatura';
import { formaDaDividere } from '../geometry/formaQuadrilatera';
import type { Pannellizzazione } from '../geometry/pannelli';
import type { Punto } from '../db/types';

type CalibFoto = Pick<Foto, 'scala' | 'piano' | 'piani'>;

const centro = (punti: Punto[]): Punto => {
  const n = punti.length || 1;
  return { x: punti.reduce((s, p) => s + p.x, 0) / n, y: punti.reduce((s, p) => s + p.y, 0) / n };
};

/** la stessa divisione in teli vista allo specchio: i giunti si contano dall'altra parte */
function teliAlloSpecchio(p: Pannellizzazione, larghezza: number | null): Pannellizzazione {
  if (p.asse !== 'verticale' || larghezza === null) return p;
  return {
    ...p,
    verso: p.verso === 'avanti' ? 'indietro' : p.verso === 'indietro' ? 'avanti' : p.verso,
    giunti: p.giunti.map((g) => Math.round((larghezza - g) * 1e4) / 1e4).reverse()
  };
}

/**
 * UNA COPIA PRENDE IL POSTO DELL'ORIGINALE: le sue misure, le abbondanze, i
 * teli e il materiale, nel punto della foto dove la copia era posata.
 *
 * Una copia speculare diventa la forma ribaltata — il disegno si specchia e
 * con lui le quote, che stanno sui vertici — e non più «lo specchio di
 * qualcun altro».
 */
export function promossa(
  originale: QuotaPoligono,
  copia: QuotaPoligono,
  fotoOriginale: CalibFoto | null
): QuotaPoligono {
  const co = centro(originale.punti);
  const cc = centro(copia.punti);
  const specchio = !!copia.speculare !== !!originale.speculare;
  const { soloEtichetta: _s, speculare: _r, etichettaOffset: _o, ordine: _n, ...misure } = originale;
  const larghezza =
    specchio && originale.pannelli ? (formaDaDividere(originale, fotoOriginale)?.netta.larghezza ?? null) : null;
  return {
    ...misure,
    id: copia.id,
    fotoId: copia.fotoId,
    zIndex: copia.zIndex,
    creatoIl: copia.creatoIl,
    ...(copia.ordine !== undefined ? { ordine: copia.ordine } : {}),
    gruppoQuota: copia.gruppoQuota,
    etichetta: copia.etichetta || originale.etichetta,
    ...(originale.speculare && !specchio ? { speculare: true } : {}),
    punti: originale.punti.map((p) => ({
      x: cc.x + (specchio ? co.x - p.x : p.x - co.x),
      y: cc.y + (p.y - co.y)
    })),
    // i numeri sono quelli presi sull'altra foto: la calibrazione di questa
    // non deve ricalcolarli
    valoreAuto: false,
    ...(originale.pannelli
      ? { pannelli: specchio ? teliAlloSpecchio(originale.pannelli, larghezza) : originale.pannelli }
      : {})
  };
}

const ePoligono = (a: Annotazione): a is QuotaPoligono => a.tipo === 'quotaPoligono';
const inOrdine = (a: QuotaPoligono, b: QuotaPoligono) =>
  (a.creatoIl ?? 0) - (b.creatoIl ?? 0) || a.id.localeCompare(b.id);

/**
 * Dà un originale a un gruppo di copie che ne è rimasto senza.
 *
 * Fra le copie si preferisce una dritta; se ci sono solo speculari se ne
 * promuove una, e le altre — che erano lo specchio dell'originale di prima —
 * rispetto a lei sono dritte. Torna le sole forme da riscrivere.
 */
export function promuovi(
  originale: QuotaPoligono,
  copie: QuotaPoligono[],
  fotoOriginale: CalibFoto | null
): QuotaPoligono[] {
  const inFila = [...copie].sort(inOrdine);
  const scelta = inFila.find((c) => !!c.speculare === !!originale.speculare) ?? inFila[0];
  if (!scelta) return [];
  const nuova = promossa(originale, scelta, fotoOriginale);
  if (!!scelta.speculare === !!originale.speculare) return [nuova];
  return [
    nuova,
    ...inFila.filter((c) => c.id !== scelta.id).map((c) => ({ ...c, speculare: c.speculare ? undefined : true }))
  ];
}

/** le forme di ogni famiglia (una forma mai ripetuta fa famiglia da sola) */
function perFamiglia(ann: Annotazione[]): Map<ID, QuotaPoligono[]> {
  const m = new Map<ID, QuotaPoligono[]>();
  for (const a of ann) {
    if (!ePoligono(a)) continue;
    const k = famigliaDi(a);
    const lista = m.get(k);
    if (lista) lista.push(a);
    else m.set(k, [a]);
  }
  return m;
}

export interface FamiglieDivise {
  /** le forme che partono, come vanno riscritte (solo quelle cambiate) */
  partono: QuotaPoligono[];
  /** le forme che restano, come vanno riscritte (solo quelle cambiate) */
  restano: QuotaPoligono[];
}

/**
 * UN GRUPPO DI FORME SE NE VA E UN ALTRO RESTA: le famiglie che stavano a
 * cavallo si dividono, e ognuna delle due parti ha il suo originale.
 *
 * Chi parte prende un gruppo NUOVO: da lì in poi sono due misure diverse, e
 * correggerne una non deve toccare l'altra. Se chi parte viene buttato
 * (foto eliminata, forma cancellata) si guarda solo `restano`.
 */
export function dividiFamiglie(
  partono: Annotazione[],
  restano: Annotazione[],
  opzioni: { nuovoGruppo: () => ID; fotoDi: (fotoId: ID) => CalibFoto | null }
): FamiglieDivise {
  const esito: FamiglieDivise = { partono: [], restano: [] };
  const diLa = perFamiglia(restano);
  for (const [k, via] of perFamiglia(partono)) {
    const qui = diLa.get(k);
    if (!qui) continue; // tutta la famiglia parte insieme: resta com'è
    const origVia = via.find((a) => !eCopiaEtichetta(a));
    const origQui = qui.find((a) => !eCopiaEtichetta(a));
    if (origVia && !origQui) esito.restano.push(...promuovi(origVia, qui, opzioni.fotoDi(origVia.fotoId)));
    const promosse = origQui && !origVia ? promuovi(origQui, via, opzioni.fotoDi(origQui.fotoId)) : [];
    const gruppo = opzioni.nuovoGruppo();
    esito.partono.push(
      ...via.map((a) => ({ ...(promosse.find((p) => p.id === a.id) ?? a), gruppoQuota: gruppo }))
    );
  }
  return esito;
}

/**
 * LE FORME DI UN GRUPPO COPIATO fanno famiglia per conto loro.
 *
 * Le copie nuove portavano lo stesso gruppo di quelle di partenza: per l'app
 * erano un'unica famiglia sparsa in due sopralluoghi, contata una volta sola —
 * tutti i pezzi in uno dei due, nessuno nell'altro. `originaleDi` trova la
 * misura di una copia il cui originale non è fra le forme copiate.
 */
export function famiglieCopiate(
  copiate: Annotazione[],
  opzioni: {
    nuovoGruppo: () => ID;
    originaleDi: (famiglia: ID) => { forma: QuotaPoligono; foto: CalibFoto | null } | undefined;
  }
): Annotazione[] {
  const cambi = new Map<ID, QuotaPoligono>();
  for (const [k, membri] of perFamiglia(copiate)) {
    if (membri.length === 1 && !eCopiaEtichetta(membri[0])) {
      // una misura sola, senza le sue ripetizioni: non è più una famiglia
      if (membri[0].gruppoQuota) cambi.set(membri[0].id, { ...membri[0], gruppoQuota: undefined });
      continue;
    }
    const gruppo = opzioni.nuovoGruppo();
    const o = membri.some((a) => !eCopiaEtichetta(a)) ? undefined : opzioni.originaleDi(k);
    const promosse = o ? promuovi(o.forma, membri, o.foto) : [];
    for (const a of membri) {
      cambi.set(a.id, { ...(promosse.find((p) => p.id === a.id) ?? a), gruppoQuota: gruppo });
    }
  }
  return cambi.size ? copiate.map((a) => cambi.get(a.id) ?? a) : copiate;
}
