/**
 * QUANDO ATTIVARE UNA VERSIONE NUOVA DELL'APP.
 *
 * La versione nuova si scarica da sola in sottofondo; per usarla la pagina va
 * ricaricata. Farlo appena è pronta era il modo peggiore: l'app si apre con la
 * versione vecchia, chi la usa comincia subito — un progetto complesso, una
 * porta da rilevare — e dopo qualche secondo la pagina si ricaricava da sola,
 * chiudendo tutto e perdendo quello che non era ancora salvato.
 *
 * Si ricarica quindi solo quando non c'è niente da perdere:
 * - subito, se dall'apertura nessuno ha ancora toccato niente;
 * - altrimenti quando si è sull'archivio, senza finestre aperte e senza
 *   salvataggi in corso, e l'app va in secondo piano o ci torna.
 * Se il momento non arriva mai, la versione nuova parte alla prossima
 * apertura: a quel punto non c'è più nessuna pagina che usa la vecchia.
 */
export interface StatoPagina {
  /** qualcuno ha già toccato o scritto qualcosa da quando la pagina è aperta */
  toccata: boolean;
  /** si è sulla pagina dell'archivio, dove non c'è niente a metà */
  inArchivio: boolean;
  /** finestre, pannelli o riquadri aperti sopra la pagina */
  finestre: number;
  /** una scrittura nel database non ha ancora finito */
  staSalvando: boolean;
}

/** vero se ricaricare adesso non fa perdere niente a nessuno */
export function siPuoRicaricare(s: StatoPagina): boolean {
  if (s.finestre > 0 || s.staSalvando) return false;
  return !s.toccata || s.inArchivio;
}

/** quello che, se è a schermo, vuol dire che qualcosa è a metà */
const FINESTRE = '.velo, .rilievo-porta, .editor-quota, [role="dialog"]';

/**
 * Segue la pagina e, quando una versione nuova è pronta, la attiva al primo
 * momento buono. Torna la funzione da chiamare quando la versione è pronta.
 */
export function seguiVersioneNuova(opzioni: {
  /** attiva la versione nuova e ricarica */
  attiva: () => void;
  inArchivio: () => boolean;
  staSalvando: () => boolean;
  /** chiamata una volta sola, se la versione deve aspettare */
  onAttesa?: () => void;
}): () => void {
  let toccata = false;
  let pronta = false;
  let avvisato = false;
  const tocco = () => {
    toccata = true;
  };
  window.addEventListener('pointerdown', tocco, { capture: true, passive: true });
  window.addEventListener('keydown', tocco, { capture: true });
  const prova = () => {
    if (!pronta) return;
    const adesso = siPuoRicaricare({
      toccata,
      inArchivio: opzioni.inArchivio(),
      finestre: document.querySelectorAll(FINESTRE).length,
      staSalvando: opzioni.staSalvando()
    });
    if (adesso) {
      pronta = false;
      opzioni.attiva();
    }
  };
  document.addEventListener('visibilitychange', prova);
  return () => {
    pronta = true;
    // pagina ancora intatta: si parte subito con la versione nuova
    if (!toccata) prova();
    if (pronta && !avvisato) {
      avvisato = true;
      opzioni.onAttesa?.();
    }
  };
}
