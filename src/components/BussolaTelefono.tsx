import { useEffect, useRef, useState } from 'react';
import { Modale } from './comuni';
import { aggiornaFoto } from '../db/repository';
import { ESPOSIZIONI, type Foto } from '../db/types';
import { mostraToast } from '../state/toast';
import {
  DISPERSIONE_MASSIMA,
  INCLINAZIONE_MASSIMA,
  direzioneDaEvento,
  geografica,
  inclinazione,
  mediaCircolare,
  normalizza,
  settore
} from '../utils/bussola';

/**
 * MISURARE L'ESPOSIZIONE CON LA BUSSOLA DEL TELEFONO (dicembre 2026, richiesta di Matteo).
 *
 * Telefono in piano, parte alta verso l'esterno dell'edificio: da dentro si punta fuori attraverso
 * il vetro, da fuori si dà la schiena al vetro. Due secondi di letture, media sul cerchio, gradi
 * esatti e il settore degli 8. Il menu con gli 8 settori resta per scegliere a mano.
 */

type Lettura = { gradi: number; inclinazione: number | null };
type Risultato = { gradi: number; dispersione: number };

const nomeSettore = (g: number) => ESPOSIZIONI.find((x) => x.valore === settore(g))?.nome ?? '';

type EventoBussola = DeviceOrientationEvent & { webkitCompassHeading?: number };
type ConPermesso = { requestPermission?: () => Promise<'granted' | 'denied'> };

