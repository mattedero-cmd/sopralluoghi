import { useEffect, useMemo, useRef, useState } from 'react';
import type { Punto, Unita } from '../db/types';
import { Icona } from './Icona';
import { CampoNumero } from './CampoNumero';
import { applicaOmografia, omografiaSagoma, type Omografia } from '../geometry/omografia';
import { monotonoSullAsse, poligonoConvesso } from '../geometry/sagome';
import { bordiSagoma, fasciaSagoma, sagomaDiTaglioQuad } from '../geometry/formaQuadrilatera';
import {
  giuntiAutomatici,
  numeroMinimo,
  pannelliDi,
  sbordo,
  sormontoTotale,
  spostaGiunto,
  type AbbondanzeTelo,
  type AssePannelli,
  type Pannellizzazione,
  type VersoSormonto
} from '../geometry/pannelli';
import { formattaNumero } from '../utils/format';

/**
 * AMBIENTE DI PANNELLIZZAZIONE.
 *
 * Un telo più largo del rotolo si divide in più pezzi che in opera si
 * sormontano. Qui si decide tutto quello che conta — dove cade la giunzione,
 * quanto si sormonta e quale lembo sta sopra — e lo si VEDE: sulla foto del
 * sopralluogo la divisione si disegna in omografia, quindi anche su un
 * quadrilatero deformato dalla prospettiva le giunzioni cadono dove cadranno
 * davvero sul muro.
 *
 * L'ambiente è lo stesso per il sopralluogo e per il piano di taglio: cambia
 * solo se c'è una foto sotto. Le misure sono nell'unità di chi chiama, e non
 * vengono mai convertite qui.
 */

/** che cosa si sta dividendo */
export interface FormaDaPannellizzare {
  nome: string;
  /** misure DEL VETRO, senza abbondanze: è quello che si divide */
  larghezza: number;
  altezza: number;
  /**
   * Le abbondanze attorno al vetro. Stanno fuori dalla divisione — la
   * giunzione al centro cade al centro del vetro — ma entrano nella misura dei
   * teli di bordo, e quando sono asimmetriche i teli risultano diversi.
   */
  abbondanze?: { sinistra: number; destra: number; sopra: number; sotto: number };
  /**
   * LA SAGOMA VERA DEL VETRO, in coordinate reali: x da 0 a `larghezza`, y da
   * 0 a `altezza`, quattro angoli nello stesso verso di `prospettiva.punti`.
   *
   * Senza, l'elemento è un rettangolo. Con, è quello che si divide davvero:
   * su una finestra sotto falda la giunzione arriva fin sotto l'obliquo e il
   * telo che ne esce è un trapezio — disegnarlo rettangolare vorrebbe dire
   * far vedere un pezzo diverso da quello che si taglia.
   */
  vertici?: Punto[] | null;
  /**
   * LA SAGOMA DI TAGLIO: il vetro gonfiato delle abbondanze, lato per lato.
   *
   * Chi la conosce la passa, perché da cinque lati in su gonfiare «sopra,
   * sotto, a sinistra e a destra» non vuol dire niente: le abbondanze stanno
   * sui lati, e quali lati spostano lo sa soltanto chi ha letto le quote. Senza,
   * si gonfia il riquadro come si è sempre fatto per le forme a quattro angoli.
   */
  verticiTaglio?: Punto[] | null;
  /** etichetta dell'unità, per i testi (mm, cm, m) */
  unita: Unita;
  /**
   * Larghezza utile del supporto: nessun pannello può superarla. Quando si
   * conosce è lei a decidere quanti teli servono.
   */
  massimo?: number | null;
  /** da dove viene il massimo, per dirlo in chiaro (es. «bobina 137 cm») */
  fonteMassimo?: string;
  /**
   * Il quadrilatero sulla foto e la foto stessa: l'anteprima li usa per
   * mostrare la divisione in prospettiva. Senza, si disegna il rettangolo.
   */
  prospettiva?: { punti: Punto[]; immagine: CanvasImageSource } | null;
}

const MODI = [
  { id: 'fascia' as const, nome: 'Sfrutta la fascia' },
  { id: 'uguali' as const, nome: 'Parti uguali' }
];

/**
 * La sagoma vale se è un poligono convesso: quattro angoli come la finestra
 * sotto falda, ma anche tre come un triangolo di sottotetto. Convesso perché
 * il ritaglio a fasce conta su questo — una fascia di un poligono concavo
 * potrebbe uscire in due pezzi staccati, e un telo in due pezzi non è un telo.
 */
/**
 * La sagoma vale se è un poligono convesso — quattro angoli come la finestra
 * sotto falda, ma anche tre come un triangolo di sottotetto — oppure se, pur
 * rientrando, le sue fasce restano pezzi interi almeno su un verso: è il caso
 * del muro col gradino nel controsoffitto, che rientra sul gradino e si
 * divide benissimo in teli verticali. Su quale verso si possa dividere lo
 * dice `assoBuono` qui sotto, perché quello dipende dall'asse scelto.
 */
