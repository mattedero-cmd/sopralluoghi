import type { ID } from './types';

/**
 * QUELLO CHE È STATO ELIMINATO QUI NON DEVE TORNARE DAL CLOUD.
 *
 * La sincronizzazione unisce per id e non cancella mai: è una scelta, perché
 * un telefono non butti via il lavoro di un altro. Ma senza ricordare che cosa
 * si è eliminato, ogni foto e ogni progetto buttati via tornavano alla
 * sincronizzazione dopo. Qui si tiene l'elenco: vale solo per QUESTO
 * dispositivo — impedisce il ritorno, non cancella niente altrove.
 */
const CHIAVE = 'sopralluoghi:eliminati';
/** oltre, i più vecchi si dimenticano: sono comunque spariti dall'indice */
const MASSIMO = 5000;

/** id eliminato → quando */
export function eliminati(): Map<ID, number> {
  try {
    const grezzo = JSON.parse(localStorage.getItem(CHIAVE) || '[]') as Array<[ID, number]>;
    return new Map(Array.isArray(grezzo) ? grezzo : []);
  } catch {
    return new Map();
  }
}

export function segnaEliminati(ids: ID[]): void {
  if (ids.length === 0) return;
  try {
    const tutti = eliminati();
    const adesso = Date.now();
    for (const id of ids) {
      tutti.delete(id); // rimesso in fondo: è l'ultimo buttato
      tutti.set(id, adesso);
    }
    localStorage.setItem(CHIAVE, JSON.stringify([...tutti].slice(-MASSIMO)));
  } catch {
    /* localStorage non disponibile: alla peggio una cosa eliminata ricompare */
  }
}
