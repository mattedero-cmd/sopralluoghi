/**
 * LA PANORAMICA, DALLO SCATTO ALLA FOTO.
 *
 * Tutto in una schermata sola, senza passare per la galleria del telefono:
 * si apre la fotocamera, si scatta quello che serve, si sceglie cosa tenere,
 * l'app cuce, e alla fine si ritaglia. Gli scatti non passano mai
 * dall'archivio: quelli che non si tengono non sono mai esistiti.
 */

import { useEffect, useRef, useState } from 'react';
import { Icona } from './Icona';
import { ConfermaDialog, type RichiestaConferma } from './comuni';
import {
  apriDritta,
  cuciPanoramica,
  CucituraFallita,
  inOrdineDiScatto,
  libera,
  raddrizza,
  riquadroPieno,
  sovrapposizioneFra
} from '../utils/cucitura';
import type { Punto } from '../db/types';
import {
  maniglieDeiLatiQuad,
  quadConLato,
  quadConVertice,
  quadSano,
  type Lato,
  type Quad
} from '../geometry/ritaglio';
import { mostraToast } from '../state/toast';

/** com'è andato l'ultimo scatto, rispetto ai suoi vicini nella fila */
interface Aggancio {
  /** di quale scatto si parla */
  id: string;
  attesa: boolean;
  /** quanto si sovrappone a quello prima; null = non si aggancia */
  quanta: number | null;
  /** solo per lo scatto messo in un buco: arriva fino a quello dopo? */
  finoAlDopo?: boolean;
}

/** il colore dell'avviso: verde se si sta larghi, rosso se non si aggancia */
function classeDellaPresa(p: Aggancio): string {
  if (p.attesa) return 'attesa';
  if (p.quanta === null) return 'male';
  if (p.quanta < 0.45) return 'male';
  if (p.quanta < 0.6 || p.finoAlDopo === false) return 'cosi';
  return 'bene';
}

interface Presa {
  id: string;
  blob: Blob;
  /** l'immagine piccola per le strisce: quella intera peserebbe cento volte tanto */
  mini: string;
  tenuta: boolean;
}

let prossimaPresa = 0;
const nuovaPresa = (blob: Blob, mini: string): Presa => ({
  id: `presa${++prossimaPresa}`,
  blob,
  mini,
  tenuta: true
});

/**
 * LO SCATTO IN PICCOLO, per le strisce e la griglia. Mostrare quello intero
 * vuol dire tenerlo aperto coi suoi dodici milioni di pixel: con una fila
 * lunga il telefono finisce la memoria e chiude l'app.
 */
export function miniaturaDi(immagine: CanvasImageSource, larghezza: number, altezza: number): string {
  const k = Math.min(1, 480 / Math.max(larghezza, altezza));
  const tela = document.createElement('canvas');
  tela.width = Math.max(1, Math.round(larghezza * k));
  tela.height = Math.max(1, Math.round(altezza * k));
  tela.getContext('2d')?.drawImage(immagine, 0, 0, tela.width, tela.height);
  const url = tela.toDataURL('image/jpeg', 0.75);
  libera(tela);
  return url;
}

/** SPEGNE la fotocamera: finché una traccia è viva il telefono la tiene accesa */
export function spegni(flusso: MediaStream | null | undefined): void {
  for (const t of flusso?.getTracks() ?? []) t.stop();
}

/** una traccia fermata non si riaccende più: la fotocamera va chiesta di nuovo */
export function eAccesa(flusso: MediaStream): boolean {
  return flusso.getVideoTracks().some((t) => t.readyState === 'live');
}

/** il telefono si è ripreso la fotocamera: una telefonata, un'altra app */
export const FOTOCAMERA_SPENTA =
  'La fotocamera si è spenta: succede quando arriva una telefonata o la prende un’altra app. Tocca «Riprova».';

type Fase = 'camera' | 'scelta' | 'lavoro' | 'ritaglio';

/**
 * ACCENDE LA FOTOCAMERA, e va chiamata DENTRO il gesto del dito.
 *
 * Su iPhone il permesso si chiede solo mentre l'attivazione dell'utente è
 * ancora valida: partendo da un effetto di React — che gira dopo che la
 * schermata è stata disegnata — il permesso risulta negato senza che nessuno
 * abbia chiesto niente. Per questo la richiesta parte dal `onClick` del
 * pulsante e la promessa viene passata di qua.
 */
export interface Obiettivo {
  deviceId: string;
  /** come si chiama sul telefono */
  etichetta: string;
  /** il numerino da mostrare: 0,5×, 1×, 5×… */
  segno: string;
  /** per metterli in ordine dal più largo al più stretto */
  ordine: number;
  /** true per il teleobiettivo, di cui il fattore non si sa finché non si sa */
  tele?: boolean;
}

/**
 * IL FATTORE DEL TELEOBIETTIVO, quando lo si è saputo.
 *
 * Non si può indovinare: sul 16 Pro è 5×, su altri modelli 2× o 3×, e il
 * sistema non lo dice. Scriverci un numero a caso sarebbe peggio che non
 * scriverne nessuno — chi misura si fida dei numeri che l'app stampa. Lo si
 * chiede una volta a chi il telefono ce l'ha in mano, e non si chiede più.
 */
const CHIAVE_TELE = 'panoramica.fattoreTele.';

