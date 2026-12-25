import { useEffect, useRef, useState } from 'react';
import type { ID, Porta } from '../db/types';
import { collageDellaPorta, collagePorteProgetto, leggiPorta, salvaCollagePorta, salvaPorta } from '../db/repository';
import { blobOrigine, importaFoto } from '../utils/image';
import { componiCollage, contaScatti, scattiDaCollage, type ScattiPorta } from '../utils/collagePorta';
import { FotoPorta } from './FotoPorta';
import { mostraToast } from '../state/toast';
import { contestoPorte } from '../utils/porteDocumento';
import { ModaleAnteprimaPdf } from './ModaleAnteprimaPdf';
import { Modale } from './comuni';
import { Icona } from './Icona';
import type { RiepilogoStrisce } from '../utils/portePiano';

/**
 * IL RILIEVO PORTA DENTRO L'APP.
 *
 * Il rilievo porta è un'app a sé (prototipi/rilievo-porta, servita come
 * /rilievo-porta.html): qui la si apre a tutto schermo in un riquadro e le si
 * parla per messaggi. All'apertura riceve le porte del progetto (con quante
 * ce ne sono, per il piano delle bobine nel PDF di montaggio); quando l'utente
 * tocca «Salva porta» consegna configurazione e pezzi, e la porta si salva nel
 * progetto. Il PDF di montaggio torna come file e si apre nell'anteprima.
 *
 * - `nuova`: guida dall'inizio;
 * - `scheda`: la parte finale (le quattro viste, modifica veloce e avanzata);
 * - `copia`: la porta richiamata si duplica e si apre in modifica veloce.
 *
 * Dalla scheda, «Duplica» fa una porta nuova: il riquadro lo dice (`copia`) e
 * da lì in poi si salva quella, senza toccare la porta di partenza.
 */
export type ModoRilievo = 'nuova' | 'scheda' | 'copia' | 'lavoro';

/**
 * `lavoro`: il piano delle strisce delle porte, dentro il piano di taglio. Si
 * passano le porte da tagliare a strisce e le scelte salvate; ogni modifica
 * torna con `onPiano` (scelte + riepilogo per il PDF).
 */
export interface OpzioniLavoro {
  portaIds: ID[];
  piano?: Record<string, unknown>;
  onPiano: (piano: Record<string, unknown>, riepilogo: RiepilogoStrisce | RiepilogoStrisce[] | null) => void;
}

