import { Component, type ErrorInfo, type ReactNode } from 'react';
import { naviga } from '../router';
import { Icona } from './Icona';

interface Stato {
  pagina: string;
  guasta: boolean;
}

/**
 * IL PARACADUTE: una pagina che si guasta non spegne l'app.
 *
 * Un solo dato rovinato — un'etichetta senza la sua lettera, arrivata da un
 * backup o dal cloud — e lo schermo restava nero, senza nemmeno il tasto per
 * tornare indietro: sul telefono sembrava di aver perso tutto. Qui lo si dice
 * e si lascia una via d'uscita. Cambiando pagina si riparte puliti.
 */
export class Paracadute extends Component<{ pagina: string; children: ReactNode }, Stato> {
  state: Stato = { pagina: this.props.pagina, guasta: false };

  static getDerivedStateFromError(): Partial<Stato> {
    return { guasta: true };
  }

  static getDerivedStateFromProps(props: { pagina: string }, stato: Stato): Partial<Stato> | null {
    return props.pagina === stato.pagina ? null : { pagina: props.pagina, guasta: false };
  }

  componentDidCatch(errore: unknown, dove: ErrorInfo): void {
    console.error('Pagina guasta', this.props.pagina, errore, dove.componentStack);
  }

  render(): ReactNode {
    if (!this.state.guasta) return this.props.children;
    const inArchivio = /^#\/(cartella\/|$)/.test(this.props.pagina);
    return (
      <div className="app">
        <header className="barra">
          {!inArchivio && (
            <button
              className="btn icona"
              aria-label="Indietro"
              onClick={() => naviga({ nome: 'archivio', cartellaId: null })}
            >
              <Icona nome="indietro" />
            </button>
          )}
          <h1>Questa pagina non si apre</h1>
        </header>
        <main className="contenuto">
          <p className="vuoto">
            C’è un dato che l’app non riesce a leggere. I lavori sono sempre in archivio: prova a
            ricaricare e, se succede ancora, fai un backup dalle Impostazioni.
          </p>
          <div className="riga-pulsanti">
            <button className="btn primario" onClick={() => window.location.reload()}>
              Ricarica
            </button>
            {!inArchivio && (
              <button className="btn" onClick={() => naviga({ nome: 'archivio', cartellaId: null })}>
                Torna all’archivio
              </button>
            )}
            <button className="btn" onClick={() => naviga({ nome: 'impostazioni' })}>
              Impostazioni
            </button>
          </div>
        </main>
      </div>
    );
  }
}