export function fattoreTeleSalvato(deviceId: string): number | null {
  try {
    const v = Number(localStorage.getItem(CHIAVE_TELE + deviceId));
    return Number.isFinite(v) && v > 1 ? v : null;
  } catch {
    return null;
  }
}

export function salvaFattoreTele(deviceId: string, fattore: number): void {
  try {
    localStorage.setItem(CHIAVE_TELE + deviceId, String(fattore));
  } catch {
    // niente memoria locale: si richiederà la prossima volta, pazienza
  }
}

/**
 * Il fattore che il SISTEMA dichiara, se lo dichiara.
 *
 * Alcuni telefoni espongono l'ingrandimento fra le capacità della traccia
 * video: quando c'è, è la verità e non c'è niente da chiedere a nessuno.
 */
export function fattoreDichiarato(flusso: MediaStream): number | null {
  const t = flusso.getVideoTracks()[0] as unknown as
    | { getCapabilities?: () => { zoom?: { max?: number } } }
    | undefined;
  const z = t?.getCapabilities?.().zoom;
  const max = z?.max;
  return typeof max === 'number' && max > 1 && max < 100 ? max : null;
}

/**
 * GLI OBIETTIVI POSTERIORI del telefono, con il loro numerino.
 *
 * Le etichette le scrive il sistema, nella lingua del telefono: si riconosce
 * l'ultra-grandangolo e il teleobiettivo dalle parole, e tutto il resto è il
 * grandangolo normale. Se il sistema non dà nomi — capita finché non si è
 * concesso il permesso — non c'è niente da scegliere e non si mostra nulla.
 */
export async function obiettiviPosteriori(): Promise<Obiettivo[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  const tutti = await navigator.mediaDevices.enumerateDevices().catch(() => []);
  return scegliObiettivi(tutti.filter((d) => d.kind === 'videoinput' && d.label));
}

/**
 * UNO PER OBIETTIVO VERO, non uno per voce dell'elenco.
 *
 * Il telefono non elenca le sue tre fotocamere: elenca anche le fotocamere
 * FINTE che le combinano — «posteriore», «posteriore doppia», «posteriore
 * tripla» — e sono tutte grandangolo. Prenderle per buone riempie la fila di
 * 1× identici e inutili (visto: 0,5× 1× 1× 1× 1× 2×). Si raggruppa allora per
 * ruolo, e di ogni ruolo si tiene UNA voce sola, preferendo l'obiettivo
 * fisico a quello composito.
 *
 * E il numerino del teleobiettivo non si inventa: sul 16 Pro è 5×, su altri
 * 2× o 3×, e il sistema non lo dice. Scriverci «2×» sarebbe una bugia
 * comoda — si scrive «Tele».
 */
export function scegliObiettivi(
  dispositivi: Array<{ deviceId: string; label: string }>
): Obiettivo[] {
  const davanti = /front|frontale|anteriore|face|selfie/i;
  const dietro = dispositivi.filter((d) => !davanti.test(d.label));
  const lista = dietro.length > 0 ? dietro : dispositivi;
  /** le fotocamere finte che ne combinano due o tre */
  const composita = /dual|triple|doppia|tripla|dual wide/i;

  const ruoli: Array<{ segno: string; ordine: number; quale: RegExp }> = [
    { segno: '0,5×', ordine: 0, quale: /ultra/i },
    { segno: 'Tele', ordine: 2, quale: /tele/i }
  ];
  const fuori: Obiettivo[] = [];
  const presi = new Set<string>();
  for (const r of ruoli) {
    const candidati = lista.filter((d) => r.quale.test(d.label));
    if (candidati.length === 0) continue;
    const scelto = candidati.find((d) => !composita.test(d.label)) ?? candidati[0];
    presi.add(scelto.deviceId);
    fuori.push({
      deviceId: scelto.deviceId,
      etichetta: scelto.label,
      segno: r.segno,
      ordine: r.ordine,
      tele: r.ordine === 2
    });
  }
  // IL GRANDANGOLO: tutto quello che resta, e qui la scelta conta. La voce
  // generica («Fotocamera posteriore», «Back Camera») è la fotocamera VIRTUALE
  // che cambia obiettivo da sola secondo la luce e la distanza: in una
  // panoramica cambierebbe focale fra uno scatto e l'altro senza dire niente.
  // Si preferisce quindi il grandangolo dichiarato, poi qualunque voce non
  // composita, e solo per ultimo la generica.
  const resto = lista.filter((d) => !presi.has(d.deviceId) && !/ultra|tele/i.test(d.label));
  const voto = (d: { label: string }) => {
    const fisico = /grandangolo|wide/i.test(d.label) && !composita.test(d.label);
    if (fisico) return 0;
    return composita.test(d.label) ? 2 : 1;
  };
  const grande = [...resto].sort((a, b) => voto(a) - voto(b))[0];
  if (grande) {
    fuori.push({ deviceId: grande.deviceId, etichetta: grande.label, segno: '1×', ordine: 1 });
  }
  // un obiettivo solo non è una scelta: non si mostra la fila
  if (fuori.length < 2) return [];
  return fuori
    .map((o) => {
      if (!o.tele) return o;
      const noto = fattoreTeleSalvato(o.deviceId);
      return noto ? { ...o, segno: `${String(noto).replace('.', ',')}×` } : o;
    })
    .sort((a, b) => a.ordine - b.ordine);
}

