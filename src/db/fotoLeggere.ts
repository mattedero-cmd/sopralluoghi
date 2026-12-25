import { db } from './db';
import type { Foto, ID } from './types';
import { fotoIllegibile } from '../utils/image';

/**
 * LE FOTO SENZA I PIXEL.
 *
 * Di una foto quasi sempre serve il nome, la sezione, la calibrazione: poche
 * lettere. Ma leggere il suo record vuol dire portarsi in memoria anche
 * l'immagine, un megabyte e mezzo l'una: chiedere «tutte le foto» per sapere
 * come si chiamano caricava l'archivio intero, e con qualche centinaio di foto
 * il telefono chiudeva l'app — già aprendola.
 *
 * Qui si scorrono una per volta e si tiene solo quello che serve; l'immagine
 * si legge quando la si disegna, una alla volta.
 */
export type FotoLeggera = Omit<Foto, 'origine' | 'miniatura'>;

/** la foto come sta in una griglia: con la miniatura, senza l'originale */
export type FotoInGriglia = Omit<Foto, 'origine'>;

const raccolta = (progettoId?: ID) =>
  progettoId === undefined ? db.foto.toCollection() : db.foto.where('progettoId').equals(progettoId);

/**
 * Se l'immagine è andata persa lo si dice in `danneggiata`: chi legge una foto
 * leggera non ha i byte per accorgersene da sé.
 */
const segnata = <T extends { danneggiata?: boolean }>(f: Foto, resto: T): T =>
  fotoIllegibile(f) ? { ...resto, danneggiata: true } : resto;

/** i dati di tutte le foto, o di quelle di un progetto, senza immagini */
export async function fotoLeggere(progettoId?: ID): Promise<FotoLeggera[]> {
  const esito: FotoLeggera[] = [];
  await raccolta(progettoId).each((f) => {
    const { origine: _o, miniatura: _m, ...resto } = f;
    esito.push(segnata(f, resto));
  });
  return esito;
}

/** le foto di un progetto con le miniature, in ordine */
export async function fotoInGriglia(progettoId: ID): Promise<FotoInGriglia[]> {
  const esito: FotoInGriglia[] = [];
  await raccolta(progettoId).each((f) => {
    const { origine: _o, ...resto } = f;
    esito.push(segnata(f, resto));
  });
  return esito.sort((a, b) => a.ordine - b.ordine);
}
