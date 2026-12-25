import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useStore } from '../state/store';
import { toastStore, chiudiToast } from '../state/toast';
import { saveStatusStore } from '../state/saveStatus';
import { condividiAdesso, condivisioneInAttesa, scaricaEDillo } from '../utils/share';
import { Icona, type NomeIcona } from './Icona';

// ---------------------------------------------------------------------------
// Toast (nessun fallimento silenzioso: gli errori sono sempre visibili)
// ---------------------------------------------------------------------------

export function Toasts() {
  const toasts = useStore(toastStore);
  if (toasts.length === 0) return null;
  return (
    <div className="toasts" role="status">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.tipo}`} onClick={() => chiudiToast(t.id)}>
          <Icona nome={t.tipo === 'errore' ? 'avviso' : t.tipo === 'successo' ? 'check' : 'info'} dimensione={20} />
          <span>{t.messaggio}</span>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Indicatori: online/offline + stato salvataggio, sempre visibili
// ---------------------------------------------------------------------------

function useOnline(): boolean {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const su = () => setOnline(true);
    const giu = () => setOnline(false);
    window.addEventListener('online', su);
    window.addEventListener('offline', giu);
    return () => {
      window.removeEventListener('online', su);
      window.removeEventListener('offline', giu);
    };
  }, []);
  return online;
}

export function StatoApp() {
  const online = useOnline();
  const salvataggio = useStore(saveStatusStore);
  const testoSalva =
    salvataggio === 'salvato' ? 'Salvato' : salvataggio === 'salvataggio' ? 'Salvataggio…' : 'ERRORE';
  return (
    <span className="stato-app">
      <span title={testoSalva}>
        <span className={`pallino ${salvataggio === 'salvato' ? 'online' : salvataggio}`} />
        <span className="etichetta-stato"> {testoSalva}</span>
      </span>
      <span title={online ? 'Online' : 'Offline'}>
        <span className={`pallino ${online ? 'online' : 'offline'}`} />
        <span className="etichetta-stato"> {online ? 'Online' : 'Offline'}</span>
      </span>
    </span>
  );
}

// ---------------------------------------------------------------------------
// Modale generica + conferma per azioni distruttive
// ---------------------------------------------------------------------------

export function Modale({
  titolo,
  onChiudi,
  children,
  centro,
  tieni
}: {
  titolo: string;
  onChiudi: () => void;
  children: ReactNode;
  centro?: boolean;
  /**
   * C'è qualcosa di scritto che chiudendo si perderebbe: toccare fuori non
   * chiude più, ci vuole il pulsante. Un tocco di striscio in cima allo schermo
   * buttava via la scheda di un cliente, o un progetto con tutti i suoi preset.
   */
  tieni?: boolean;
}) {
  /** il tocco è cominciato sul velo: una selezione di testo che ci finisce sopra non chiude */
  const dalVelo = useRef(false);
  return (
    <div
      className={`velo${centro ? ' centro' : ''}`}
      onPointerDown={(e) => {
        dalVelo.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && dalVelo.current && !tieni) onChiudi();
      }}
    >
      <div className="modale" role="dialog" aria-label={titolo}>
        <h2>{titolo}</h2>
        {children}
      </div>
    </div>
  );
}

export interface RichiestaConferma {
  titolo: string;
  messaggio: string;
  testoConferma?: string;
  /** non elimina niente: il pulsante non è rosso */
  innocua?: boolean;
  onConferma: () => void;
}

export function ConfermaDialog({
  richiesta,
  onChiudi
}: {
  richiesta: RichiestaConferma | null;
  onChiudi: () => void;
}) {
  if (!richiesta) return null;
  return (
    <Modale titolo={richiesta.titolo} onChiudi={onChiudi} centro>
      <p style={{ whiteSpace: 'pre-line' }}>{richiesta.messaggio}</p>
      <div className="riga-pulsanti">
        <button className="btn" onClick={onChiudi}>
          {richiesta.innocua ? 'Chiudi' : 'Annulla'}
        </button>
        <button
          className={richiesta.innocua ? 'btn primario' : 'btn pericolo'}
          onClick={() => {
            richiesta.onConferma();
            onChiudi();
          }}
        >
          {richiesta.testoConferma ?? 'Elimina'}
        </button>
      </div>
    </Modale>
  );
}

/**
 * Il documento è pronto ma il tocco che l'ha chiesto è già vecchio: il telefono
 * ne vuole un altro per aprire la condivisione. Toccare fuori non chiude: si
 * perderebbe un PDF che ha richiesto un minuto.
 */
export function CondivisionePronta() {
  const pronta = useStore(condivisioneInAttesa);
  if (!pronta) return null;
  const poi = (fai?: () => void) => () => {
    condivisioneInAttesa.set(null);
    fai?.();
  };
  return (
    <Modale titolo="Il file è pronto" onChiudi={() => {}} centro>
      <p style={{ overflowWrap: 'anywhere' }}>{pronta.file.name}</p>
      <div className="riga-pulsanti">
        <button className="btn" onClick={poi()}>
          Chiudi
        </button>
        <button className="btn" onClick={poi(() => scaricaEDillo(pronta.file))}>
          Scarica
        </button>
        <button className="btn primario" onClick={poi(() => void condividiAdesso(pronta))}>
          Condividi
        </button>
      </div>
    </Modale>
  );
}

// ---------------------------------------------------------------------------
// Menu contestuale (azioni su cartelle/progetti/foto)
// ---------------------------------------------------------------------------

export interface VoceMenu {
  testo: string;
  icona?: NomeIcona;
  pericolo?: boolean;
  onClick: () => void;
}

/** quanto resta fra il menu e il bordo dello schermo (lo stesso in `.menu-contesto`) */
const MARGINE_MENU = 10;

export function MenuContesto({
  posizione,
  titolo,
  voci,
  onChiudi
}: {
  posizione: { x: number; y: number };
  /**
   * Nome dell'elemento, per intero. Nelle liste il nome lungo va a capo e poi
   * si tronca: qui si legge tutto, senza dover aprire il file.
   */
  titolo?: string;
  voci: VoceMenu[];
  onChiudi: () => void;
}) {
  // Il posto si decide sulla misura VERA: a contare le voci si sbagliava — con
  // sette voci e il nome lungo «Elimina» finiva sotto lo schermo, e il menu
  // della bussola, col telefono in orizzontale, cominciava sopra. Se non ci sta
  // comunque, scorre (vedi `.menu-contesto`).
  const riquadro = useRef<HTMLDivElement>(null);
  const [posto, setPosto] = useState({ top: posizione.y, left: posizione.x });
  useLayoutEffect(() => {
    const el = riquadro.current;
    if (!el) return;
    const dentro = (chiesto: number, misura: number, schermo: number) =>
      Math.max(MARGINE_MENU, Math.min(chiesto, schermo - misura - MARGINE_MENU));
    const metti = () =>
      setPosto({
        top: dentro(posizione.y, el.offsetHeight, window.innerHeight),
        left: dentro(posizione.x, el.offsetWidth, window.innerWidth)
      });
    metti();
    window.addEventListener('resize', metti);
    return () => window.removeEventListener('resize', metti);
  }, [posizione.x, posizione.y, voci.length, titolo]);
  return (
    <div className="velo" style={{ background: 'rgba(0,0,0,0.25)' }} onClick={onChiudi}>
      <div ref={riquadro} className="menu-contesto" style={posto} onClick={(e) => e.stopPropagation()}>
        {titolo && <div className="titolo-menu">{titolo}</div>}
        {voci.map((v) => (
          <button
            key={v.testo}
            className={v.pericolo ? 'pericolo' : ''}
            onClick={() => {
              onChiudi();
              v.onClick();
            }}
          >
            {v.icona && <Icona nome={v.icona} dimensione={19} />}
            <span>{v.testo}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Selezione multipla: la barra che compare in fondo con quello che si è scelto
// ---------------------------------------------------------------------------

/**
 * Barra della selezione. Sta in fondo allo schermo, sopra tutto, e dice
 * quante cose sono state scelte e cosa ci si può fare. Sparisce da sola
 * quando non c'è più niente di selezionato.
 */
export function BarraSelezione({
  quante,
  inCorso,
  onCondividi,
  onAnnulla
}: {
  quante: number;
  /** messaggio di lavoro in corso: mentre si prepara, non si tocca niente */
  inCorso?: string | null;
  onCondividi: () => void;
  onAnnulla: () => void;
}) {
  return (
    <div className="barra-selezione" role="region" aria-label="Selezione">
      <span className="conto">
        {inCorso ? inCorso : `${quante} ${quante === 1 ? 'selezionato' : 'selezionati'}`}
      </span>
      <button className="btn" onClick={onAnnulla} disabled={!!inCorso}>
        Annulla
      </button>
      <button
        className="btn primario"
        onClick={onCondividi}
        disabled={quante === 0 || !!inCorso}
      >
        <Icona nome="condividi" dimensione={18} /> Condividi
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Miniatura dai dati archiviati, con gestione dell'URL oggetto
// ---------------------------------------------------------------------------

export function ImmagineBlob({ dati, tipo, alt }: { dati: ArrayBuffer | Blob; tipo: string; alt: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const vuota = dati instanceof ArrayBuffer && dati.byteLength === 0;
  useEffect(() => {
    if (vuota) return;
    const blob = dati instanceof Blob ? dati : new Blob([dati], { type: tipo || 'image/jpeg' });
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [dati, tipo, vuota]);
  if (vuota) {
    return (
      <span
        role="img"
        aria-label="Foto danneggiata"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '100%',
          height: '100%',
          color: 'var(--avviso)'
        }}
      >
        <Icona nome="avviso" dimensione={34} />
      </span>
    );
  }
  if (!url) return null;
  return <img src={url} alt={alt} loading="lazy" />;
}