/**
 * La definizione con cui si APRE la fotocamera. Non è il massimo apposta:
 * chiedere dodici megapixel nell'istante in cui la fotocamera si accende è
 * il momento peggiore per farlo, e su iPhone la scheda si chiude. Il massimo
 * si chiede DOPO, a flusso avviato, con `allaMassimaDefinizione`.
 */
const APERTURA = 1920;
/** e questo è il massimo che si prova a ottenere, a preview già in piedi */
const MASSIMO = 4096;

export function chiediFotocamera(deviceId?: string): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    return Promise.reject(new Error('senza-fotocamera'));
  }
  const misura = { width: { ideal: APERTURA }, height: { ideal: APERTURA } };
  return navigator.mediaDevices.getUserMedia({
    video: deviceId
      ? { deviceId: { exact: deviceId }, ...misura }
      : { facingMode: { ideal: 'environment' }, ...misura },
    audio: false
  });
}

/**
 * ALZA LA DEFINIZIONE a flusso già avviato.
 *
 * Una panoramica serve a vedere PIÙ dettaglio, non meno: la definizione piena
 * la vogliamo. Ma chiederla all'accensione fa cadere Safari, quindi si accende
 * piano e si alza dopo, quando la preview è già in piedi. Se il telefono non
 * la dà, si resta con quella d'apertura e si scrive quanto si è ottenuto: è
 * un numero che chi misura ha il diritto di sapere.
 */
export async function allaMassimaDefinizione(flusso: MediaStream): Promise<void> {
  const t = flusso.getVideoTracks()[0];
  if (!t?.applyConstraints) return;
  try {
    await t.applyConstraints({ width: { ideal: MASSIMO }, height: { ideal: MASSIMO } });
  } catch {
    // il telefono non sale più di così: va benissimo lo stesso
  }
}

/** Il perché di un rifiuto, detto in modo che si possa rimediare. */
export function perchéNiente(e: unknown): string {
  const nome = e instanceof DOMException ? e.name : e instanceof Error ? e.message : '';
  if (nome === 'senza-fotocamera') {
    return 'Questo browser non dà accesso alla fotocamera. Serve una connessione sicura (https) e un browser recente.';
  }
  if (nome === 'NotAllowedError' || nome === 'SecurityError') {
    return 'Permesso della fotocamera negato. Su iPhone: tocca «aA» nella barra dell’indirizzo → Impostazioni sito web → Fotocamera → Consenti. Se hai aggiunto l’app alla schermata Home, il permesso si chiede una volta sola: togli l’icona e riaggiungila.';
  }
  if (nome === 'NotFoundError' || nome === 'OverconstrainedError') {
    return 'Nessuna fotocamera trovata su questo dispositivo.';
  }
  if (nome === 'NotReadableError' || nome === 'AbortError') {
    return 'La fotocamera è occupata da un’altra app: chiudila e riprova.';
  }
  return 'Fotocamera non disponibile.';
}