export function RilievoPorta({
  progettoId,
  modo,
  portaId,
  fotoId,
  onSalvata,
  onChiudi,
  lavoro,
  materialeId
}: {
  progettoId: ID;
  /** il materiale della porta nuova; una copia, senza, tiene quello della porta di partenza */
  materialeId?: ID;
  modo: ModoRilievo;
  portaId?: ID;
  /** foto da cui si rileva (diventa la foto del rilievo della porta nuova) */
  fotoId?: ID;
  /** `nuova` vero se la porta è stata creata adesso (e non aggiornata) */
  onSalvata?: (porta: Porta, nuova: boolean) => void;
  onChiudi: () => void;
  lavoro?: OpzioniLavoro;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [pdf, setPdf] = useState<{ blob: Blob; nome: string } | null>(null);
  /**
   * Cosa si perderebbe uscendo adesso: la porta, le foto cambiate di una porta
   * già salvata, o non si sa (`muto`: il rilievo non ha risposto).
   */
  const [chiedi, setChiedi] = useState<'porta' | 'foto' | 'muto' | null>(null);
  const [titolo, setTitolo] = useState('Rilievo porta');
  /**
   * LE FOTO DELLA PORTA (collage A4): `null` finché non si toccano. Una porta
   * nuova comincia da qui; le altre le riaprono dal pulsante «Foto».
   */
  const [scatti, setScatti] = useState<ScattiPorta | null>(modo === 'nuova' ? { dettagli: [] } : null);
  const [mostraFoto, setMostraFoto] = useState(modo === 'nuova');
  /** foto cambiate e non ancora nel collage salvato */
  const fotoDaSalvare = useRef(false);
  const scattiCorrenti = useRef(scatti);
  scattiCorrenti.current = scatti;
  // la porta di questa apertura: dopo il primo salvataggio, aggiornarla
  const corrente = useRef<ID | null>(modo === 'scheda' ? portaId ?? null : null);
  /** la porta da cui nasce la copia: ne tiene famiglia e materiali */
  const origineCopia = useRef<ID | null>(modo === 'copia' ? portaId ?? null : null);
  /** il riquadro si è presentato: prima non c'è niente da perdere */
  const pronta = useRef(false);
  /** in attesa di sapere se la porta ha modifiche (vedi `chiudi`) */
  const attesaStato = useRef(0);
  /**
   * UN SALVATAGGIO ALLA VOLTA. Due tocchi su «Salva porta» arrivano prima che
   * la porta nuova abbia il suo id: in fila, il secondo aggiorna la prima
   * invece di farne un'altra. Vale anche per le foto, che ci mettono di più.
   */
  const fila = useRef<Promise<unknown>>(Promise.resolve());
  const inFila = <T,>(lavoroDaFare: () => Promise<T>): Promise<T> => {
    const esito = fila.current.then(lavoroDaFare);
    fila.current = esito.catch(() => undefined);
    return esito;
  };
  const callback = useRef({ onSalvata, onChiudi, lavoro, materialeId });
  callback.current = { onSalvata, onChiudi, lavoro, materialeId };

  /**
   * Compone e salva il collage, se le foto sono cambiate dall'ultima volta.
   * Falso se non ci è riuscita: le foto restano da salvare.
   */
  const salvaFoto = async (porta: Porta): Promise<boolean> => {
    const s = scattiCorrenti.current;
    if (!fotoDaSalvare.current || !s) return true;
    try {
      if (contaScatti(s) === 0) {
        await salvaCollagePorta(porta, null);
      } else {
        const c = await componiCollage(s, porta.nome);
        const dati = await importaFoto(c.blob, c.altezza);
        await salvaCollagePorta(porta, {
          origine: dati.origine,
          origineTipo: dati.origineTipo,
          miniatura: dati.miniatura,
          miniaturaTipo: dati.miniaturaTipo,
          larghezzaPx: dati.larghezzaPx,
          altezzaPx: dati.altezzaPx,
          dataScatto: Date.now(),
          collagePorta: { portaId: porta.id, aree: c.aree }
        });
      }
      // cambiate ancora mentre si componeva il foglio: sono da salvare di nuovo
      if (scattiCorrenti.current === s) fotoDaSalvare.current = false;
      return true;
    } catch (e) {
      console.error(e);
      mostraToast('errore', 'Le foto della porta non sono state salvate. Riprova da «Foto».');
      return false;
    }
  };
  const salvaFotoRef = useRef(salvaFoto);
  salvaFotoRef.current = salvaFoto;

  useEffect(() => {
    const manda = (msg: Record<string, unknown>) =>
      frame.current?.contentWindow?.postMessage(
        { destinazione: 'rilievo-porta', ...msg },
        window.location.origin
      );
    // porte, quantità, kit o strisce e scelte del piano di taglio: il PDF di
    // montaggio aperto da qui dice gli stessi rotoli del piano di taglio
    const elenco = async () => {
      const ctx = await contestoPorte(progettoId);
      // il collage delle foto va in fondo alle istruzioni fatte da qui
      const collage = await collagePorteProgetto(progettoId);
      return {
        porte: ctx.porte,
        piano: ctx.sezione?.piano ?? null,
        perIframe: ctx.perRilievo.map((p) => {
          const f = collage.get(p.id);
          return { ...p, qty: Math.max(1, p.qty), ...(f ? { foto: blobOrigine(f) } : {}) };
        })
      };
    };
    const salva = async (m: Record<string, unknown>) => {
      const id = (corrente.current ?? null) as ID | null;
      // una copia («Simile», «Duplica») resta nella famiglia della porta di partenza
      const origine = !id && origineCopia.current ? await leggiPorta(origineCopia.current) : undefined;
      const porta = await salvaPorta({
        famiglia: origine ? (origine.famiglia ?? origine.id) : undefined,
        firma: typeof m.firma === 'string' ? m.firma : undefined,
        id,
        progettoId,
        descrizione: String(m.descrizione ?? ''),
        config: m.config,
        righe: (m.righe as Porta['righe']) ?? [],
        fotoRilievoId: fotoId ?? null,
        materialeId: callback.current.materialeId ?? origine?.materialeId,
        materiali: origine?.materiali,
        latiDiversi: m.latiDiversi === true,
        coloriAnta: m.coloriAnta === true
      });
      corrente.current = porta.id;
      setTitolo(porta.nome);
      await salvaFotoRef.current(porta);
      const { perIframe } = await elenco();
      manda({ tipo: 'salvata', id: porta.id, nome: porta.nome, porte: perIframe });
      callback.current.onSalvata?.(porta, !id);
    };
    /** «Duplica» nella scheda: da qui in poi si lavora su un'altra porta */
    const copia = async () => {
      const da = corrente.current;
      const porta = da ? await leggiPorta(da) : undefined;
      if (!da || !porta) return;
      // le foto cambiate fin qui sono della porta di partenza; se non si
      // salvano se ne occupa l'avviso, ma non finiscono sulla copia
      await salvaFotoRef.current(porta);
      fotoDaSalvare.current = false;
      origineCopia.current = da;
      corrente.current = null;
      setScatti(null);
      setTitolo(`Copia di ${porta.nome}`);
    };
    const ascolta = async (ev: MessageEvent) => {
      if (ev.origin !== window.location.origin || ev.source !== frame.current?.contentWindow) return;
      const m = ev.data as { sorgente?: string; tipo?: string; [k: string]: unknown };
      if (!m || m.sorgente !== 'rilievo-porta') return;
      if (m.tipo === 'pronta') {
        pronta.current = true;
        const { porte, perIframe, piano } = await elenco();
        const p = porte.find((x) => x.id === portaId);
        if (modo === 'lavoro') {
          const l = callback.current.lavoro;
          setTitolo('Porte a strisce · bobine');
          manda({
            tipo: 'apri',
            modo,
            porte: perIframe.filter((x) => l?.portaIds.includes(x.id)),
            piano: l?.piano ?? null
          });
          return;
        }
        setTitolo(
          modo === 'scheda' && p ? p.nome : modo === 'copia' && p ? `Copia di ${p.nome}` : 'Rilievo porta'
        );
        manda({ tipo: 'apri', modo, id: portaId ?? null, porte: perIframe, piano });
      } else if (m.tipo === 'copia') {
        await inFila(copia);
      } else if (m.tipo === 'salva') {
        // il motivo l'ha già detto l'archivio: la scheda deve solo sapere che
        // la porta è ancora da salvare
        await inFila(() => salva(m)).catch((e) => {
          console.error(e);
          manda({ tipo: 'non-salvata' });
        });
      } else if (m.tipo === 'piano' && m.piano && typeof m.piano === 'object') {
        callback.current.lavoro?.onPiano(
          m.piano as Record<string, unknown>,
          (m.riepilogo as RiepilogoStrisce | RiepilogoStrisce[] | null) ?? null
        );
      } else if (m.tipo === 'file' && m.blob instanceof Blob) {
        setPdf({ blob: m.blob, nome: String(m.nome ?? 'Istruzioni montaggio').replace(/\.pdf$/i, '') });
      } else if (m.tipo === 'stato') {
        window.clearTimeout(attesaStato.current);
        if (m.modificata) setChiedi('porta');
        else callback.current.onChiudi();
      }
    };
    const ricevi = (ev: MessageEvent) =>
      void ascolta(ev).catch((e) => {
        console.error(e);
        mostraToast('errore', 'Le porte del progetto non si leggono. Chiudi e riprova.');
      });
    window.addEventListener('message', ricevi);
    return () => {
      window.removeEventListener('message', ricevi);
      window.clearTimeout(attesaStato.current);
    };
  }, [progettoId, modo, portaId, fotoId]);

  /** riapre le foto: quelle già nel collage della porta si ritagliano da lì */
  const apriFoto = async () => {
    if (!scatti) {
      let iniziali: ScattiPorta = { dettagli: [] };
      // una copia («Simile», «Duplica») è un'altra porta: le foto si rifanno
      const id = corrente.current;
      if (id) {
        const f = await collageDellaPorta({ id, progettoId });
        if (f?.collagePorta) {
          try {
            iniziali = await scattiDaCollage(blobOrigine(f), f.collagePorta.aree);
          } catch {
            // collage illeggibile: si ricomincia
          }
        }
      }
      setScatti(iniziali);
    }
    setMostraFoto(true);
  };
  /** chiude le foto: su una porta già salvata il collage si aggiorna subito */
  const fineFoto = async (): Promise<boolean> => {
    setMostraFoto(false);
    if (!corrente.current || !fotoDaSalvare.current) return true;
    return inFila(async () => {
      const id = corrente.current;
      const porta = id ? await leggiPorta(id) : undefined;
      if (!porta || !fotoDaSalvare.current) return true;
      const salvate = await salvaFotoRef.current(porta);
      if (salvate) mostraToast('successo', `Foto di ${porta.nome} salvate nel progetto.`);
      return salvate;
    });
  };

  const chiudi = async () => {
    // un salvataggio in corso si lascia finire: dopo si sa cosa manca davvero
    await Promise.race([fila.current, new Promise((r) => setTimeout(r, 4000))]);
    // foto scattate per una porta non ancora salvata, o cambiate su una porta
    // già salvata senza «Fatto»: si perderebbero
    if (fotoDaSalvare.current && corrente.current) return setChiedi('foto');
    if (fotoDaSalvare.current && contaScatti(scattiCorrenti.current ?? { dettagli: [] }) > 0) return setChiedi('porta');
    chiudiPorta();
  };
  /** chiede al rilievo se la porta ha modifiche; se non risponde lo decide chi guarda */
  const chiudiPorta = () => {
    const w = frame.current?.contentWindow;
    if (!w || !pronta.current) return onChiudi();
    window.clearTimeout(attesaStato.current);
    // il piano delle strisce si salva a ogni modifica: l'ultima parte con la risposta
    attesaStato.current = window.setTimeout(
      () => (modo === 'lavoro' ? callback.current.onChiudi() : setChiedi('muto')),
      1500
    );
    w.postMessage({ destinazione: 'rilievo-porta', tipo: 'stato' }, window.location.origin);
  };

  return (
    <div className="rilievo-porta" role="dialog" aria-label={titolo}>
      <div className="rilievo-porta-barra">
        <strong>{mostraFoto ? `Foto · ${titolo}` : titolo}</strong>
        <span className="riga-strumenti">
          {modo !== 'lavoro' && !mostraFoto && (
            <button className="btn" onClick={() => void apriFoto()} aria-label="Foto della porta">
              <Icona nome="fotocamera" dimensione={18} /> Foto
              {scatti && contaScatti(scatti) > 0 ? ` (${contaScatti(scatti)})` : ''}
            </button>
          )}
          <button className="btn" onClick={() => void chiudi()} aria-label="Chiudi il rilievo porta">
            <Icona nome="chiudi" dimensione={18} /> Chiudi
          </button>
        </span>
      </div>
      <div className="rilievo-porta-corpo">
        <iframe ref={frame} src="/rilievo-porta.html?ospite" title="Rilievo porta" />
        {mostraFoto && scatti && (
          <FotoPorta
            scatti={scatti}
            onCambia={(cambia) => {
              fotoDaSalvare.current = true;
              setScatti((s) => cambia(s ?? { dettagli: [] }));
            }}
            onAvanti={() => void fineFoto()}
            testoAvanti={corrente.current ? 'Fatto' : 'Avanti: il rilievo'}
          />
        )}
      </div>
      {chiedi === 'foto' && (
        <Modale titolo="Salvare le foto?" onChiudi={() => setChiedi(null)} centro>
          <p>Le foto di {titolo} sono cambiate e non sono ancora nel progetto.</p>
          <div className="riga-pulsanti">
            <button className="btn" onClick={() => setChiedi(null)}>
              Resta
            </button>
            <button
              className="btn pericolo"
              onClick={() => {
                setChiedi(null);
                fotoDaSalvare.current = false;
                chiudiPorta();
              }}
            >
              Non salvarle
            </button>
            <button
              className="btn primario"
              onClick={async () => {
                setChiedi(null);
                if (await fineFoto()) chiudiPorta();
              }}
            >
              Salva le foto
            </button>
          </div>
        </Modale>
      )}
      {(chiedi === 'porta' || chiedi === 'muto') && (
        <Modale titolo="Uscire senza salvare?" onChiudi={() => setChiedi(null)} centro>
          <p>
            {chiedi === 'muto'
              ? 'Il rilievo non risponde: se ci sono modifiche non salvate, uscendo si perdono.'
              : 'La porta ha modifiche non salvate. Uscendo si perdono.'}
          </p>
          <div className="riga-pulsanti">
            <button className="btn" onClick={() => setChiedi(null)}>
              Resta
            </button>
            <button className="btn pericolo" onClick={onChiudi}>
              Esci senza salvare
            </button>
          </div>
        </Modale>
      )}
      {pdf && (
        <ModaleAnteprimaPdf
          blob={pdf.blob}
          titolo={pdf.nome}
          nomeFile={pdf.nome}
          onChiudi={() => setPdf(null)}
        />
      )}
    </div>
  );
}