const sagomaValida = (punti: Punto[]) => {
  const v = punti.map((p): [number, number] => [p.x, p.y]);
  return poligonoConvesso(v) || monotonoSullAsse(v, 0) || monotonoSullAsse(v, 1);
};

/** su questo verso una fascia di questa sagoma esce in un pezzo solo? */
const assoBuono = (punti: Punto[], asse: AssePannelli) => {
  const v = punti.map((p): [number, number] => [p.x, p.y]);
  return poligonoConvesso(v) || monotonoSullAsse(v, asse === 'verticale' ? 0 : 1);
};

/** quanto vicino al giunto bisogna toccare per prenderlo, in pixel di schermo */
const PRESA = 26;

/** la trasformazione che non trasforma: si disegna la sagoma com'è */
const IDENTITA: Omografia = [1, 0, 0, 0, 1, 0, 0, 0, 1];

/** lo stesso verde delle giunzioni sulla foto, per il contorno dei teli */
const VERDE_ABBONDANZA = '#34c759';

export function AmbientePannelli({
  forma,
  iniziale,
  predefiniti,
  onConferma,
  onChiudi
}: {
  forma: FormaDaPannellizzare;
  iniziale?: Pannellizzazione | null;
  /**
   * Da dove partire quando la forma non è ancora divisa: il preset del
   * lavoro. Vale solo alla PRIMA divisione — una pannellizzazione salvata
   * comanda sempre lei, perché i giunti li ha messi qualcuno a mano.
   */
  predefiniti?: {
    sormonto?: number;
    verso?: VersoSormonto;
    asse?: AssePannelli;
    modo?: 'fascia' | 'uguali';
  };
  /** null = niente pannellizzazione, la forma resta intera */
  onConferma: (p: Pannellizzazione | null) => void;
  onChiudi: () => void;
}) {
  const { larghezza: L, altezza: A } = forma;
  const abb = forma.abbondanze ?? { sinistra: 0, destra: 0, sopra: 0, sotto: 0 };
  const conAbbondanze = abb.sinistra > 0 || abb.destra > 0 || abb.sopra > 0 || abb.sotto > 0;

  /** modo di distribuzione: con una fascia nota si parte da lei */
  const modoIniziale: 'fascia' | 'uguali' = forma.massimo
    ? (predefiniti?.modo ?? 'fascia')
    : 'uguali';
  const sormontoDiPartenza = predefiniti?.sormonto ?? sormontoIniziale(forma.unita);
  const assePartenza: AssePannelli = predefiniti?.asse ?? 'verticale';
  const versoPartenza: VersoSormonto = predefiniti?.verso ?? 'centro';
  const [modo, setModo] = useState<'fascia' | 'uguali'>(modoIniziale);
  const [massimo, setMassimo] = useState<number>(forma.massimo ?? 0);
  const [pann, setPann] = useState<Pannellizzazione>(
    () =>
      iniziale ?? {
        asse: assePartenza,
        sormonto: sormontoDiPartenza,
        verso: versoPartenza,
        giunti: giuntiAutomatici(assePartenza === 'verticale' ? L : A, {
          massimo: forma.massimo ?? null,
          modo: modoIniziale,
          numero: modoIniziale === 'fascia' ? null : 2,
          sormonto: sormontoDiPartenza,
          verso: versoPartenza,
          // le abbondanze vanno girate nel verso dell'asse di partenza: se
          // il preset dice «teli orizzontali», inizio e fine sono sopra e
          // sotto, non sinistra e destra
          abbondanze:
            assePartenza === 'verticale'
              ? {
                  inizio: forma.abbondanze?.sinistra ?? 0,
                  fine: forma.abbondanze?.destra ?? 0,
                  trasversaleInizio: forma.abbondanze?.sopra ?? 0,
                  trasversaleFine: forma.abbondanze?.sotto ?? 0
                }
              : {
                  inizio: forma.abbondanze?.sopra ?? 0,
                  fine: forma.abbondanze?.sotto ?? 0,
                  trasversaleInizio: forma.abbondanze?.sinistra ?? 0,
                  trasversaleFine: forma.abbondanze?.destra ?? 0
                }
        })
      }
  );
  /** solo disegno: i comandi si tolgono di mezzo per posizionare col dito */
  const [soloDisegno, setSoloDisegno] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Punto>({ x: 0, y: 0 });
  /** giunto in mano, mentre lo si trascina */
  const [preso, setPreso] = useState<number | null>(null);

  const totale = sceltaTotale(pann.asse, L, A);
  const trasversale = pann.asse === 'verticale' ? A : L;
  /** le abbondanze girate nel verso dell'asse di divisione */
  const abbondanze: AbbondanzeTelo =
    pann.asse === 'verticale'
      ? { inizio: abb.sinistra, fine: abb.destra, trasversaleInizio: abb.sopra, trasversaleFine: abb.sotto }
      : { inizio: abb.sopra, fine: abb.sotto, trasversaleInizio: abb.sinistra, trasversaleFine: abb.destra };
  const pannelli = useMemo(
    () => pannelliDi(totale, trasversale, pann, abbondanze),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [totale, trasversale, pann, abb.sinistra, abb.destra, abb.sopra, abb.sotto]
  );
  const numero = pannelli.length;
  const troppoLarghi = massimo > 0 ? pannelli.filter((p) => p.larghezza > massimo + 1e-6) : [];
  /** vero quando l'elemento ha una sagoma sua, e non è il solito rettangolo */
  const conSagoma = !!(forma.vertici && sagomaValida(forma.vertici));

  /* --- ridistribuzione automatica ---------------------------------- */

  const ridistribuisci = (
    modifiche: Partial<{
      asse: AssePannelli;
      sormonto: number;
      verso: VersoSormonto;
      numero: number | null;
      modo: 'fascia' | 'uguali';
      massimo: number;
    }> = {}
  ) => {
    const asse = modifiche.asse ?? pann.asse;
    const sormonto = modifiche.sormonto ?? pann.sormonto;
    const verso = modifiche.verso ?? pann.verso;
    const m = modifiche.modo ?? modo;
    const max = modifiche.massimo ?? massimo;
    // quanti teli: se non lo dice chi chiama, lo decide la fascia — ma solo
    // quando una fascia c'è. Senza, si tengono quelli che ci sono già:
    // cambiare l'asse o il sormonto non deve far sparire la divisione.
    const quanti =
      modifiche.numero ?? (m === 'fascia' && max > 0 ? null : Math.max(1, numero));
    const t = sceltaTotale(asse, L, A);
    setPann({
      asse,
      sormonto,
      verso,
      giunti: giuntiAutomatici(t, {
        massimo: max > 0 ? max : null,
        modo: m,
        numero: quanti,
        sormonto,
        verso,
        abbondanze: abbondanzeDi(asse)
      })
    });
  };

  /** le abbondanze viste da un asse qualunque, anche diverso da quello attivo */
  function abbondanzeDi(asse: AssePannelli): AbbondanzeTelo {
    return asse === 'verticale'
      ? { inizio: abb.sinistra, fine: abb.destra, trasversaleInizio: abb.sopra, trasversaleFine: abb.sotto }
      : { inizio: abb.sopra, fine: abb.sotto, trasversaleInizio: abb.sinistra, trasversaleFine: abb.destra };
  }

  /**
   * Cambia il numero di teli.
   *
   * Deciderlo a mano vuol dire dividere in parti uguali: «sfrutta la fascia»
   * il numero se lo calcola da sé, e lasciarlo acceso direbbe una cosa e ne
   * farebbe un'altra.
   */
  const cambiaNumero = (n: number) => {
    if (n < 1) return;
    const m =
      n === numeroMinimo(totale, massimo > 0 ? massimo : null, pann.sormonto, abbondanze)
        ? modo
        : 'uguali';
    setModo(m);
    ridistribuisci({ numero: n, modo: m });
  };

  /* --- disegno ------------------------------------------------------ */

  const contRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [dimensioni, setDimensioni] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const el = contRef.current;
    if (!el) return;
    const misura = () =>
      setDimensioni({ w: el.clientWidth, h: el.clientHeight });
    misura();
    const osservatore = new ResizeObserver(misura);
    osservatore.observe(el);
    return () => osservatore.disconnect();
  }, []);

  /**
   * LA SAGOMA DEL VETRO in coordinate reali: quella vera se chi chiama la
   * conosce, se no il riquadro. È lei il modello dell'elemento — l'ambiente
   * non sa più fare finta che tutto sia un rettangolo.
   */
  const sagoma = useMemo<Punto[]>(() => {
    const v = forma.vertici;
    if (v && sagomaValida(v)) return v;
    return [
      { x: 0, y: 0 },
      { x: L, y: 0 },
      { x: L, y: A },
      { x: 0, y: A }
    ];
  }, [forma.vertici, L, A]);

  /** la sagoma DI TAGLIO: il vetro gonfiato delle abbondanze, lato per lato */
  const sagomaTaglio = useMemo<Punto[]>(() => {
    const t = forma.verticiTaglio;
    // chi l'ha già calcolata leggendo le quote comanda: è la stessa che
    // finisce nella distinta di taglio. Può avere MENO vertici della netta —
    // un'abbondanza che si mangia un gradino gli toglie un lato — e va bene
    // lo stesso: è il contorno del pezzo, non una copia della sagoma
    if (t && t.length >= 3 && sagomaValida(t)) return t;
    return sagomaDiTaglioQuad(sagoma, abb);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forma.verticiTaglio, sagoma, abb.sinistra, abb.destra, abb.sopra, abb.sotto]);

  /**
   * LE MISURE VERE DI OGNI TELO.
   *
   * Un telo di trapezio rettangolo non è un rettangolo: ha la sua base e DUE
   * altezze, una per capo. Sono i numeri che si scrivono sul telo prima di
   * posarlo, ed è quello che arriva nel piano di taglio.
   */
  const misureTeli = useMemo(
    () =>
      pannelli.map((p) => {
        const primo = bordiSagoma(sagomaTaglio, pann.asse, p.inizio);
        const secondo = bordiSagoma(sagomaTaglio, pann.asse, p.fine);
        const h1 = primo ? primo.a - primo.da : p.altezza;
        const h2 = secondo ? secondo.a - secondo.da : p.altezza;
        return { lungo: p.larghezza, h1, h2, dritto: arrotonda(h1) === arrotonda(h2) };
      }),
    [pannelli, sagomaTaglio, pann.asse]
  );

  /** il contorno nello spazio del disegno: la foto, o la sagoma in scala */
  const quad = useMemo<Punto[]>(() => {
    const p = forma.prospettiva?.punti;
    // una forma rientrante manderebbe l'omografia a ribaltare l'interno con
    // l'esterno: si rinuncia alla prospettiva e si disegna la sagoma com'è
    if (p && p.length === sagoma.length && p.length >= 4 && sagomaValida(p)) return p;
    return sagoma;
  }, [forma.prospettiva, sagoma]);

  /**
   * Reale → disegno e ritorno.
   *
   * La partenza sono i quattro angoli VERI del vetro, non quelli di un
   * rettangolo: mandare un rettangolo sul quadrilatero della foto vorrebbe
   * dire disegnare un trapezio rettangolo come un rettangolo in prospettiva,
   * e le giunzioni cadrebbero dove non cadono.
   */
  const omografie = useMemo(() => {
    // SENZA FOTO NON C'È PROSPETTIVA: il disegno è la sagoma stessa, e la
    // trasformazione è l'identità.
    if (quad === sagoma || quad.length !== sagoma.length || sagoma.length < 4) {
      return { versoDisegno: IDENTITA, versoReale: IDENTITA };
    }
    // con più di quattro vertici le corrispondenze sono più di quattro:
    // `omografiaSagoma` ne scegle quattro, le più larghe. Prima ci si fermava
    // qui — una parete a cinque lati restava senza prospettiva e senza disegno
    const versoDisegno = omografiaSagoma(sagoma, quad);
    const versoReale = omografiaSagoma(quad, sagoma);
    if (!versoDisegno || !versoReale) return null;
    return { versoDisegno, versoReale };
  }, [quad, sagoma]);

  /**
   * Il contorno da inquadrare: il vetro più le abbondanze. Se si inquadrasse
   * solo il vetro, il filetto verde dei teli finirebbe fuori dallo schermo
   * proprio dal lato dove c'è più abbondanza — cioè dove serve guardarlo.
   */
  const contorno = useMemo<Punto[]>(() => {
    if (!omografie) return quad;
    return sagomaTaglio.map((p) => applicaOmografia(omografie.versoDisegno, p));
  }, [omografie, quad, sagomaTaglio]);

  /** inquadratura di base: il quadrilatero riempie l'area disponibile */
  const vista = useMemo(() => {
    const { w, h } = dimensioni;
    if (w === 0 || h === 0) return null;
    const xs = contorno.map((p) => p.x);
    const ys = contorno.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const bw = maxX - minX || 1;
    const bh = maxY - minY || 1;
    const base = Math.min((w * 0.84) / bw, (h * 0.8) / bh);
    return { w, h, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, base };
  }, [dimensioni, contorno]);

  const aSchermo = (p: Punto): Punto => {
    if (!vista) return { x: 0, y: 0 };
    const s = vista.base * zoom;
    return {
      x: vista.w / 2 + (p.x - vista.cx) * s + pan.x,
      y: vista.h / 2 + (p.y - vista.cy) * s + pan.y
    };
  };

  const aDisegno = (p: Punto): Punto => {
    if (!vista) return { x: 0, y: 0 };
    const s = vista.base * zoom;
    return {
      x: (p.x - pan.x - vista.w / 2) / s + vista.cx,
      y: (p.y - pan.y - vista.h / 2) / s + vista.cy
    };
  };

  /** punto SUL VETRO (u lungo l'asse di divisione, v di traverso) → schermo */
  const puntoSchermo = (u: number, v: number): Punto => {
    if (!omografie) return { x: 0, y: 0 };
    const reale = pann.asse === 'verticale' ? { x: u, y: v } : { x: v, y: u };
    return aSchermo(applicaOmografia(omografie.versoDisegno, reale));
  };

  /** schermo → posizione sul vetro lungo l'asse di divisione */
  const posizioneDa = (p: Punto): number | null => {
    if (!omografie) return null;
    const reale = applicaOmografia(omografie.versoReale, aDisegno(p));
    return pann.asse === 'verticale' ? reale.x : reale.y;
  };

  /** un poligono in coordinate del vetro, portato sullo schermo */
  const poligonoSchermo = (poly: Punto[]): Punto[] =>
    omografie ? poly.map((p) => aSchermo(applicaOmografia(omografie.versoDisegno, p))) : [];

  /** i due capi di una giunzione: dove la sagoma comincia e dove finisce */
  const capiGiunto = (g: number): [Punto, Punto] => {
    const b = bordiSagoma(sagoma, pann.asse, g) ?? { da: 0, a: trasversale };
    return [puntoSchermo(g, b.da), puntoSchermo(g, b.a)];
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !vista || !omografie) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { w, h } = vista;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#05070a';
    ctx.fillRect(0, 0, w, h);

    // la foto sotto, in trasparenza: serve a riconoscere il muro, non a
    // rubare l'occhio alle giunzioni
    const foto = forma.prospettiva?.immagine;
    if (foto) {
      const s = vista.base * zoom;
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.translate(w / 2 + pan.x, h / 2 + pan.y);
      ctx.scale(s, s);
      ctx.translate(-vista.cx, -vista.cy);
      ctx.drawImage(foto, 0, 0);
      ctx.restore();
      ctx.fillStyle = 'rgba(5,7,10,0.3)';
      ctx.fillRect(0, 0, w, h);
    }

    const percorso = (punti: Punto[]) => {
      ctx.beginPath();
      punti.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
    };

    // fasce di sormonto: il doppio strato di materiale, dove si sovrappone.
    // Ritagliate dalla sagoma, così sotto una falda la fascia finisce in punta
    const sb = sbordo(pann);
    for (const g of pann.giunti) {
      const a = Math.max(0, g - sb.inizio);
      const b = Math.min(totale, g + sb.fine);
      if (b - a <= 0) continue;
      const bordo = poligonoSchermo(fasciaSagoma(sagoma, pann.asse, a, b));
      if (bordo.length < 3) continue;
      percorso(bordo);
      ctx.fillStyle = 'rgba(255,196,0,0.28)';
      ctx.fill();
    }

    // contorno dell'elemento
    percorso(quad.map(aSchermo));
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = '#4da3ff';
    ctx.lineWidth = 3;
    ctx.stroke();

    // IL CONTORNO DI OGNI TELO, abbondanze comprese: filetto verde sottile.
    // È il pezzo che esce dalla macchina: messo sopra il vetro fa vedere a
    // colpo d'occhio se la divisione tiene, e come si distribuiscono le
    // abbondanze quando non sono uguali su tutti i lati.
    if (conAbbondanze) {
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = VERDE_ABBONDANZA;
      ctx.lineWidth = 1.25;
      for (const telo of pannelli) {
        const bordo = poligonoSchermo(fasciaSagoma(sagomaTaglio, pann.asse, telo.inizio, telo.fine));
        if (bordo.length < 3) continue;
        percorso(bordo);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    // linee di giunzione: quelle che si vedranno sul muro
    pann.giunti.forEach((g, i) => {
      const [a, b] = capiGiunto(g);
      for (const [col, lw] of [
        ['rgba(0,0,0,0.7)', 8],
        [preso === i ? '#ffffff' : '#ffc400', 3.5]
      ] as Array<[string, number]>) {
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      // maniglia al centro della giunzione: è lì che si prende col dito
      const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      ctx.beginPath();
      ctx.arc(m.x, m.y, preso === i ? 15 : 12, 0, Math.PI * 2);
      ctx.fillStyle = preso === i ? '#ffffff' : 'rgba(255,196,0,0.95)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 2;
      ctx.stroke();
    });

    // numero e misura di ogni pannello, al centro del suo campo
    const dim = Math.round(Math.min(w, h) * 0.042);
    ctx.font = `bold ${dim}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    pannelli.forEach((p) => {
      // i teli stretti finirebbero uno sopra l'altro: le scritte si alternano
      // in alto e in basso, così restano leggibili anche su una striscia
      const altezzaTesto = p.indice % 2 === 0 ? 0.62 : 0.38;
      // dentro la sagoma, non dentro il riquadro: sotto una falda la scritta
      // starebbe sopra il tetto
      const u = (p.vistaInizio + p.vistaFine) / 2;
      const b = bordiSagoma(sagoma, pann.asse, u) ?? { da: 0, a: trasversale };
      const c = puntoSchermo(u, b.da + (b.a - b.da) * altezzaTesto);
      const testo = `${p.indice}  ·  ${formattaNumero(arrotonda(p.larghezza), forma.unita)} ${forma.unita}`;
      ctx.lineWidth = Math.max(2, dim * 0.24);
      ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      ctx.strokeText(testo, c.x, c.y);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(testo, c.x, c.y);
    });

    ctx.restore();
    // il disegno dipende da tutto quello che si vede: se cambia, si rifà
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    vista,
    omografie,
    pann,
    pannelli,
    zoom,
    pan,
    preso,
    forma.prospettiva,
    totale,
    trasversale,
    conAbbondanze,
    sagoma,
    sagomaTaglio,
    quad
  ]);

  /* --- dito e mouse -------------------------------------------------- */

  const puntatori = useRef(new Map<number, Punto>());
  const pinch = useRef<{ distanza: number; zoom: number } | null>(null);

  const localePuntatore = (e: React.PointerEvent): Punto => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  /** il giunto più vicino al tocco, se abbastanza vicino da essere quello */
  const giuntoVicino = (p: Punto): number | null => {
    let scelto: number | null = null;
    let minima = PRESA;
    pann.giunti.forEach((g, i) => {
      const [a, b] = capiGiunto(g);
      const d = distanzaDaSegmento(p, a, b);
      if (d < minima) {
        minima = d;
        scelto = i;
      }
    });
    return scelto;
  };

  const giuPuntatore = (e: React.PointerEvent) => {
    // i pulsanti dello zoom stanno sopra il disegno: se il disegno si prende il
    // puntatore, col mouse il clic non arriva più a loro
    if ((e.target as Element).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = localePuntatore(e);
    puntatori.current.set(e.pointerId, p);
    if (puntatori.current.size >= 2) {
      // più di un dito vuol dire inquadratura, mai trascinamento: qualunque
      // giunzione in mano si lascia andare, o al terzo dito salterebbe
      const [a, b] = [...puntatori.current.values()];
      pinch.current = { distanza: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom };
      setPreso(null);
      return;
    }
    setPreso(giuntoVicino(p));
  };

  const muoviPuntatore = (e: React.PointerEvent) => {
    if (!puntatori.current.has(e.pointerId)) return;
    const p = localePuntatore(e);
    const prima = puntatori.current.get(e.pointerId)!;
    puntatori.current.set(e.pointerId, p);

    if (puntatori.current.size >= 2 && pinch.current) {
      const [a, b] = [...puntatori.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      setZoom(Math.min(12, Math.max(0.5, (pinch.current.zoom * d) / pinch.current.distanza)));
      return;
    }

    if (preso !== null) {
      const posizione = posizioneDa(p);
      if (posizione !== null) {
        setPann((v) => spostaGiunto(v, preso, posizione, totale));
      }
      return;
    }
    // niente in mano: si sposta l'inquadratura
    setPan((v) => ({ x: v.x + (p.x - prima.x), y: v.y + (p.y - prima.y) }));
  };

  const suPuntatore = (e: React.PointerEvent) => {
    puntatori.current.delete(e.pointerId);
    if (puntatori.current.size < 2) pinch.current = null;
    if (puntatori.current.size === 0) setPreso(null);
  };

  const adatta = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  /* --- schermo ------------------------------------------------------- */

  const unita = forma.unita;
  const sb = sbordo(pann);
  const materialeInPiu = sormontoTotale(pann, totale);
  const versi: Array<{ id: VersoSormonto; nome: string }> =
    pann.asse === 'verticale'
      ? [
          { id: 'indietro', nome: 'Sinistro sopra' },
          { id: 'centro', nome: 'Metà e metà' },
          { id: 'avanti', nome: 'Destro sopra' }
        ]
      : [
          { id: 'indietro', nome: 'Alto sopra' },
          { id: 'centro', nome: 'Metà e metà' },
          { id: 'avanti', nome: 'Basso sopra' }
        ];

  return (
    <div className="ambiente-pannelli">
      <header className="barra">
        <button className="btn icona" aria-label="Chiudi senza applicare" onClick={onChiudi}>
          ✕
        </button>
        <h1>Pannellizza — {forma.nome}</h1>
        <button
          className="btn icona"
          aria-label={soloDisegno ? 'Mostra i comandi' : 'Solo disegno, a tutto schermo'}
          title={soloDisegno ? 'Mostra i comandi' : 'Solo disegno'}
          onClick={() => setSoloDisegno((v) => !v)}
        >
          <Icona nome={soloDisegno ? 'impostazioni' : 'mirino'} />
        </button>
      </header>

      <div
        ref={contRef}
        className={soloDisegno ? 'ap-disegno pieno' : 'ap-disegno'}
        onPointerDown={giuPuntatore}
        onPointerMove={muoviPuntatore}
        onPointerUp={suPuntatore}
        onPointerCancel={suPuntatore}
      >
        <canvas ref={canvasRef} />
        <div className="ap-zoom">
          <button className="btn icona" aria-label="Ingrandisci" onClick={() => setZoom((z) => Math.min(12, z * 1.4))}>
            ＋
          </button>
          <button className="btn icona" aria-label="Rimpicciolisci" onClick={() => setZoom((z) => Math.max(0.5, z / 1.4))}>
            −
          </button>
          <button className="btn icona" aria-label="Adatta allo schermo" onClick={adatta}>
            <Icona nome="mirino" dimensione={18} />
          </button>
        </div>
        <div className="ap-legenda">
          {numero === 1
            ? 'Un pezzo solo: aggiungi un pannello per creare una giunzione.'
            : conAbbondanze
              ? 'Trascina la pallina gialla per spostare la giunzione. Il tratteggio verde è il pezzo da tagliare, abbondanze comprese.'
              : 'Trascina una pallina gialla per spostare la giunzione. Due dita per zoomare.'}
        </div>
      </div>

      {!soloDisegno && (
        <div className="ap-comandi">
          <div className="ap-riepilogo">
            <span>
              <strong>{numero}</strong> {numero === 1 ? 'pannello' : 'pannelli'}
            </span>
            <span>
              vetro {formattaNumero(arrotonda(L), unita)} × {formattaNumero(arrotonda(A), unita)} {unita}
            </span>
            {conAbbondanze && (
              <span>
                abbondanze {formattaNumero(arrotonda(abb.sinistra), unita)} sx ·{' '}
                {formattaNumero(arrotonda(abb.destra), unita)} dx · {formattaNumero(arrotonda(abb.sopra), unita)}{' '}
                sopra · {formattaNumero(arrotonda(abb.sotto), unita)} sotto
              </span>
            )}
            {materialeInPiu > 0 && (
              <span>
                +{formattaNumero(arrotonda(materialeInPiu), unita)} {unita} di sormonto
              </span>
            )}
          </div>

          {troppoLarghi.length > 0 && (
            <div className="ap-avviso">
              {troppoLarghi.length === 1 ? 'Un pannello supera' : `${troppoLarghi.length} pannelli superano`}{' '}
              la larghezza utile ({formattaNumero(arrotonda(massimo), unita)} {unita}): non entrerebbero nel
              supporto.
            </div>
          )}

          <span className="et">Come si divide</span>
          <div className="segmenti" role="group" aria-label="Verso delle giunzioni">
            {([
              ['verticale', '↕ Giunzioni verticali'],
              ['orizzontale', '↔ Giunzioni orizzontali']
            ] as Array<[AssePannelli, string]>).map(([a, testo]) => {
              // su una forma rientrante un verso può spezzare il telo in due
              // ritagli staccati: quel verso non si offre, e si dice perché
              const buono = assoBuono(sagoma, a);
              return (
                <button
                  key={a}
                  className={pann.asse === a ? 'attivo' : ''}
                  disabled={!buono}
                  title={
                    buono
                      ? undefined
                      : 'Da questa parte un telo uscirebbe in due pezzi staccati: la sagoma rientra.'
                  }
                  onClick={() => ridistribuisci({ asse: a })}
                >
                  {testo}
                </button>
              );
            })}
          </div>

          <div className="ap-numero">
            <span className="et">Quanti pannelli</span>
            <div className="ap-contatore">
              <button
                className="btn icona"
                aria-label="Un pannello in meno"
                disabled={numero <= 1}
                onClick={() => cambiaNumero(numero - 1)}
              >
                −
              </button>
              <strong>{numero}</strong>
              <button
                className="btn icona"
                aria-label="Un pannello in più"
                onClick={() => cambiaNumero(numero + 1)}
              >
                ＋
              </button>
            </div>
          </div>

          <div className="segmenti" role="group" aria-label="Come distribuire i pannelli">
            {MODI.map((m) => (
              <button
                key={m.id}
                className={modo === m.id ? 'attivo' : ''}
                onClick={() => {
                  setModo(m.id);
                  ridistribuisci({ modo: m.id, numero: m.id === 'fascia' ? null : numero });
                }}
              >
                {m.nome}
              </button>
            ))}
          </div>

          <div className="nest-campi">
            <label className="campo">
              <span>Larghezza utile ({unita})</span>
              <CampoNumero
                valore={massimo}
                min={0}
                onCambia={(v) => {
                  // riscrivere lo stesso numero non è una modifica: le
                  // giunzioni spostate a mano restano dove sono
                  if (v === massimo) return;
                  setMassimo(v);
                  // scrivere una fascia vuol dire «falli stare qui dentro»:
                  // altrimenti il campo non produrrebbe niente di visibile
                  if (v > 0) {
                    setModo('fascia');
                    ridistribuisci({ massimo: v, modo: 'fascia' });
                  }
                }}
              />
              <small>
                {massimo > 0
                  ? (forma.fonteMassimo ?? 'Nessun telo può superarla')
                  : '0 = nessun limite: comanda il numero di teli'}
              </small>
            </label>
            <label className="campo">
              <span>Sormonto ({unita})</span>
              <CampoNumero
                valore={pann.sormonto}
                min={0}
                onCambia={(v) => {
                  if (v === pann.sormonto) return;
                  // a «fascia» il sormonto entra nel conto della larghezza:
                  // cambiarlo senza ridistribuire farebbe sforare i teli
                  if (modo === 'fascia' && massimo > 0) ridistribuisci({ sormonto: v });
                  else setPann((p) => ({ ...p, sormonto: v }));
                }}
              />
              <small>Sovrapposizione fra due teli</small>
            </label>
          </div>

          <span className="et">Quale lembo sta sopra</span>
          <div className="segmenti" role="group" aria-label="Verso del sormonto">
            {versi.map((v) => (
              <button
                key={v.id}
                className={pann.verso === v.id ? 'attivo' : ''}
                onClick={() => {
                  if (v.id === pann.verso) return;
                  // il verso sposta il lembo, e quindi la misura dei teli: a
                  // «fascia» il primo è largo esattamente la bobina e sforerebbe
                  if (modo === 'fascia' && massimo > 0) ridistribuisci({ verso: v.id });
                  else setPann((p) => ({ ...p, verso: v.id }));
                }}
              >
                {v.nome}
              </button>
            ))}
          </div>

          {pann.giunti.length > 0 && (
            <>
              <span className="et">
                Giunzioni — distanza dal {pann.asse === 'verticale' ? 'lato sinistro' : 'bordo alto'}
              </span>
              <div className="ap-giunti">
                {pann.giunti.map((g, i) => (
                  <label className="ap-giunto" key={i}>
                    <span>{i + 1}ª</span>
                    <CampoNumero
                      valore={arrotonda(g)}
                      min={0}
                      etichetta={`Posizione della giunzione ${i + 1}`}
                      onCambia={(v) => setPann((p) => spostaGiunto(p, i, v, totale))}
                    />
                    <small>{unita}</small>
                  </label>
                ))}
              </div>
            </>
          )}

          <span className="et">Pezzi da tagliare</span>
          <div className="ap-elenco">
            {pannelli.map((p, i) => {
              const m = misureTeli[i];
              const n = (v: number) => formattaNumero(arrotonda(v), unita);
              // sull'asse di divisione il telo ha una misura sola; di traverso
              // ne ha due quando la sagoma è obliqua, una per capo
              const trasverso = m.dritto ? n(m.h1) : `${n(m.h1)} | ${n(m.h2)}`;
              return (
                <div className="ap-pezzo" key={p.indice}>
                  <span className="n">
                    {forma.nome} {p.indice}/{numero}
                  </span>
                  <span className="d">
                    {pann.asse === 'verticale'
                      ? `${n(m.lungo)} × ${trasverso}`
                      : `${trasverso} × ${n(m.lungo)}`}{' '}
                    {unita}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="nest-sub">
            Si divide il <strong>vetro</strong>: la giunzione cade dove la vedi cadere. Le misure
            dei pezzi comprendono il sormonto — {formattaNumero(arrotonda(sb.inizio), unita)} +{' '}
            {formattaNumero(arrotonda(sb.fine), unita)} {unita} attorno a ogni giunzione — e, sui teli di
            bordo, l’abbondanza di quel lato.{' '}
            {conAbbondanze
              ? 'Il filetto verde tratteggiato è il contorno di ogni pezzo, abbondanze comprese.'
              : ''}{' '}
            {conSagoma
              ? 'L’elemento non è un rettangolo: i teli seguono la sagoma vera, e dove il lato è obliquo il pezzo ha due misure di traverso — una per capo.'
              : ''}
          </p>
        </div>
      )}

      <div className="eq-azioni">
        {iniziale && (
          <button className="btn" onClick={() => onConferma(null)}>
            Togli
          </button>
        )}
        <button className="btn" onClick={onChiudi}>
          Annulla
        </button>
        <button
          className="btn primario"
          onClick={() => onConferma(numero <= 1 ? null : pann)}
        >
          {numero <= 1 ? 'Lascia intero' : `Applica ${numero} pannelli`}
        </button>
      </div>
    </div>
  );
}

/** la misura lungo l'asse di divisione */
function sceltaTotale(asse: AssePannelli, larghezza: number, altezza: number): number {
  return asse === 'verticale' ? larghezza : altezza;
}

/** 1 cm, nell'unità di chi chiama */
function sormontoIniziale(unita: Unita): number {
  if (unita === 'mm') return 10;
  if (unita === 'm') return 0.01;
  return 1;
}

const arrotonda = (v: number) => Math.round(v * 1000) / 1000;

/** distanza di un punto da un segmento, in pixel di schermo */
function distanzaDaSegmento(p: Punto, a: Punto, b: Punto): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lunghezza = dx * dx + dy * dy;
  if (lunghezza < 1e-9) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lunghezza;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