export function Panoramica({
  richiesta,
  onFatta,
  onChiudi
}: {
  /** la fotocamera già chiesta nel gesto del dito, se si è potuto */
  richiesta: Promise<MediaStream> | null;
  /** la panoramica finita: si salva fuori di qui */
  onFatta: (blob: Blob, scatti: number, larghezza: number, altezza: number) => Promise<void>;
  onChiudi: () => void;
}) {
  const [fase, setFase] = useState<Fase>('camera');
  const [prese, setPrese] = useState<Presa[]>([]);
  const [fotocamera, setFotocamera] = useState(richiesta);
  /** lo scatto che non si aggancia: i prossimi vanno messi davanti a lui */
  const [staccato, setStaccato] = useState<string | null>(null);
  const [conferma, setConferma] = useState<RichiestaConferma | null>(null);
  const [lavoro, setLavoro] = useState({ quota: 0, cosa: '' });
  const [cucita, setCucita] = useState<{
    url: string;
    w: number;
    h: number;
    scatti: number;
    copertura: { dati: Uint8ClampedArray; larghezza: number; altezza: number } | null;
  } | null>(null);

  // l'indirizzo della panoramica va liberato, o resta in memoria per tutta la sessione
  const indirizzo = cucita?.url;
  useEffect(() => (indirizzo ? () => URL.revokeObjectURL(indirizzo) : undefined), [indirizzo]);

  const scelte = prese.filter((p) => p.tenuta);

  /** in fondo alla fila, o nel buco se ce n'è uno */
  const aggiungi = (p: Presa) =>
    setPrese((v) => {
      const dove = v.findIndex((x) => x.id === staccato);
      return dove < 0 ? [...v, p] : [...v.slice(0, dove), p, ...v.slice(dove)];
    });

  /**
   * ANCORA UNO SCATTO. La fotocamera si chiede di nuovo, e si chiede QUI nel
   * gesto del dito: quella di prima si è spenta uscendo dal mirino, e una
   * fotocamera spenta non si riaccende.
   */
  const ancora = () => {
    const nuova = chiediFotocamera();
    // il rifiuto lo racconta il mirino
    nuova.catch(() => {});
    setFotocamera(nuova);
    setFase('camera');
  };

  /** gli scatti non sono salvati da nessuna parte: prima di buttarli si chiede */
  const annulla = () => {
    if (prese.length === 0) {
      onChiudi();
      return;
    }
    setConferma({
      titolo: prese.length === 1 ? 'Butto via lo scatto?' : `Butto via i ${prese.length} scatti?`,
      messaggio: 'Non sono ancora nel sopralluogo: uscendo adesso si perdono.',
      testoConferma: 'Butta via',
      onConferma: onChiudi
    });
  };

  const cuci = async () => {
    if (scelte.length < 2) {
      mostraToast('info', 'Servono almeno due scatti per una panoramica.');
      return;
    }
    setFase('lavoro');
    try {
      const esito = await cuciPanoramica(
        scelte.map((s) => s.blob),
        {
          avanzamento: (quota, cosa) => setLavoro({ quota, cosa }),
          numeri: scelte.map((s) => prese.indexOf(s) + 1)
        }
      );
      setStaccato(null);
      setCucita({
        url: URL.createObjectURL(esito.blob),
        w: esito.larghezza,
        h: esito.altezza,
        scatti: esito.scatti,
        copertura: esito.copertura
      });
      mostraToast(
        'successo',
        `Cucita: ${esito.larghezza}×${esito.altezza} px, giunzioni entro ` +
          `${Math.max(...esito.errori).toFixed(1)} px.`
      );
      setFase('ritaglio');
    } catch (e) {
      mostraToast(
        'errore',
        e instanceof CucituraFallita
          ? e.message
          : 'Panoramica non riuscita: una foto non si apre, o la memoria del telefono non basta. Prova con meno scatti.'
      );
      const rotto = e instanceof CucituraFallita ? e.rotturaA : undefined;
      setStaccato(rotto === undefined ? null : scelte[rotto].id);
      setFase('scelta');
    }
  };

  return (
    <div className="pano-schermo">
      <ConfermaDialog richiesta={conferma} onChiudi={() => setConferma(null)} />
      {fase === 'camera' && (
        <Fotocamera
          richiesta={fotocamera}
          prese={prese}
          staccato={staccato}
          onScatto={aggiungi}
          onTogli={(id) => setPrese((v) => v.filter((p) => p.id !== id))}
          onFine={() => setFase(prese.length >= 2 ? 'scelta' : 'camera')}
          onAnnulla={annulla}
        />
      )}

      {fase === 'scelta' && (
        <Scelta
          prese={prese}
          staccato={staccato}
          onCambia={(i) =>
            setPrese((v) => v.map((p, k) => (k === i ? { ...p, tenuta: !p.tenuta } : p)))
          }
          onAncora={ancora}
          onCuci={() => void cuci()}
          onAnnulla={annulla}
        />
      )}

      {fase === 'lavoro' && (
        <div className="pano-lavoro">
          <h2>Cucio la panoramica</h2>
          <p className="aiuto">{lavoro.cosa}…</p>
          <div className="barra-avanzamento">
            <div className="riempimento" style={{ width: `${Math.round(lavoro.quota * 100)}%` }} />
          </div>
        </div>
      )}

      {fase === 'ritaglio' && cucita && (
        <Ritaglio
          url={cucita.url}
          larghezza={cucita.w}
          altezza={cucita.h}
          copertura={cucita.copertura}
          onFatto={async (blob, w, h) => {
            await onFatta(blob, cucita.scatti, w, h);
            onChiudi();
          }}
          onIndietro={() => {
            setCucita(null);
            setFase('scelta');
          }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 1. La fotocamera
// ---------------------------------------------------------------------------

function Fotocamera({
  richiesta,
  prese,
  staccato,
  onScatto,
  onTogli,
  onFine,
  onAnnulla
}: {
  richiesta: Promise<MediaStream> | null;
  prese: Presa[];
  staccato: string | null;
  onScatto: (p: Presa) => void;
  onTogli: (id: string) => void;
  onFine: () => void;
  onAnnulla: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const flusso = useRef<MediaStream | null>(null);
  const [pronta, setPronta] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [misura, setMisura] = useState<string>('');
  const [scattando, setScattando] = useState(false);
  const [obiettivi, setObiettivi] = useState<Obiettivo[]>([]);
  const [attivo, setAttivo] = useState<string | null>(null);
  /** il teleobiettivo di cui non si sa ancora l'ingrandimento */
  const [chiediTele, setChiediTele] = useState<string | null>(null);
  const galleria = useRef<HTMLInputElement>(null);
  /** quanto l'ultimo scatto si sovrappone al precedente: si guarda subito */
  const [presa, setPresa] = useState<Aggancio | null>(null);
  /** di quale scatto si aspetta il conto: quello di prima può finire dopo */
  const inConto = useRef('');
  const montata = useRef(true);

  // la fila intorno al prossimo scatto: chi ha prima, e chi ha dopo se va in un buco
  const buco = prese.findIndex((p) => p.id === staccato);
  const vicinoPrima = [...(buco < 0 ? prese : prese.slice(0, buco))].reverse().find((p) => p.tenuta);
  const vicinoDopo = buco < 0 ? undefined : prese.slice(buco).find((p) => p.tenuta);
  const numeroDi = (p: Presa) => prese.indexOf(p) + 1;

  const mostraMisura = (s: MediaStream) => {
    const g = s.getVideoTracks()[0]?.getSettings();
    if (g?.width && g?.height) setMisura(`${g.width}×${g.height}`);
    if (g?.deviceId) setAttivo(g.deviceId);
  };

  const attacca = async (s: MediaStream) => {
    // arrivata a mirino già chiuso: se non si spegne qui non la spegne nessuno
    if (!montata.current) {
      spegni(s);
      return;
    }
    spegni(flusso.current);
    flusso.current = s;
    s.getVideoTracks()[0]?.addEventListener('ended', () => {
      if (flusso.current !== s || !montata.current) return;
      setPronta(false);
      setErrore(FOTOCAMERA_SPENTA);
    });
    if (video.current) {
      video.current.srcObject = s;
      await video.current.play().catch(() => {});
    }
    mostraMisura(s);
    setErrore(null);
    setPronta(true);
    // i nomi degli obiettivi il sistema li dà solo dopo il permesso
    setObiettivi(await obiettiviPosteriori());
    // e solo adesso, con la preview già in piedi, si chiede la definizione
    // piena: chiederla all'accensione fa cadere la scheda su iPhone
    await allaMassimaDefinizione(s);
    if (flusso.current !== s) return;
    mostraMisura(s);
    // IL FATTORE DEL TELEOBIETTIVO: prima si guarda se il sistema lo dichiara,
    // e allora è verità; se non lo dichiara e non lo si è già saputo, lo si
    // chiede una volta a chi il telefono ce l'ha in mano
    const id = s.getVideoTracks()[0]?.getSettings().deviceId;
    const suo = obiettivi.find((o) => o.deviceId === id) ?? (await obiettiviPosteriori()).find((o) => o.deviceId === id);
    if (id && suo?.tele && !fattoreTeleSalvato(id)) {
      const dichiarato = fattoreDichiarato(s);
      if (dichiarato) {
        salvaFattoreTele(id, Math.round(dichiarato * 10) / 10);
        setObiettivi(await obiettiviPosteriori());
      } else {
        setChiediTele(id);
      }
    }
  };

  /**
   * CAMBIA OBIETTIVO. Si può solo PRIMA del primo scatto: mescolare un
   * ultra-grandangolo e un teleobiettivo nella stessa panoramica si può
   * cucire — le due viste restano legate da un'omografia — ma un pezzo
   * verrebbe da un decimo dei pixel dell'altro, e in quel pezzo le misure
   * varrebbero un decimo. Meglio impedirlo che spiegarlo dopo.
   */
  const cambiaObiettivo = async (deviceId: string) => {
    if (prese.length > 0 || deviceId === attivo) return;
    setPronta(false);
    try {
      await attacca(await chiediFotocamera(deviceId));
    } catch (e) {
      setErrore(perchéNiente(e));
    }
  };

  useEffect(() => {
    let vivo = true;
    montata.current = true;
    if (!richiesta) {
      setErrore(perchéNiente(new Error('senza-fotocamera')));
      return;
    }
    richiesta
      .then(async (s) => {
        if (!vivo) {
          spegni(s);
          return;
        }
        await attacca(eAccesa(s) ? s : await chiediFotocamera());
      })
      .catch((e) => {
        if (vivo) setErrore(perchéNiente(e));
      });
    return () => {
      vivo = false;
      montata.current = false;
      spegni(flusso.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [richiesta]);

  /** RIPROVA, questa volta con il dito ancora sul vetro: è ciò che iOS vuole */
  const riprova = async () => {
    try {
      await attacca(await chiediFotocamera());
    } catch (e) {
      setErrore(perchéNiente(e));
    }
  };

  const scatta = async () => {
    const v = video.current;
    if (!v || !v.videoWidth || scattando) return;
    setScattando(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = v.videoWidth;
      canvas.height = v.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(v, 0, 0);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.94));
      if (!blob) return;
      const nuova = nuovaPresa(blob, miniaturaDi(canvas, canvas.width, canvas.height));
      libera(canvas);
      onScatto(nuova);
      // SI GUARDA SUBITO se questo scatto si aggancia al precedente, e quanto.
      // Dopo, a casa, non si può più rimediare: qui basta rifarlo mezzo passo
      // indietro. Il conto gira per conto suo e non blocca l'otturatore.
      if (vicinoPrima) {
        const { id } = nuova;
        inConto.current = id;
        const mostra = (a: Aggancio | null) => {
          if (inConto.current === id) setPresa(a);
        };
        mostra({ id, attesa: true, quanta: null });
        void (async () => {
          const quanta = await sovrapposizioneFra(vicinoPrima.blob, blob);
          const finoAlDopo =
            quanta !== null && vicinoDopo
              ? (await sovrapposizioneFra(blob, vicinoDopo.blob)) !== null
              : undefined;
          mostra({ id, attesa: false, quanta, finoAlDopo });
        })().catch(() => mostra(null));
      }
    } finally {
      setTimeout(() => setScattando(false), 250);
    }
  };

  /**
   * DAL RULLINO: la panoramica si fa anche con foto già scattate.
   *
   * Serve più spesso di quanto sembri — la fotocamera del telefono scatta
   * meglio della nostra, e capita di trovarsi le foto già fatte da un
   * sopralluogo di ieri. Prima ci si arrivava solo se la fotocamera NON si
   * apriva: un ripiego nascosto dentro un errore.
   *
   * E si rimettono in fila da sole. Il rullino le consegna nell'ordine in cui
   * le hai TOCCATE, non in quello in cui le hai fatte: basta sbagliare un
   * tocco e la cucitura si rifiuta dicendo che la seconda non si aggancia
   * alla prima. L'ora dello scatto è scritta dentro ogni foto, e per una
   * panoramica l'ordine del tempo È l'ordine della fila. Chi non ce l'ha
   * resta dov'era.
   */
  const daGalleria = async (files: File[]) => {
    let guaste = 0;
    for (const f of await inOrdineDiScatto(files)) {
      const aperta = await apriDritta(f).catch(() => null);
      if (!aperta) {
        guaste++;
        continue;
      }
      onScatto(nuovaPresa(f, miniaturaDi(aperta.immagine, aperta.larghezza, aperta.altezza)));
      libera(aperta.immagine);
    }
    if (guaste > 0) {
      mostraToast(
        'errore',
        guaste === 1
          ? 'Una delle foto non si apre: l’ho lasciata fuori.'
          : `${guaste} foto non si aprono: le ho lasciate fuori.`
      );
    }
  };

  /** quello che c'è da sapere sull'ultimo scatto, detto in modo da poterci rimediare */
  const diceLaPresa = (p: Aggancio): string => {
    if (p.attesa) return 'Controllo la sovrapposizione…';
    if (p.quanta === null) return 'Questo scatto NON si aggancia al precedente: rifallo più vicino.';
    const quanta = Math.round(p.quanta * 100);
    if (p.finoAlDopo === false && vicinoDopo) {
      return `Si aggancia, ma non arriva ancora allo scatto ${numeroDi(vicinoDopo)}: fanne un altro più avanti.`;
    }
    if (p.finoAlDopo) return 'Il buco è chiuso: tocca «Fine».';
    if (p.quanta < 0.45) return `Poca sovrapposizione (${quanta}%): torna indietro di mezzo passo.`;
    if (p.quanta < 0.6) {
      return `Sovrapposizione ${quanta}%: stringi il passo, su una fila lunga si vede.`;
    }
    return `Buona sovrapposizione (${quanta}%).`;
  };

  return (
    <>
      <div className="pano-mirino">
        <video ref={video} playsInline muted autoPlay />
        {errore && (
          <div className="pano-errore">
            <p>{errore}</p>
            <div className="riga-pulsanti" style={{ justifyContent: 'center', marginTop: 14 }}>
              <button className="btn primario" onClick={() => void riprova()}>
                <Icona nome="fotocamera" dimensione={18} /> Riprova
              </button>
              <button className="btn" onClick={() => galleria.current?.click()}>
                <Icona nome="immagine" dimensione={18} /> Dalla galleria
              </button>
            </div>
          </div>
        )}
        {!errore && !pronta && <div className="pano-errore">Accendo la fotocamera…</div>}
        {scattando && <div className="pano-lampo" />}
        {obiettivi.length > 1 && !errore && (
          <div className="pano-obiettivi">
            {obiettivi.map((o) => (
              <button
                key={o.deviceId}
                className={`pano-obiettivo${o.deviceId === attivo ? ' attivo' : ''}`}
                title={o.etichetta}
                disabled={prese.length > 0}
                onClick={() => void cambiaObiettivo(o.deviceId)}
              >
                {o.segno}
              </button>
            ))}
          </div>
        )}
        {chiediTele && (
          <div className="pano-chiedi">
            <p>Quanto ingrandisce questo obiettivo?</p>
            <div className="pano-chiedi-scelte">
              {[2, 2.5, 3, 5, 10].map((k) => (
                <button
                  key={k}
                  onClick={async () => {
                    salvaFattoreTele(chiediTele, k);
                    setChiediTele(null);
                    setObiettivi(await obiettiviPosteriori());
                  }}
                >
                  {String(k).replace('.', ',')}×
                </button>
              ))}
            </div>
            <button className="pano-chiedi-salta" onClick={() => setChiediTele(null)}>
              Non lo so
            </button>
          </div>
        )}
        {obiettivi.length > 1 && prese.length > 0 && (
          <div className="pano-obiettivi-bloccati">
            L’obiettivo si sceglie prima del primo scatto
          </div>
        )}
        {!errore && (
          <button className="pano-rullino" onClick={() => galleria.current?.click()}>
            <Icona nome="immagine" dimensione={17} /> Rullino
          </button>
        )}
        {presa && (
          <div className={`pano-presa ${classeDellaPresa(presa)}`}>
            {diceLaPresa(presa)}
            {!presa.attesa && presa.quanta === null && (
              <button
                onClick={() => {
                  onTogli(presa.id);
                  setPresa(null);
                }}
              >
                Toglilo, lo rifaccio
              </button>
            )}
          </div>
        )}
        {!presa && vicinoPrima && vicinoDopo && (
          <div className="pano-presa cosi">
            Inquadra a metà strada fra lo scatto {numeroDi(vicinoPrima)} e il {numeroDi(vicinoDopo)}:
            va da solo al suo posto.
          </div>
        )}
      </div>

      <input
        ref={galleria}
        type="file"
        accept="image/*"
        multiple
        className="file-nascosto"
        onChange={(e) => {
          // i file si copiano PRIMA di azzerare il campo: svuotarlo svuota
          // anche la FileList, e la funzione asincrona non troverebbe niente
          const scelti = Array.from(e.target.files ?? []);
          e.target.value = '';
          void daGalleria(scelti);
        }}
      />

      <div className="pano-striscia">
        {prese.length === 0 ? (
          <span className="aiuto">
            Sovrapponi almeno DUE TERZI fra uno scatto e il successivo: è quello che tiene
            dritta una fila lunga. Davanti a una facciata piatta puoi camminare di lato; se
            invece inquadri roba vicina e roba lontana insieme, gira sui piedi senza spostarti.
            Con «Rullino» prendi foto già fatte, e si rimettono in fila da sole.
          </span>
        ) : (
          prese.map((p, i) => (
            <img key={p.id} src={p.mini} alt={`Scatto ${i + 1}`} className="pano-mini" />
          ))
        )}
      </div>

      <div className="pano-comandi">
        <button className="btn" onClick={onAnnulla}>
          Annulla
        </button>
        <button
          className="pano-otturatore"
          onClick={() => void scatta()}
          disabled={!pronta || !!errore}
          aria-label="Scatta"
        >
          <span />
        </button>
        <button className="btn primario" onClick={onFine} disabled={prese.length < 2}>
          Fine ({prese.length})
        </button>
      </div>
      {misura && <div className="pano-misura">Scatti da {misura} px</div>}
    </>
  );
}

// ---------------------------------------------------------------------------
// 2. La scelta
// ---------------------------------------------------------------------------

function Scelta({
  prese,
  staccato,
  onCambia,
  onAncora,
  onCuci,
  onAnnulla
}: {
  prese: Presa[];
  staccato: string | null;
  onCambia: (i: number) => void;
  onAncora: () => void;
  onCuci: () => void;
  onAnnulla: () => void;
}) {
  const tenuti = prese.filter((p) => p.tenuta).length;
  const rotto = prese.findIndex((p) => p.tenuta && p.id === staccato);
  return (
    <>
      <div className="pano-testa">
        <h2>Quali scatti tengo</h2>
        {rotto >= 0 ? (
          <p className="aiuto">
            <strong>Lo scatto {rotto + 1} non si aggancia a quelli prima.</strong> Se è venuto male
            toccalo, e resta fuori. Altrimenti manca un pezzo: con «Ancora» fanne uno a metà
            strada, che ne riprenda più di un terzo da tutte e due le parti — va da solo al suo
            posto. Davanti a un muro piatto puoi spostarti di lato; se nell’inquadratura c’è roba
            vicina e roba lontana insieme, gira sul posto.
          </p>
        ) : (
          <p className="aiuto">
            Tocca uno scatto per escluderlo. Quelli esclusi vengono buttati: non entrano
            nell’archivio. Devono restare in fila, da un capo all’altro.
          </p>
        )}
      </div>
      <div className="pano-griglia">
        {prese.map((p, i) => (
          <button
            key={p.id}
            className={`pano-scelta${p.tenuta ? ' tenuta' : ''}${
              p.tenuta && p.id === staccato ? ' staccata' : ''
            }`}
            onClick={() => onCambia(i)}
          >
            <img src={p.mini} alt={`Scatto ${i + 1}`} />
            <span className="pano-numero">{i + 1}</span>
            {p.tenuta && p.id === staccato && (
              <span className="pano-staccata">Non si aggancia</span>
            )}
            {p.tenuta && (
              <span className="pano-spunta">
                <Icona nome="check" dimensione={18} />
              </span>
            )}
          </button>
        ))}
      </div>
      <div className="pano-comandi">
        <button className="btn" onClick={onAnnulla}>
          Annulla
        </button>
        <button className="btn" onClick={onAncora}>
          <Icona nome="fotocamera" dimensione={18} /> Ancora
        </button>
        <button className="btn primario" onClick={onCuci} disabled={tenuti < 2}>
          Cuci ({tenuti})
        </button>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// 3. Il ritaglio
// ---------------------------------------------------------------------------

function Ritaglio({
  url,
  larghezza,
  altezza,
  copertura,
  onFatto,
  onIndietro
}: {
  url: string;
  larghezza: number;
  altezza: number;
  copertura: { dati: Uint8ClampedArray; larghezza: number; altezza: number } | null;
  onFatto: (blob: Blob, w: number, h: number) => Promise<void>;
  /** torna agli scatti: da lì si ricuce, o si esce */
  onIndietro: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const immagine = useRef<HTMLImageElement | null>(null);
  const [quad, setQuad] = useState<Quad | null>(null);
  /** cosa si sta trascinando: un angolo o un lato */
  const [preso, setPreso] = useState<{ cosa: 'angolo' | 'lato'; i: number } | null>(null);
  const [inCorso, setInCorso] = useState(false);
  const [vista, setVista] = useState({ scala: 1, x: 0, y: 0 });

  // il punto di partenza: il rettangolo più grande dentro la parte coperta
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      immagine.current = img;
      if (!copertura) {
        setQuad([
          { x: 0, y: 0 },
          { x: larghezza, y: 0 },
          { x: larghezza, y: altezza },
          { x: 0, y: altezza }
        ]);
        return;
      }
      const r = riquadroPieno(copertura.dati, copertura.larghezza, copertura.altezza);
      // la maschera è più piccola della foto: si riporta alla scala vera
      const kx = larghezza / copertura.larghezza;
      const ky = altezza / copertura.altezza;
      setQuad([
        { x: r.x * kx, y: r.y * ky },
        { x: (r.x + r.larghezza) * kx, y: r.y * ky },
        { x: (r.x + r.larghezza) * kx, y: (r.y + r.altezza) * ky },
        { x: r.x * kx, y: (r.y + r.altezza) * ky }
      ]);
    };
    img.src = url;
  }, [url, larghezza, altezza, copertura]);

  // come l'immagine sta nel riquadro: serve a convertire dito → pixel foto
  useEffect(() => {
    const misura = () => {
      const b = box.current?.getBoundingClientRect();
      if (!b) return;
      // un margine attorno: le maniglie dei quattro angoli devono restare
      // afferrabili anche quando il ritaglio arriva al bordo della foto
      const margine = 30;
      const scala = Math.min(
        (b.width - margine * 2) / larghezza,
        (b.height - margine * 2) / altezza
      );
      setVista({
        scala,
        x: (b.width - larghezza * scala) / 2,
        y: (b.height - altezza * scala) / 2
      });
    };
    misura();
    window.addEventListener('resize', misura);
    return () => window.removeEventListener('resize', misura);
  }, [larghezza, altezza]);

  const daSchermo = (e: React.PointerEvent): Punto => {
    const b = box.current!.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(larghezza, (e.clientX - b.left - vista.x) / vista.scala)),
      y: Math.max(0, Math.min(altezza, (e.clientY - b.top - vista.y) / vista.scala))
    };
  };

  const applica = async (tuttoIntero: boolean) => {
    if (!immagine.current || !quad) return;
    setInCorso(true);
    try {
      const scelto: Quad = tuttoIntero
        ? [
            { x: 0, y: 0 },
            { x: larghezza, y: 0 },
            { x: larghezza, y: altezza },
            { x: 0, y: altezza }
          ]
        : quad;
      const r = await raddrizza(immagine.current, larghezza, altezza, scelto);
      await onFatto(r.blob, r.larghezza, r.altezza);
    } catch (e) {
      mostraToast('errore', e instanceof Error ? e.message : 'Ritaglio non riuscito.');
      setInCorso(false);
    }
  };

  return (
    <>
      <div className="pano-testa">
        <h2>Ritaglia e raddrizza</h2>
        <p className="aiuto">
          <strong>Gli angoli</strong> mettono la prospettiva: portali sugli spigoli del muro e
          quel muro lo vedrai di fronte. <strong>I lati</strong> invece non la toccano: allargano
          o stringono l’inquadratura seguendo la fuga. Le misure restano valide comunque.
        </p>
      </div>
      <div
        className="pano-tela"
        ref={box}
        onPointerMove={(e) => {
          if (!preso || !quad) return;
          const p = daSchermo(e);
          if (preso.cosa === 'angolo') {
            const nuovo = quadConVertice(quad, preso.i, p);
            if (quadSano(nuovo)) setQuad(nuovo);
          } else {
            // il lato scivola seguendo la fuga: la prospettiva non si tocca
            const nuovo = quadConLato(quad, preso.i as Lato, p);
            if (nuovo) setQuad(nuovo);
          }
        }}
        onPointerUp={() => setPreso(null)}
        onPointerCancel={() => setPreso(null)}
      >
        <img
          src={url}
          alt="Panoramica"
          style={{
            position: 'absolute',
            left: vista.x,
            top: vista.y,
            width: larghezza * vista.scala,
            height: altezza * vista.scala
          }}
        />
        {quad && (
          <>
            <svg
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
              pointerEvents="none"
            >
              <polygon
                points={quad
                  .map((p) => `${p.x * vista.scala + vista.x},${p.y * vista.scala + vista.y}`)
                  .join(' ')}
                fill="rgba(47,129,247,0.12)"
                stroke="#2f81f7"
                strokeWidth={2}
              />
            </svg>
            {quad.map((p, i) => (
              <div
                key={`a${i}`}
                className={`pano-maniglia${
                  preso?.cosa === 'angolo' && preso.i === i ? ' presa' : ''
                }`}
                style={{
                  left: p.x * vista.scala + vista.x,
                  top: p.y * vista.scala + vista.y
                }}
                onPointerDown={(e) => {
                  (e.target as HTMLElement).setPointerCapture(e.pointerId);
                  setPreso({ cosa: 'angolo', i });
                }}
              />
            ))}
            {(maniglieDeiLatiQuad(quad) ?? []).map((p, i) => (
              <div
                key={`l${i}`}
                className={`pano-maniglia lato${i % 2 === 0 ? ' orizzontale' : ' verticale'}${
                  preso?.cosa === 'lato' && preso.i === i ? ' presa' : ''
                }`}
                style={{
                  left: p.x * vista.scala + vista.x,
                  top: p.y * vista.scala + vista.y
                }}
                onPointerDown={(e) => {
                  (e.target as HTMLElement).setPointerCapture(e.pointerId);
                  setPreso({ cosa: 'lato', i });
                }}
              />
            ))}
          </>
        )}
      </div>
      <div className="pano-comandi">
        <button className="btn" onClick={onIndietro} disabled={inCorso}>
          Indietro
        </button>
        <button className="btn" onClick={() => void applica(true)} disabled={inCorso}>
          Tieni tutta
        </button>
        <button
          className="btn primario"
          onClick={() => void applica(false)}
          disabled={inCorso || !quad}
        >
          <Icona nome="check" dimensione={18} /> {inCorso ? 'Salvo…' : 'Salva'}
        </button>
      </div>
    </>
  );
}
