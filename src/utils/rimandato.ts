import { useEffect, useRef, useState } from 'react';

/**
 * SALVARE FRA UN ATTIMO, MA SALVARE SEMPRE.
 *
 * Mentre si scrive non si salva a ogni tasto: si aspetta un momento, e si
 * scrive una volta sola. Ma chi cambia una quantità e tocca subito «Indietro»
 * quel momento non lo lascia passare: la modifica a schermo si era vista, e
 * nel database non arrivava mai. Lo stesso chiudendo l'app, perché il telefono
 * ferma i conti alla rovescia delle pagine che non si vedono.
 *
 * Qui quello che aspetta si può sempre scrivere SUBITO, e `useRimandato` lo fa
 * da solo uscendo dalla pagina e nascondendo l'app.
 */
export interface Rimandato<T> {
  /** da scrivere fra poco; quello che aspettava già si unisce o si sostituisce */
  programma: (dato: T) => void;
  /** scrive adesso quello che aspetta, se c'è */
  subito: () => Promise<void>;
  /** lascia perdere quello che aspetta: non serve più a nessuno */
  annulla: () => void;
  /** c'è qualcosa che non è ancora scritto? */
  inAttesa: () => boolean;
}

export function creaRimandato<T>(
  scrivi: (dato: T) => Promise<unknown>,
  attesaMs: number,
  /** come si mettono insieme due modifiche vicine: di norma vale l'ultima */
  unisci: (prima: T, dopo: T) => T = (_prima, dopo) => dopo
): Rimandato<T> {
  const coda: T[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;

  const ferma = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };

  const metti = (dato: T) => {
    const prima = coda.pop();
    coda.push(prima === undefined ? dato : unisci(prima, dato));
  };

  const subito = async () => {
    ferma();
    const dato = coda.pop();
    if (dato === undefined) return;
    try {
      await scrivi(dato);
    } catch {
      // l'errore l'ha già detto chi scrive. Quello che non è passato torna in
      // coda, sotto a quello che intanto è arrivato: si ritenta con la
      // prossima modifica, o uscendo
      const dopo = coda.pop();
      coda.push(dopo === undefined ? dato : unisci(dato, dopo));
    }
  };

  return {
    programma(dato) {
      metti(dato);
      ferma();
      timer = setTimeout(() => void subito(), attesaMs);
    },
    subito,
    annulla() {
      ferma();
      coda.length = 0;
    },
    inAttesa: () => coda.length > 0
  };
}

/** `creaRimandato` legato alla pagina: uscendo o nascondendo l'app si scrive */
export function useRimandato<T>(
  scrivi: (dato: T) => Promise<unknown>,
  attesaMs: number,
  unisci?: (prima: T, dopo: T) => T
): Rimandato<T> {
  // si scrive sempre con l'ultima versione della funzione, non con quella del
  // primo disegno della pagina
  const ultima = useRef(scrivi);
  ultima.current = scrivi;
  const [rimandato] = useState(() =>
    creaRimandato<T>((dato) => ultima.current(dato), attesaMs, unisci)
  );
  useEffect(() => {
    const suNascosto = () => {
      if (document.visibilityState === 'hidden') void rimandato.subito();
    };
    const suUscita = () => void rimandato.subito();
    document.addEventListener('visibilitychange', suNascosto);
    window.addEventListener('pagehide', suUscita);
    return () => {
      document.removeEventListener('visibilitychange', suNascosto);
      window.removeEventListener('pagehide', suUscita);
      void rimandato.subito();
    };
  }, [rimandato]);
  return rimandato;
}
