import { useEffect, useState } from 'react';
import { analizzaMisura } from '../utils/format';

/** come si scrive da noi: con la virgola, la stessa che si batte sul tastierino */
const scritto = (v: number) => String(v).replace('.', ',');

/**
 * Campo numerico che si lascia MODIFICARE davvero.
 *
 * Un campo controllato che rinormalizza a ogni battuta impedisce di cancellare
 * l'ultima cifra: svuotandolo il valore tornerebbe subito al minimo. Qui il
 * testo digitato vive per conto suo, il valore esce solo quando è valido e la
 * normalizzazione avviene all'uscita dal campo.
 *
 * Il numero si può anche FARE: «100+124+113» vale 337, e uscendo dal campo
 * resta scritto il totale (vedi `analizzaMisura`).
 *
 * LASCIATO VUOTO vale il minimo — un margine cancellato è un margine a zero —
 * a meno che `seVuoto` non dica di tenere quello che c'era: il numero d'ordine
 * di una finestra non diventa 1 perché lo si è cancellato per sbaglio.
 */
export function CampoNumero({
  valore,
  onCambia,
  min = 0,
  intero,
  seVuoto = 'minimo',
  etichetta,
  classe,
  style
}: {
  valore: number;
  onCambia: (v: number) => void;
  /** sotto questo numero non si scende; negativo per i campi di posizione */
  min?: number;
  intero?: boolean;
  /** cosa resta uscendo dal campo vuoto: il minimo, o il valore di prima */
  seVuoto?: 'minimo' | 'resta';
  etichetta?: string;
  classe?: string;
  style?: React.CSSProperties;
}) {
  /** una misura non è mai negativa; una POSIZIONE sì, se il campo l'ammette */
  const leggi = (t: string): number | null => {
    const sotto = min < 0 ? /^\s*[-\u2212](.*)$/.exec(t) : null;
    const n = analizzaMisura(sotto ? sotto[1] : t);
    return n === null ? null : sotto ? -n : n;
  };
  const [testo, setTesto] = useState(() => scritto(valore));
  const [inModifica, setInModifica] = useState(false);

  // se il valore cambia da fuori (esempio, incolla, svuota) e non si sta
  // scrivendo, il campo si riallinea
  useEffect(() => {
    if (!inModifica) setTesto(scritto(valore));
  }, [valore, inModifica]);

  return (
    <input
      type="text"
      inputMode={intero ? 'numeric' : 'decimal'}
      aria-label={etichetta}
      className={classe}
      style={style}
      value={testo}
      onFocus={(e) => {
        setInModifica(true);
        e.currentTarget.select();
      }}
      onChange={(e) => {
        const t = e.target.value;
        setTesto(t); // si può svuotare: nessuna correzione mentre si scrive
        const n = leggi(t);
        if (n !== null && n >= min) onCambia(intero ? Math.round(n) : n);
      }}
      onBlur={() => {
        setInModifica(false);
        const n = leggi(testo);
        const v =
          n !== null
            ? Math.max(min, intero ? Math.round(n) : n)
            : seVuoto === 'resta'
              ? valore
              : min;
        // entrare e uscire da un campo senza toccarlo non è una modifica: chi
        // ascolta può fare cose serie — ridistribuire dei teli, per dire — e
        // non deve farle per un dito appoggiato di passaggio
        if (v !== valore) onCambia(v);
        setTesto(scritto(v));
      }}
    />
  );
}
