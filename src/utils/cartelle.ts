import type { Cartella, ID } from '../db/types';

/**
 * DOVE SI VEDE OGNI COSA NELL'ARCHIVIO.
 *
 * Un progetto dice in quale cartella sta, ma quella cartella può non esserci
 * più: eliminata qui, mentre su un altro dispositivo ci si lavorava ancora, e
 * con la sincronizzazione il progetto torna senza la sua cartella. Nessuna
 * schermata lo mostrava: c'era, occupava posto, e non si trovava. Chi ha perso
 * la cartella sta nella radice, dove qualcuno lo vede.
 *
 * Lo stesso vale per due cartelle spostate su due dispositivi una dentro
 * l'altra: girano in tondo, e dalla radice non ci si arriva. L'anello si apre
 * dalla cartella più vecchia.
 */
export interface Alberatura {
  /** la cartella in cui si vede una cosa; null = la radice */
  casa(cartellaId: ID | null | undefined): ID | null;
  /** la cartella che contiene questa; null = la radice */
  madre(id: ID): ID | null;
  /** le cartelle da attraversare per arrivarci, questa compresa */
  percorso(cartellaId: ID | null): Cartella[];
  /** questa e tutte quelle che ha dentro */
  conDiscendenti(id: ID): ID[];
}

export function alberatura(cartelle: Cartella[]): Alberatura {
  const perId = new Map(cartelle.map((c) => [c.id, c]));
  const casa = (id: ID | null | undefined): ID | null => (id && perId.has(id) ? id : null);
  const madri = new Map<ID, ID | null>(cartelle.map((c) => [c.id, casa(c.parentId)]));

  const sicure = new Set<ID>();
  for (const { id: partenza } of cartelle) {
    const via: ID[] = [];
    let id: ID | null = partenza;
    while (id && !sicure.has(id) && !via.includes(id)) {
      via.push(id);
      id = madri.get(id) ?? null;
    }
    if (id && !sicure.has(id)) {
      const anello = via.slice(via.indexOf(id)).map((x) => perId.get(x)!);
      anello.sort((a, b) => a.creataIl - b.creataIl || (a.id < b.id ? -1 : 1));
      madri.set(anello[0].id, null);
    }
    for (const x of via) sicure.add(x);
  }

  const madre = (id: ID) => madri.get(id) ?? null;
  return {
    casa,
    madre,
    percorso(cartellaId) {
      const lista: Cartella[] = [];
      for (let id = casa(cartellaId); id; id = madre(id)) lista.unshift(perId.get(id)!);
      return lista;
    },
    conDiscendenti(id) {
      const tutte = [id];
      for (let i = 0; i < tutte.length; i++)
        for (const [figlia, sua] of madri) if (sua === tutte[i]) tutte.push(figlia);
      return tutte;
    }
  };
}