export function BussolaTelefono({ foto, onChiudi }: { foto: Pick<Foto, 'id'>; onChiudi: () => void }) {
  const [attiva, setAttiva] = useState(false);
  const [lettura, setLettura] = useState<Lettura | null>(null);
  const [misura, setMisura] = useState<'no' | 'in_corso'>('no');
  const [risultato, setRisultato] = useState<Risultato | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const campioni = useRef<number[] | null>(null);
  const togli = useRef<(() => void) | null>(null);

  useEffect(() => () => togli.current?.(), []);

  const avvia = async () => {
    setErrore(null);
    const D = (window as unknown as { DeviceOrientationEvent?: ConPermesso }).DeviceOrientationEvent;
    if (!D) {
      setErrore('Questo dispositivo non ha la bussola: scegli la direzione a mano.');
      return;
    }
    // iPhone: il permesso si chiede dentro il tocco
    if (typeof D.requestPermission === 'function') {
      try {
        if ((await D.requestPermission()) !== 'granted') {
          setErrore('Senza il permesso ai sensori di movimento la bussola non si legge.');
          return;
        }
      } catch {
        setErrore('Il permesso ai sensori di movimento non è stato concesso.');
        return;
      }
    }
    const ascolta = (e: Event) => {
      const ev = e as EventoBussola;
      const m = direzioneDaEvento({
        webkitCompassHeading: ev.webkitCompassHeading,
        alpha: ev.alpha,
        absolute: ev.absolute || e.type === 'deviceorientationabsolute'
      });
      if (m === null) return;
      const g = geografica(m);
      setLettura({ gradi: g, inclinazione: inclinazione(ev) });
      campioni.current?.push(g);
    };
    window.addEventListener('deviceorientationabsolute', ascolta);
    window.addEventListener('deviceorientation', ascolta);
    togli.current = () => {
      window.removeEventListener('deviceorientationabsolute', ascolta);
      window.removeEventListener('deviceorientation', ascolta);
    };
    setAttiva(true);
    window.setTimeout(() => {
      setLettura((l) => {
        if (!l)
          setErrore(
            'La bussola non risponde: su questo dispositivo non c’è, o il browser non la dà. Scegli la direzione a mano.'
          );
        return l;
      });
    }, 3000);
  };

  const leggi = () => {
    campioni.current = [];
    setRisultato(null);
    setMisura('in_corso');
    window.setTimeout(() => {
      const r = mediaCircolare(campioni.current ?? []);
      campioni.current = null;
      setMisura('no');
      if (!r) {
        mostraToast('errore', 'Nessuna lettura stabile: riprova tenendo fermo il telefono.');
        return;
      }
      setRisultato({ gradi: Math.round(r.media) % 360, dispersione: r.dispersione });
    }, 2000);
  };

  const salva = async (gradi: number) => {
    await aggiornaFoto(foto.id, { esposizione: settore(gradi), esposizioneGradi: gradi });
    togli.current?.();
    mostraToast('successo', `Esposizione: ${nomeSettore(gradi)}, ${gradi}°.`);
    onChiudi();
  };

  const storto = lettura?.inclinazione != null && lettura.inclinazione > INCLINAZIONE_MASSIMA;

  return (
    <Modale titolo="Esposizione con la bussola" onChiudi={onChiudi} centro>
      <p className="aiuto" style={{ marginBottom: 10 }}>
        Tieni il telefono <strong>in piano</strong>, con la <strong>parte alta verso l’esterno
        dell’edificio</strong>, perpendicolare al vetro: da dentro punta fuori attraverso il vetro,
        da fuori dai la schiena al vetro. Stai a mezzo metro o un metro dal telaio: il metallo
        disturba la bussola.
      </p>
      {!attiva ? (
        <div className="riga-pulsanti">
          <button className="btn" onClick={onChiudi}>
            Annulla
          </button>
          <button className="btn primario" onClick={() => void avvia()}>
            Avvia la bussola
          </button>
        </div>
      ) : (
        <>
          <div style={{ textAlign: 'center', margin: '8px 0 12px' }}>
            <div style={{ height: 72, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg
                aria-hidden
                width="56"
                height="56"
                viewBox="0 0 56 56"
                style={{
                  transform: `rotate(${lettura ? -lettura.gradi : 0}deg)`,
                  transition: 'transform 120ms linear'
                }}
              >
                <polygon points="28,4 38,30 28,25 18,30" fill="var(--pericolo)" />
                <polygon points="28,52 38,30 28,35 18,30" fill="currentColor" opacity="0.5" />
              </svg>
            </div>
            <div style={{ fontSize: 13, color: 'var(--testo-2)' }}>la punta rossa indica il Nord</div>
            <div data-gradi style={{ fontSize: 34, fontWeight: 700, marginTop: 6 }}>
              {lettura ? `${Math.round(lettura.gradi)}°` : '…'}
            </div>
            <div style={{ fontSize: 18 }}>{lettura ? nomeSettore(lettura.gradi) : 'In attesa della bussola'}</div>
            {storto && (
              <p style={{ color: 'var(--pericolo)', marginTop: 6 }}>
                Tieni il telefono più in piano: così la lettura non è sicura.
              </p>
            )}
          </div>
          {risultato && (
            <div className="campo" data-risultato>
              <p>
                Misurato: <strong>{nomeSettore(risultato.gradi)}</strong>,{' '}
                <strong>{risultato.gradi}°</strong>
                {risultato.dispersione > DISPERSIONE_MASSIMA && (
                  <span style={{ color: 'var(--pericolo)' }}>
                    {' '}
                    — lettura instabile (±{Math.round(risultato.dispersione)}°): allontanati dal
                    metallo e rifai.
                  </span>
                )}
              </p>
            </div>
          )}
          {errore && <p style={{ color: 'var(--pericolo)' }}>{errore}</p>}
          <div className="riga-pulsanti">
            <button className="btn" onClick={onChiudi}>
              Annulla
            </button>
            {risultato && (
              <button
                className="btn"
                title="Se hai puntato verso il vetro invece che verso fuori"
                onClick={() =>
                  setRisultato({ ...risultato, gradi: normalizza(risultato.gradi + 180) })
                }
              >
                Gira di 180°
              </button>
            )}
            <button className="btn" disabled={!lettura || misura === 'in_corso'} onClick={leggi}>
              {misura === 'in_corso' ? 'Leggo…' : risultato ? 'Rifai' : 'Leggi la direzione'}
            </button>
            {risultato && (
              <button className="btn primario" onClick={() => void salva(risultato.gradi)}>
                Salva
              </button>
            )}
          </div>
        </>
      )}
      {!attiva && errore && <p style={{ color: 'var(--pericolo)', marginTop: 8 }}>{errore}</p>}
    </Modale>
  );
}
