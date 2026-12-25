import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { fotoInGriglia, fotoLeggere, type FotoInGriglia } from '../db/fotoLeggere';
import type {
  Annotazione,
  DisegnoSvg,
  Foto,
  LavoroNesting,
  PresetProgetto,
  Progetto,
  StatoProgetto
} from '../db/types';
import {
  aggiungiFoto,
  aggiornaProgetto,
  aggiornaFoto,
  aggiornaSezione,
  assegnaFotoSezione,
  creaPianta,
  creaPiantaDaFoto,
  creaSezione,
  duplicaSezioneInProgetto,
  eliminaFoto,
  eliminaSezione,
  eliminaDisegno,
  eliminaNesting,
  leggiImpostazioni,
  rinominaDisegno,
  rinominaNesting,
  salvaDisegno,
  salvaNesting,
  spostaFotoInProgetto,
  spostaSezioneInProgetto,
  type EsitoTrasloco
} from '../db/repository';
import { nuovoId } from '../utils/id';
import { ESPOSIZIONI, SIGLA_ESPOSIZIONE, type Sezione } from '../db/types';
import { leggiCollegamento, mandaAMedis } from '../cloud/medis';
import { costruisciInvio } from '../utils/invioMedis';
import { BussolaTelefono } from '../components/BussolaTelefono';
import type { OpzioniReport } from '../pdf/report';
import { SelettoreCliente } from './ClientiPage';
import { SelettoreCartella } from './Archivio';
import { importaFoto } from '../utils/image';
import { chiediFotocamera, Panoramica } from '../components/Panoramica';
import { naviga } from '../router';
import {
  ConfermaDialog,
  ImmagineBlob,
  MenuContesto,
  Modale,
  StatoApp,
  type RichiestaConferma,
  type VoceMenu
} from '../components/comuni';
import { mostraToast } from '../state/toast';
import { condividiOScarica, nomeFileSicuro } from '../utils/share';
import { unaVolta } from '../utils/unaVolta';
import { renderFotoAnnotata } from '../render/renderAnnotata';
import { codiceLocaleForma, numeriDelProgetto } from '../geometry/nomenclatura';
import { Icona } from '../components/Icona';
import { BarraSelezione } from '../components/comuni';
import { condividiSelezione, type Selezionato } from '../utils/condivisione';
import { formattaData } from '../utils/format';
import { PannelloOpzioniPdf } from '../components/OpzioniPdf';
import { Nomenclatura } from '../components/Nomenclatura';
import { ScattoRapido } from '../components/ScattoRapido';
import { AnteprimaAnnotata } from '../components/AnteprimaAnnotata';
import { PresetLavoro } from '../components/PresetLavoro';
import { portaMateriale, riassuntoPreset } from '../utils/preset';

/**
 * Il segno che l'ambiente della panoramica era aperto quando la pagina è
 * ripartita. Sta in `sessionStorage` e non nel database apposta: vale per
 * questa sessione e basta, e non deve sopravvivere alla chiusura dell'app.
 */
const SEGNO_PANORAMICA = 'panoramica-aperta-su';

/** cos'altro è successo spostando o copiando delle foto in un altro sopralluogo */
function raccontaTrasloco(e: EsitoTrasloco): string {
  const frasi: string[] = [];
  if (e.porte > 0) {
    frasi.push(e.porte === 1 ? 'È andata con loro anche la porta rilevata.' : `Sono andate con loro anche ${e.porte} porte rilevate.`);
  }
  if (e.materialiMancanti.length > 0) {
    frasi.push(
      `Di là non c’è ${e.materialiMancanti.map((m) => `«${m}»`).join(', ')}: quelle forme restano senza materiale finché non lo aggiungi al preset.`
    );
  }
  if (e.legamiSciolti > 0) {
    frasi.push(
      e.legamiSciolti === 1
        ? 'Un collegamento fra foto si è sciolto: le foto restano, il legame no.'
        : `${e.legamiSciolti} collegamenti fra foto si sono sciolti: le foto restano, i legami no.`
    );
  }
  return frasi.length ? ` ${frasi.join(' ')}` : '';
}

export function ProgettoPage({ id }: { id: string }) {
  // null = non c'è più: senza dirlo, chi ci tornava col gesto trovava una
  // pagina vuota e nessun pulsante per uscirne
  const progetto = useLiveQuery(async () => (await db.progetti.get(id)) ?? null, [id]);
  const foto = useLiveQuery(() => fotoInGriglia(id), [id]);
  /**
   * LE ANNOTAZIONI DI TUTTE LE FOTO, per disegnarle sulle anteprime.
   * Una query sola invece di una per foto, e viva: cambi una quota
   * nell'editor e il francobollo nella griglia cambia con lei.
   */
  const annotazioniFoto = useLiveQuery(async () => {
    const ids = (foto ?? []).map((f) => f.id);
    const per = new Map<string, Annotazione[]>();
    if (ids.length === 0) return per;
    for (const a of await db.annotazioni.where('fotoId').anyOf(ids).toArray()) {
      const lista = per.get(a.fotoId);
      if (lista) lista.push(a);
      else per.set(a.fotoId, [a]);
    }
    return per;
  }, [(foto ?? []).map((f) => f.id).join(',')]);
  /** le forme quotate di tutto il lavoro: quelle che un'abbondanza ce l'hanno */
  const formeDelLavoro = [...(annotazioniFoto?.values() ?? [])]
    .flat()
    .filter(
      (a) =>
        a.tipo === 'quotaRett' ||
        a.tipo === 'quotaRaggio' ||
        // una copia «solo etichetta» non è una forma: è il codice di una
        // forma che sta altrove, e il preset non ha niente da scriverle
        (a.tipo === 'quotaPoligono' && !a.soloEtichetta)
    );

  /** quante forme e porte portano già ogni materiale: serve a chi ne toglie uno */
  const porteDelLavoro = useLiveQuery(() => db.porte.where('progettoId').equals(id).toArray(), [id]);
  const usoMateriali: Record<string, number> = {};
  for (const x of [...(annotazioniFoto?.values() ?? [])].flat()) {
    if (x.materialeId && portaMateriale(x)) usoMateriali[x.materialeId] = (usoMateriali[x.materialeId] ?? 0) + 1;
  }
  for (const p of porteDelLavoro ?? []) {
    for (const m of new Set([p.materialeId, ...Object.values(p.materiali ?? {})])) {
      if (m) usoMateriali[m] = (usoMateriali[m] ?? 0) + 1;
    }
  }

  /**
   * Porta TUTTO il preset su quello che è già disegnato: abbondanze e teli.
   * È il comando esplicito — il preset da solo non tocca mai quello che c'è
   * già — e quando si lancia su cinquanta stanze deve dire cosa ha fatto.
   */
  const applicaPresetATutte = async (preset: PresetProgetto) => {
    if (!progetto) return;
    const { applicaPresetATutto } = await import('../db/repository');
    // ogni forma ha la SUA unità, e il preset è in millimetri apposta: la
    // conversione la fa chi scrive, forma per forma
    const esito = await applicaPresetATutto(progetto.id, preset);
    const pezzi: string[] = [];
    if (esito.abbondanze > 0) pezzi.push(`abbondanze su ${esito.abbondanze}`);
    if (esito.teli > 0) pezzi.push(`teli rifatti su ${esito.teli}`);
    mostraToast(
      pezzi.length ? 'successo' : 'info',
      esito.forme === 0
        ? 'Non c’è ancora nessuna forma da sistemare.'
        : pezzi.length === 0
          ? `Le ${esito.forme} forme erano già come dice il preset.`
          : `${pezzi.join(', ')} — su ${esito.forme} forme del sopralluogo.`
    );
  };

  const [conferma, setConferma] = useState<RichiestaConferma | null>(null);
  const [menu, setMenu] = useState<{
    pos: { x: number; y: number };
    titolo?: string;
    voci: VoceMenu[];
  } | null>(null);
  const inputSvg = useRef<HTMLInputElement>(null);
  /** selezione multipla dei file del progetto, per mandarli via insieme */
  const [selezione, setSelezione] = useState<Selezionato[] | null>(null);
  const [invioInCorso, setInvioInCorso] = useState<string | null>(null);
  const preso = (tipo: Selezionato['tipo'], idEl: string) =>
    !!selezione?.some((x) => x.tipo === tipo && x.id === idEl);
  const cambia = (tipo: Selezionato['tipo'], idEl: string) =>
    setSelezione((sel) =>
      sel?.some((x) => x.tipo === tipo && x.id === idEl)
        ? sel.filter((x) => !(x.tipo === tipo && x.id === idEl))
        : [...(sel ?? []), { tipo, id: idEl }]
    );
  const condividiScelti = async () => {
    if (!selezione || selezione.length === 0) return;
    setInvioInCorso('Preparazione…');
    try {
      const quanti = await condividiSelezione(
        selezione,
        progetto?.nome ?? 'Sopralluogo',
        __BUILD__,
        setInvioInCorso
      );
      if (quanti === 0) mostraToast('info', 'Non c’è niente da mandare.');
      else setSelezione(null);
    } catch (e) {
      mostraToast('errore', e instanceof Error ? e.message : 'Condivisione non riuscita.');
    } finally {
      setInvioInCorso(null);
    }
  };
  const [rinominaAllegato, setRinominaAllegato] = useState<
    { tipo: 'nesting' | 'disegno'; id: string; nome: string } | null
  >(null);

  // quello che è archiviato DENTRO questo progetto: piani di taglio e disegni
  const pianiDiTaglio = useLiveQuery(
    async () =>
      (await db.nesting.toArray())
        .filter((l) => l.progettoId === id)
        .sort((a, b) => b.modificatoIl - a.modificatoIl),
    [id]
  );
  const disegni = useLiveQuery(
    async () =>
      (await db.disegni.toArray())
        .filter((d) => d.progettoId === id)
        .sort((a, b) => b.modificatoIl - a.modificatoIl),
    [id]
  );
  const [modificaDati, setModificaDati] = useState(false);
  const [importInCorso, setImportInCorso] = useState(false);
  const [pdfInCorso, setPdfInCorso] = useState<string | null>(null);
  const [opzioniPdfAperte, setOpzioniPdfAperte] = useState(false);
  const [nomenclaturaAperta, setNomenclaturaAperta] = useState(false);
  const [presetAperto, setPresetAperto] = useState(false);
  /** la fotocamera dentro l'app, con la richiesta già fatta nel gesto del dito */
  const [scattoAperto, setScattoAperto] = useState<{
    richiesta: Promise<MediaStream> | null;
  } | null>(null);
  /** quello che la fotocamera ha taciuto scatto per scatto, da dire alla fine */
  const contoScatti = useRef({ oscurati: 0, senzaRilevamento: 0 });
  /** sezione in creazione/modifica: {} = nuova, una Sezione = modifica */
  const [sezioneInModifica, setSezioneInModifica] = useState<Sezione | 'nuova' | null>(null);
  const [invioMedis, setInvioMedis] = useState(false);
  /** foto di cui si misura l'esposizione con la bussola del telefono */
  const [bussolaFoto, setBussolaFoto] = useState<FotoInGriglia | null>(null);
  /**
   * TRASLOCHI FRA PROGETTI. Si scelgono in due tempi: prima il progetto
   * d'arrivo, poi — se ne ha — la sezione dove posare le foto.
   */
  const [fotoDaSpostare, setFotoDaSpostare] = useState<FotoInGriglia | null>(null);
  const [sezioniArrivo, setSezioniArrivo] = useState<{
    foto: FotoInGriglia;
    progetto: Progetto;
  } | null>(null);
  const [sezioneDaTraslocare, setSezioneDaTraslocare] = useState<{
    id: string | null;
    nome: string;
    modo: 'sposta' | 'duplica';
  } | null>(null);
  /** foto da assegnare a una sezione (apre il selettore) */
  const [assegnaFoto, setAssegnaFoto] = useState<FotoInGriglia | null>(null);
  const inputCamera = useRef<HTMLInputElement>(null);
  const inputGalleria = useRef<HTMLInputElement>(null);
  /** avanzamento del cucito: null = nessuna panoramica in corso */
  /**
   * L'ambiente della panoramica, con la fotocamera GIÀ CHIESTA.
   *
   * La richiesta parte da qui, dentro il tocco sul pulsante: su iPhone il
   * permesso si concede solo finché l'attivazione dell'utente è viva, e
   * chiederlo da un effetto di React — dopo che la schermata è comparsa —
   * lo fa risultare negato senza che nessuno abbia chiesto niente.
   */
  const [panoramicaAperta, setPanoramicaAperta] = useState<{
    richiesta: Promise<MediaStream> | null;
  } | null>(null);
  /** sezione di destinazione delle prossime foto importate (null = nessuna) */
  const sezioneTarget = useRef<string | null>(null);

  /** ripartiti dopo un ricaricamento: si riapre da soli, una volta sola */
  useEffect(() => {
    let segno: string | null = null;
    try {
      segno = sessionStorage.getItem(SEGNO_PANORAMICA);
      // si toglie subito: se anche la riapertura facesse ricaricare, la
      // seconda volta non si riprova e non si entra in un ciclo
      if (segno) sessionStorage.removeItem(SEGNO_PANORAMICA);
    } catch {
      segno = null;
    }
    if (segno === id) {
      const richiesta = chiediFotocamera();
      richiesta.catch(() => {});
      setPanoramicaAperta({ richiesta });
    }
    // uscendo dalla pagina il segno si toglie: vale solo per un ricaricamento,
    // o rientrando nel progetto la fotocamera si accenderebbe da sola
    return () => {
      try {
        sessionStorage.removeItem(SEGNO_PANORAMICA);
      } catch {
        /* niente sessionStorage: non c'era nemmeno il segno */
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);


  if (progetto === undefined || foto === undefined) {
    return <div className="app" />;
  }
  if (!progetto) {
    return (
      <div className="app">
        <header className="barra">
          <button
            className="btn icona"
            aria-label="Indietro"
            onClick={() => naviga({ nome: 'archivio', cartellaId: null })}
          >
            <Icona nome="indietro" />
          </button>
          <h1>Progetto non trovato</h1>
        </header>
        <main className="contenuto">
          <p className="vuoto">Questo sopralluogo non è più in archivio.</p>
        </main>
      </div>
    );
  }

  /** la foto intera, coi suoi pixel: si legge quando serve disegnarla o mandarla via */
  const fotoIntera = async (f: FotoInGriglia): Promise<Foto> => {
    const intera = await db.foto.get(f.id);
    if (!intera) throw new Error('Questa foto non è più in archivio.');
    return intera;
  };

  /**
   * PANORAMICA: la foto finita arriva dal suo ambiente — fotocamera, scelta
   * degli scatti, cucito, ritaglio — e qui non resta che salvarla. Gli scatti
   * scartati non passano mai da questa pagina: non entrano nell'archivio.
   */
  /**
   * APRE L'AMBIENTE DELLA PANORAMICA, e lascia detto che era aperto.
   *
   * La prima volta che si concede il permesso della fotocamera, iOS può
   * ricaricare la pagina: in un'app aggiunta alla schermata Home sembra che
   * sia andata in crash, e ci si ritrova sull'elenco delle foto. Non si può
   * impedire, ma si può fare in modo che non costi niente: si lascia un
   * segno, e alla ripartenza l'ambiente si riapre da solo. Una volta sola —
   * se si ripartisse in continuazione sarebbe un ciclo, e sarebbe peggio.
   */
  const apriPanoramica = () => {
    try {
      sessionStorage.setItem(SEGNO_PANORAMICA, id);
    } catch {
      // niente sessionStorage (navigazione privata): pazienza, si va avanti
    }
    const richiesta = chiediFotocamera();
    // il rifiuto lo racconta l'ambiente: qui si evita solo che diventi un
    // errore non gestito
    richiesta.catch(() => {});
    setPanoramicaAperta({ richiesta });
  };

  /**
   * APRE LA FOTOCAMERA DENTRO L'APP.
   *
   * La fotocamera si chiede QUI, nel gesto del dito: su iPhone un permesso
   * domandato fuori dal tocco non viene nemmeno chiesto, e lo schermo
   * resterebbe nero senza dire perché.
   */
  const apriScatto = (sid: string | null) => {
    sezioneTarget.current = sid;
    const richiesta = chiediFotocamera();
    // il rifiuto lo racconta il mirino: qui si evita solo che diventi un
    // errore non gestito
    richiesta.catch(() => {});
    setScattoAperto({ richiesta });
  };

  const chiudiPanoramica = () => {
    try {
      sessionStorage.removeItem(SEGNO_PANORAMICA);
    } catch {
      /* vedi sopra */
    }
    setPanoramicaAperta(null);
  };

  const salvaPanoramica = async (blob: Blob, scatti: number) => {
    const { fotoLatoMax, censuraVoltiAuto, censuraVoltiPermanente } = await leggiImpostazioni();
    const dati = await importaFoto(blob, Math.min(6000, fotoLatoMax * 2), {
      censuraVolti: censuraVoltiAuto !== false,
      incorporaCensure: censuraVoltiAuto !== false && censuraVoltiPermanente === true
    });
    await aggiungiFoto(id, {
      ...dati,
      didascalia: `Panoramica di ${scatti} scatti`,
      noteDato: '',
      scala: null,
      sezioneId: sezioneTarget.current ?? undefined
    });
    const oscurati = dati.censure?.length ?? 0;
    mostraToast(
      'successo',
      'Panoramica salvata nel progetto.' +
        (oscurati > 0
          ? ` ${oscurati === 1 ? 'Un’area è stata oscurata' : `${oscurati} aree sono state oscurate`}` +
            ' per privacy: togli l’oscuramento dall’editor, col pulsante 👤.'
          : '')
    );
  };

  const acquisisci = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    await salvaFoto(Array.from(files));
  };

  /**
   * SALVA LE FOTO NEL SOPRALLUOGO, da qualunque parte arrivino: dal selettore
   * del telefono o dalla fotocamera dentro l'app. Una strada sola, perché il
   * ridimensionamento, l'oscuramento dei volti e la sezione di arrivo devono
   * valere uguale per tutte.
   *
   * `silenzioso` serve alla fotocamera: lì le foto entrano una per volta
   * mentre si inquadra la prossima, e otto avvisi per otto scatti sarebbero
   * una pioggia. Il conto lo tiene il mirino; quello che andava detto —
   * quante aree sono state oscurate, su quante foto il rilevamento dei volti
   * non è riuscito — torna indietro nel risultato e si dice tutto insieme
   * alla chiusura. Zitto non vuol dire dimenticato.
   */
  const salvaFoto = async (
    files: Blob[],
    silenzioso = false
  ): Promise<{ importate: number; oscurati: number; senzaRilevamento: number }> => {
    if (files.length === 0) return { importate: 0, oscurati: 0, senzaRilevamento: 0 };
    setImportInCorso(true);
    let importate = 0;
    // foto entrate SENZA che il rilevamento dei volti sia riuscito: vanno
    // segnalate, altrimenti si crederebbe che siano già a posto
    let senzaRilevamento = 0;
    // quanti riquadri di oscuramento sono stati messi automaticamente: se non
    // lo si dice, chi apre la foto trova una zona sfumata e non sa perché
    let oscurati = 0;
    try {
      const { fotoLatoMax, censuraVoltiAuto, censuraVoltiPermanente } = await leggiImpostazioni();
      for (const file of files) {
        try {
          const dati = await importaFoto(file, fotoLatoMax, {
            censuraVolti: censuraVoltiAuto !== false,
            incorporaCensure: censuraVoltiAuto !== false && censuraVoltiPermanente === true
          });
          await aggiungiFoto(id, {
            ...dati,
            didascalia: '',
            noteDato: '',
            scala: null,
            sezioneId: sezioneTarget.current ?? undefined
          });
          importate++;
          oscurati += dati.censure?.length ?? 0;
          if (censuraVoltiAuto !== false && !dati.voltiCercati) senzaRilevamento++;
        } catch (e) {
          mostraToast(
            'errore',
            e instanceof Error ? e.message : 'Foto non importata: file non leggibile.'
          );
        }
      }
      if (importate > 0 && !silenzioso) {
        mostraToast('successo', importate === 1 ? 'Foto salvata.' : `${importate} foto salvate.`);
      }
      if (oscurati > 0 && !silenzioso) {
        mostraToast(
          'info',
          (oscurati === 1
            ? 'Un’area è stata oscurata automaticamente (privacy: possibile volto). '
            : `${oscurati} aree sono state oscurate automaticamente (privacy: possibili volti). `) +
            'Nell’editor, con il pulsante 👤, puoi toglierle o aggiungerne.'
        );
      }
      if (senzaRilevamento > 0 && !silenzioso) {
        mostraToast(
          'errore',
          senzaRilevamento === 1
            ? 'Attenzione: il rilevamento dei volti non è riuscito su questa foto. Controllala con «Volti» nell’editor.'
            : `Attenzione: il rilevamento dei volti non è riuscito su ${senzaRilevamento} foto. Controllale con «Volti» nell’editor.`
        );
      }
    } finally {
      setImportInCorso(false);
      if (inputCamera.current) inputCamera.current.value = '';
      if (inputGalleria.current) inputGalleria.current.value = '';
    }
    return { importate, oscurati, senzaRilevamento };
  };

  const apriMenuFoto = (f: FotoInGriglia, e: React.MouseEvent) => {
    e.stopPropagation();
    setMenu({
      pos: { x: e.clientX, y: e.clientY },
      voci: [
        {
          testo: 'Condividi con le quote',
          icona: 'righello',
          onClick: async () => {
            if (f.danneggiata) {
              mostraToast(
                'errore',
                'Questa foto è stata danneggiata dal browser in una versione precedente e non è recuperabile.'
              );
              return;
            }
            try {
              const annotazioni = await db.annotazioni.where('fotoId').equals(f.id).toArray();
              // numerazione del progetto, così la foto esportata mostra i codici
              // aggiornati (A1, A1.1…) e non le vecchie etichette numeriche
              const fotoProgetto = await fotoLeggere(f.progettoId);
              const annProgetto = await db.annotazioni
                .where('fotoId')
                .anyOf(fotoProgetto.map((x) => x.id))
                .toArray();
              const numeri = numeriDelProgetto(
                progetto,
                await db.cartelle.toArray(),
                fotoProgetto,
                annProgetto
              );
              const blob = await renderFotoAnnotata(
                await fotoIntera(f),
                annotazioni,
                'image/jpeg',
                0.92,
                (a) => codiceLocaleForma(a, numeri),
                { legenda: true }
              );
              await condividiOScarica(
                blob,
                nomeFileSicuro(f.didascalia || progetto.nome, 'jpg'),
                f.didascalia || progetto.nome
              );
            } catch (e) {
              mostraToast('errore', e instanceof Error ? e.message : 'Export non riuscito.');
            }
          }
        },
        {
          // la fotografia e basta: per chi del rilievo non sa che farsene.
          // Vale anche su una foto già quotata — le quote restano in archivio
          testo: 'Condividi solo la foto',
          icona: 'immagine',
          onClick: async () => {
            if (f.danneggiata) {
              mostraToast('errore', 'Questa foto non è leggibile: impossibile condividerla.');
              return;
            }
            try {
              const { renderFotoPulita } = await import('../render/renderAnnotata');
              const blob = await renderFotoPulita(await fotoIntera(f));
              await condividiOScarica(
                blob,
                nomeFileSicuro(f.didascalia || progetto.nome, 'jpg'),
                f.didascalia || progetto.nome
              );
            } catch (e) {
              mostraToast('errore', e instanceof Error ? e.message : 'Condivisione non riuscita.');
            }
          }
        },
        ...(f.ePianta
          ? []
          : [
              {
                testo: 'Crea pianta da questa foto',
                icona: 'rettangolo' as const,
                onClick: async () => {
                  if (f.danneggiata) {
                    mostraToast('errore', 'Questa foto non è leggibile: impossibile usarla come base.');
                    return;
                  }
                  try {
                    const p = await creaPiantaDaFoto(f.progettoId, await fotoIntera(f));
                    naviga({ nome: 'foto', id: p.id });
                  } catch (e) {
                    mostraToast('errore', e instanceof Error ? e.message : 'Pianta non creata.');
                  }
                }
              }
            ]),
        { testo: 'Sposta in sezione…', icona: 'sposta', onClick: () => setAssegnaFoto(f) },
        {
          testo: 'Sposta in un altro sopralluogo…',
          icona: 'sposta',
          onClick: () => setFotoDaSpostare(f)
        },
        {
          testo: 'Elimina foto…',
          icona: 'cestino',
          pericolo: true,
          onClick: () =>
            setConferma({
              titolo: 'Eliminare questa foto?',
              messaggio:
                'La foto e tutte le sue annotazioni verranno eliminate definitivamente.\nL’operazione NON è annullabile.',
              onConferma: () => void eliminaFoto(f.id)
            })
        }
      ]
    });
  };

  /**
   * Porta le misure del sopralluogo nel nesting.
   *
   * Le forme quotate sulle foto sono già i pezzi da produrre: diventano
   * rettangoli con la misura DI TAGLIO — reale più le abbondanze inserite —
   * dentro un piano di taglio nuovo, nella stessa cartella del sopralluogo.
   */
  /** importa un disegno SVG e lo archivia DENTRO questo progetto */
  const importaSvg = async (file: File) => {
    try {
      const [testo, { eSvg, misureSvg, nomeDaFile }] = await Promise.all([
        file.text(),
        import('../utils/svgDisegno')
      ]);
      if (!eSvg(testo)) {
        mostraToast('errore', `«${file.name}» non è un disegno SVG.`);
        return;
      }
      const m = misureSvg(testo);
      const id = nuovoId();
      await salvaDisegno(id, nomeDaFile(file.name), testo, {
        cartellaId: progetto.cartellaId,
        progettoId: progetto.id,
        larghezzaMm: m.larghezzaMm,
        altezzaMm: m.altezzaMm,
        misureReali: m.reali,
        origine: 'file'
      });
      naviga({ nome: 'disegno', id });
    } catch (e) {
      mostraToast('errore', e instanceof Error ? e.message : 'Importazione non riuscita.');
    }
  };

  const menuAllegato = (
    tipo: 'nesting' | 'disegno',
    voce: { id: string; nome: string },
    e: React.MouseEvent
  ) => {
    e.stopPropagation();
    const parola = tipo === 'nesting' ? 'piano di taglio' : 'disegno';
    setMenu({
      pos: { x: e.clientX, y: e.clientY },
      titolo: voce.nome,
      voci: [
        {
          testo: 'Rinomina…',
          icona: 'matita',
          onClick: () => setRinominaAllegato({ tipo, id: voce.id, nome: voce.nome })
        },
        {
          testo: 'Togli dal progetto',
          icona: 'sposta',
          onClick: async () => {
            const { spostaNesting, spostaDisegno } = await import('../db/repository');
            const dove = { cartellaId: progetto.cartellaId, progettoId: null };
            if (tipo === 'nesting') await spostaNesting(voce.id, dove);
            else await spostaDisegno(voce.id, dove);
            mostraToast('successo', `Spostato nella cartella del progetto.`);
          }
        },
        {
          testo: 'Elimina…',
          icona: 'cestino',
          pericolo: true,
          onClick: () =>
            setConferma({
              titolo: `Eliminare il ${parola} "${voce.nome}"?`,
              messaggio: 'L’operazione NON è annullabile.',
              onConferma: () =>
                void (tipo === 'nesting' ? eliminaNesting(voce.id) : eliminaDisegno(voce.id))
            })
        }
      ]
    });
  };

  const creaPianoDiTaglio = async () => {
    try {
      const [
        { pezziDaProgetto },
        { raggruppaPezzi, diagnosiPezzi },
        { essenzeDaPezzi }
      ] = await Promise.all([
        import('../pdf/report'),
        import('../geometry/pezziDaSopralluogo'),
        import('../utils/documentoNesting')
      ]);

      // stesso motore della distinta di taglio del PDF: forme riconosciute,
      // codici, famiglie di copie e misure con le abbondanze
      const pezzi = raggruppaPezzi(await pezziDaProgetto(progetto.id));

      const conto = { formeChiuse: 0, senzaMisura: 0, quoteLineari: 0, altre: 0 };
      if (pezzi.length === 0) {
        for (const f of foto) {
          const ann = await db.annotazioni.where('fotoId').equals(f.id).toArray();
          const d = diagnosiPezzi(ann, f);
          conto.formeChiuse += d.formeChiuse;
          conto.senzaMisura += d.senzaMisura;
          conto.quoteLineari += d.quoteLineari;
          conto.altre += d.altre;
        }
      }
      /**
       * SENZA MISURE IL PIANO SI FA LO STESSO, VUOTO.
       *
       * Prima qui ci si fermava con un avviso, e il piano di taglio non
       * nasceva: ma un sopralluogo può cominciare dal foglietto delle misure
       * scritte a mano, o da quelle dettate al telefono, e i pezzi si
       * incollano da testo dentro il piano. Pretendere che prima si quotino
       * delle foto è un vicolo cieco su un lavoro che sta già andando avanti.
       *
       * L'avviso resta, perché dice una cosa utile — che cosa si è trovato
       * sulle foto e perché non è diventato un pezzo — ma adesso accompagna
       * il piano invece di sbarrargli la strada.
       */
      const avvisoVuoto =
        conto.formeChiuse === 0
          ? conto.quoteLineari > 0
            ? `Piano di taglio vuoto: ci sono ${conto.quoteLineari} quote lineari ma nessuna forma chiusa. Incolla la lista dei pezzi, o quota un rettangolo sulle foto.`
            : 'Piano di taglio vuoto: nel sopralluogo non ci sono forme quotate. Incolla la lista dei pezzi, oppure quotane una sulle foto.'
          : `Piano di taglio vuoto: ${conto.formeChiuse} forme trovate, ma senza misure utilizzabili. Incolla la lista dei pezzi, o scrivi le misure sui lati.`;

      // il supporto del preset: il piano nasce già con la macchina giusta.
      // Con i materiali del preset, un'essenza per materiale, ognuna con la
      // sua bobina: i pezzi vanno in quella della loro forma
      const materiali = essenzeDaPezzi(pezzi, progetto.preset);
      const id = nuovoId();
      const nome = `Taglio — ${progetto.nome}`;
      await salvaNesting(
        id,
        nome,
        {
          versione: 2,
          nome,
          attivo: materiali[0].id,
          materiali,
          // le porte rilevate entrano subito: a strisce, finché non si sceglie il kit
          ...((await db.porte.where('progettoId').equals(progetto.id).count()) > 0
            ? { porte: { modi: {} } }
            : {})
        },
        { cartellaId: progetto.cartellaId, progettoId: progetto.id }
      );
      if (pezzi.length === 0) {
        mostraToast('info', avvisoVuoto);
      } else {
        const conAbb = pezzi.filter((p) => p.conAbbondanze).length;
        const stimati = pezzi.filter((p) => p.stimato);
        if (stimati.length > 0) {
          mostraToast(
            'errore',
            `Manca una misura su ${stimati.map((p) => p.nome.replace(/ .*/, '')).slice(0, 8).join(', ')}${stimati.length > 8 ? '…' : ''}: il lato con «?» è preso dal disegno. Nel piano ${stimati.length === 1 ? 'è segnato' : 'sono segnati'} con ≈: ${stimati.length === 1 ? 'misuralo' : 'misurali'} prima di tagliare.`,
            12000
          );
        }
        mostraToast(
          'successo',
          `${pezzi.length === 1 ? '1 pezzo portato' : `${pezzi.length} pezzi portati`} nel piano di taglio${
            conAbb > 0 ? `, di cui ${conAbb} con le abbondanze` : ''
          }${
            materiali.length > 1 ? `, divisi in ${materiali.length} materiali` : ''
          }.`
        );
      }
      naviga({ nome: 'nesting', id });
    } catch (e) {
      mostraToast(
        'errore',
        e instanceof Error ? e.message : 'Non è stato possibile creare il piano di taglio.'
      );
    }
  };

  const generaPdf = async (opzioni: OpzioniReport) => {
    try {
      setPdfInCorso('Preparazione…');
      // import dinamico: il motore PDF (~2 MB) non pesa sull'avvio dell'app
      const { generaReportPdf, documentoTaglioProgetto } = await import('../pdf/report');
      const blob = await generaReportPdf(progetto, (msg) => setPdfInCorso(msg), opzioni);

      // piano di taglio a parte: due PDF dentro un unico zip, perché la
      // condivisione di sistema accetta un file per volta
      if (opzioni.pianoDiTaglio === 'separato') {
        setPdfInCorso('Piano di taglio…');
        const taglio = await documentoTaglioProgetto(progetto);
        if (taglio) {
          const [{ generaPdfNesting }, JSZip] = await Promise.all([
            import('../pdf/nesting'),
            import('jszip').then((m) => m.default)
          ]);
          const pdfTaglio = await generaPdfNesting(taglio);
          const zip = new JSZip();
          zip.file(nomeFileSicuro(`report_${progetto.nome}`, 'pdf'), blob);
          zip.file(nomeFileSicuro(`taglio_${progetto.nome}`, 'pdf'), pdfTaglio);
          const pacchetto = await zip.generateAsync({ type: 'blob' });
          setPdfInCorso(null);
          await condividiOScarica(
            pacchetto,
            nomeFileSicuro(`${progetto.nome}_report_e_taglio`, 'zip'),
            progetto.nome
          );
          return;
        }
        mostraToast('info', 'Nessun pezzo da tagliare: esportato il solo report.');
      }

      setPdfInCorso(null);
      await condividiOScarica(blob, nomeFileSicuro(`report_${progetto.nome}`, 'pdf'), progetto.nome);
    } catch (e) {
      setPdfInCorso(null);
      mostraToast('errore', e instanceof Error ? e.message : 'Generazione PDF non riuscita.');
    }
  };

  const generaZip = async (opzioni: OpzioniReport) => {
    try {
      setPdfInCorso('Preparazione…');
      const { esportaProgettoZip } = await import('../utils/zipExport');
      const blob = await esportaProgettoZip(progetto, (msg) => setPdfInCorso(msg), opzioni);
      setPdfInCorso(null);
      await condividiOScarica(blob, nomeFileSicuro(`pacchetto_${progetto.nome}`, 'zip'), progetto.nome);
    } catch (e) {
      setPdfInCorso(null);
      mostraToast('errore', e instanceof Error ? e.message : 'Esportazione ZIP non riuscita.');
    }
  };

  /**
   * MANDA A MEDIS: misure reali dei vetri con l'esposizione e il nesting del piano di taglio, al
   * progetto pellicole di Medis (utils/invioMedis.ts, cloud/medis.ts).
   */
  const mandaSopralluogoAMedis = async () => {
    const c = leggiCollegamento();
    if (!c) return;
    setInvioMedis(true);
    try {
      const invio = await costruisciInvio(progetto.id);
      if (invio.vetri.length === 0) {
        mostraToast('info', 'Nessun vetro da mandare: quota almeno una forma chiusa sulle foto.');
        return;
      }
      const mq = invio.vetri.reduce((t, v) => t + (v.larghezzaMm * v.altezzaMm) / 1e6, 0);
      const senza = invio.vetri.filter((v) => !v.esposizione).length;
      const ok = window.confirm(
        `Mandare a Medis ${invio.vetri.length} vetri (${mq.toLocaleString('it-IT', { maximumFractionDigits: 2 })} m²)` +
          (invio.materiali.length ? ` e il nesting di ${invio.materiali.length} materiali` : ', senza piano di taglio') +
          '?' +
          (senza ? `\n\n${senza} vetri senza esposizione: in Medis andranno corretti.` : '')
      );
      if (!ok) return;
      const esito = await mandaAMedis(c, invio);
      if (!esito.ok) {
        mostraToast('errore', esito.errore);
        return;
      }
      const fatto = esito.creato ? 'Progetto creato in Medis.' : 'Progetto aggiornato in Medis.';
      const { link } = esito;
      if (!link) {
        mostraToast('successo', fatto);
        return;
      }
      // si apre dal pulsante, non da qui: dopo l'attesa dell'invio il telefono
      // non crede più che l'abbia chiesto un dito, e blocca la finestra
      setConferma({
        titolo: fatto,
        messaggio: 'Vuoi aprirlo in Medis?',
        testoConferma: 'Apri in Medis',
        innocua: true,
        onConferma: () => void window.open(link, '_blank', 'noopener')
      });
    } catch (e) {
      mostraToast('errore', e instanceof Error ? e.message : 'Invio a Medis non riuscito.');
    } finally {
      setInvioMedis(false);
    }
  };

  const sezioni = [...(progetto.sezioni ?? [])].sort((a, b) => a.ordine - b.ordine);
  const idsSezioni = new Set(sezioni.map((s) => s.id));
  // le piante (tele bianche) sono elencate a parte, non tra le foto
  const piante = foto.filter((f) => f.ePianta);
  const fotoReali = foto.filter((f) => !f.ePianta);
  const fotoDi = (sid: string | null) =>
    foto.filter(
      (f) =>
        !f.ePianta &&
        (sid === null ? !f.sezioneId || !idsSezioni.has(f.sezioneId) : f.sezioneId === sid)
    );

  const nuovaPianta = () =>
    unaVolta('nuova-pianta', async () => {
      const p = await creaPianta(progetto.id);
      naviga({ nome: 'foto', id: p.id });
    });

  /** importa foto direttamente in una sezione (null = nessuna sezione) */
  const aggiungiA = (sid: string | null, fonte: 'camera' | 'galleria') => {
    sezioneTarget.current = sid;
    (fonte === 'camera' ? inputCamera : inputGalleria).current?.click();
  };

  const apriMenuSezione = (s: Sezione, e: React.MouseEvent) => {
    e.stopPropagation();
    setMenu({
      pos: { x: e.clientX, y: e.clientY },
      voci: [
        { testo: 'Modifica (nome, etichetta)', icona: 'matita', onClick: () => setSezioneInModifica(s) },
        { testo: 'Scatta foto qui', icona: 'fotocamera', onClick: () => apriScatto(s.id) },
        { testo: 'Galleria / file qui', icona: 'immagine', onClick: () => aggiungiA(s.id, 'galleria') },
        {
          testo: 'Sposta in un altro sopralluogo…',
          icona: 'sposta',
          onClick: () => setSezioneDaTraslocare({ id: s.id, nome: s.nome, modo: 'sposta' })
        },
        {
          testo: 'Duplica in un altro sopralluogo…',
          icona: 'duplica',
          onClick: () => setSezioneDaTraslocare({ id: s.id, nome: s.nome, modo: 'duplica' })
        },
        {
          testo: 'Elimina sezione…',
          icona: 'cestino',
          pericolo: true,
          onClick: () =>
            setConferma({
              titolo: `Eliminare la sezione "${s.nome}"?`,
              messaggio: 'Le foto NON vengono eliminate: tornano “senza sezione”.',
              onConferma: () => void eliminaSezione(progetto.id, s.id)
            })
        }
      ]
    });
  };

  /** porta una foto in un altro sopralluogo e lo dice com'è andata */
  const traslocaFoto = async (f: FotoInGriglia, arrivo: Progetto, sezioneId: string | null) => {
    try {
      const esito = await spostaFotoInProgetto(f.id, arrivo.id, sezioneId);
      mostraToast(
        'successo',
        `Foto spostata in "${arrivo.nome}".` +
          raccontaTrasloco(esito),
        esito.materialiMancanti.length ? 9000 : 4000
      );
    } catch (e) {
      mostraToast('errore', e instanceof Error ? e.message : 'Spostamento non riuscito.');
    }
  };

  /** porta (o copia) un'intera sezione in un altro sopralluogo */
  const traslocaSezione = async (
    t: { id: string | null; nome: string; modo: 'sposta' | 'duplica' },
    aProgettoId: string
  ) => {
    try {
      const arrivo = await db.progetti.get(aProgettoId);
      const esito =
        t.modo === 'sposta'
          ? await spostaSezioneInProgetto(progetto.id, t.id, aProgettoId)
          : await duplicaSezioneInProgetto(progetto.id, t.id, aProgettoId);
      const verbo = t.modo === 'sposta' ? 'spostate' : 'duplicate';
      mostraToast(
        'successo',
        esito.foto === 0
          ? 'Non c’era nessuna foto da spostare.'
          : `${esito.foto} ${esito.foto === 1 ? 'foto' : 'foto'} ${verbo} in "${arrivo?.nome ?? 'il sopralluogo'}".` +
            raccontaTrasloco(esito),
        esito.materialiMancanti.length ? 9000 : 4000
      );
    } catch (e) {
      mostraToast('errore', e instanceof Error ? e.message : 'Operazione non riuscita.');
    }
  };

  /**
   * Il menu del gruppo «senza sezione». Non è una sezione vera, ma è lì che
   * finiscono le foto importate di fretta — ed è il caso più comune di
   * sopralluogo sbagliato: ci vogliono le stesse porte delle sezioni.
   */
  const apriMenuSenzaSezione = (e: React.MouseEvent) => {
    e.stopPropagation();
    const quante = fotoDi(null).length;
    const nome = sezioni.length > 0 ? 'Senza sezione' : 'Tutte le foto';
    setMenu({
      pos: { x: e.clientX, y: e.clientY },
      titolo: `${quante} ${quante === 1 ? 'foto' : 'foto'}`,
      voci: [
        {
          testo: 'Sposta tutte in un altro sopralluogo…',
          icona: 'sposta',
          onClick: () => setSezioneDaTraslocare({ id: null, nome, modo: 'sposta' })
        },
        {
          testo: 'Duplica tutte in un altro sopralluogo…',
          icona: 'duplica',
          onClick: () => setSezioneDaTraslocare({ id: null, nome, modo: 'duplica' })
        }
      ]
    });
  };

  const barraAggiungi = (sid: string | null) => (
    <div className="riga-aggiungi-sezione">
      <button className="btn piccolo" disabled={importInCorso} onClick={() => apriScatto(sid)}>
        <Icona nome="fotocamera" dimensione={18} /> Scatta
      </button>
      <button className="btn piccolo" disabled={importInCorso} onClick={() => aggiungiA(sid, 'galleria')}>
        <Icona nome="immagine" dimensione={18} /> Galleria / file
      </button>
    </div>
  );

  /** l'esposizione si dice foto per foto (scelta di Matteo, dicembre 2026): un tocco sulla bussola */
  const conMedis = !!leggiCollegamento();
  const apriMenuEsposizione = (f: FotoInGriglia, e: React.MouseEvent) => {
    e.stopPropagation();
    setMenu({
      pos: { x: e.clientX, y: e.clientY },
      titolo: 'Da che parte guardano i vetri?',
      voci: [
        { testo: '🧭 Misura con la bussola del telefono…', onClick: () => setBussolaFoto(f) },
        // a mano fra gli 8 settori: i gradi esatti di una misura precedente non valgono più
        ...ESPOSIZIONI.map((x) => ({
          testo: (f.esposizione === x.valore ? '✓ ' : '') + x.nome,
          onClick: () =>
            void aggiornaFoto(f.id, { esposizione: x.valore, esposizioneGradi: undefined })
        })),
        ...(f.esposizione
          ? [
              {
                testo: 'Non detta',
                onClick: () =>
                  void aggiornaFoto(f.id, { esposizione: undefined, esposizioneGradi: undefined })
              }
            ]
          : [])
      ]
    });
  };

  const grigliaFoto = (lista: FotoInGriglia[]) => (
    <div className="griglia-foto">
      {lista.map((f) => (
        <button
          key={f.id}
          className="cella-foto"
          onClick={() => naviga({ nome: 'foto', id: f.id })}
          onContextMenu={(e) => {
            e.preventDefault();
            apriMenuFoto(f, e);
          }}
        >
          <ImmagineBlob dati={f.miniatura} tipo={f.miniaturaTipo} alt={f.didascalia || 'Foto'} />
          <AnteprimaAnnotata foto={f} annotazioni={annotazioniFoto?.get(f.id)} />
          <span
            className="btn icona"
            role="button"
            aria-label="Azioni foto"
            style={{ position: 'absolute', top: 6, right: 6, background: 'rgba(0,0,0,0.55)' }}
            onClick={(e) => apriMenuFoto(f, e)}
          >
            ⋮
          </span>
          {f.didascalia && <span className="didascalia">{f.didascalia}</span>}
          {conMedis && (
            <span
              role="button"
              data-esposizione={f.esposizione ?? ''}
              aria-label="Esposizione dei vetri della foto"
              title="Da che parte guardano i vetri di questa foto"
              style={{
                position: 'absolute',
                top: 6,
                left: 6,
                padding: '3px 8px',
                borderRadius: 999,
                fontSize: 13,
                fontWeight: 600,
                color: '#fff',
                background: f.esposizione ? 'rgba(0,0,0,0.6)' : 'rgba(200,60,40,0.85)'
              }}
              onClick={(e) => apriMenuEsposizione(f, e)}
            >
              🧭 {f.esposizione ? SIGLA_ESPOSIZIONE[f.esposizione] : '?'}
              {f.esposizioneGradi != null ? ` ${f.esposizioneGradi}°` : ''}
            </span>
          )}
        </button>
      ))}
    </div>
  );

  return (
    <div className="app">
      <header className="barra">
        <button
          className="btn icona"
          aria-label="Indietro"
          onClick={() => naviga({ nome: 'archivio', cartellaId: progetto.cartellaId })}
        >
          <Icona nome="indietro" />
        </button>
        <h1>{progetto.nome}</h1>
        <StatoApp />
      </header>
      <main className="contenuto">
        {/*
          LA SCHEDA DEL SOPRALLUOGO.
          Diceva «Cliente non indicato», «Luogo non indicato» e poi tre righe
          blu per spiegare che toccandola si modifica: su un telefono erano
          cinque righe, quasi tutte per dire che non c'era niente da dire. Il
          nome del progetto è già nella barra sopra; qui va quel che lo
          distingue — cliente, luogo, etichetta — e quando non c'è si scrive
          una riga sola, che è anche l'invito a metterlo. La freccetta dice
          che si tocca: non serve una frase.
          Lo stato scende su una riga sua. Prima era un menù a tendina DENTRO
          il pulsante: due comandi uno dentro l'altro, che il browser non
          sa annunciare e che rubava larghezza al nome del cliente.
        */}
        <section className="testa-progetto">
          <button className="dati" onClick={() => setModificaDati(true)}>
            <span className="glifo neutro">
              <Icona nome="matita" dimensione={20} />
            </span>
            <span className="corpo">
              {progetto.cliente || progetto.luogo ? (
                <>
                  <span className="titolo">
                    <span className="nome">{progetto.cliente || progetto.luogo}</span>
                    {progetto.etichetta ? (
                      <span className="badge-etichetta">{progetto.etichetta}</span>
                    ) : null}
                  </span>
                  {progetto.cliente && progetto.luogo && (
                    <span className="sotto">{progetto.luogo}</span>
                  )}
                </>
              ) : (
                <span className="titolo">
                  <span className="nome manca">Tocca per aggiungere cliente, luogo ed etichetta</span>
                  {progetto.etichetta ? (
                    <span className="badge-etichetta">{progetto.etichetta}</span>
                  ) : null}
                </span>
              )}
              {progetto.note && <span className="sotto nota">{progetto.note}</span>}
            </span>
            <Icona nome="avanti" dimensione={18} />
          </button>
          <div className="stato">
            <span>Stato del lavoro</span>
            <SelettoreStato progetto={progetto} />
          </div>
          {/*
            IL PRESET sta qui e non fra le tessere: è configurazione del
            lavoro, come il cliente e l'etichetta, non un'azione. E dicendo
            in una riga cosa contiene si sa sempre da dove parte quello che
            si disegna, senza doverlo aprire.
          */}
          <button className="dati preset" onClick={() => setPresetAperto(true)}>
            <span className="corpo">
              <span className="sotto">Preset del lavoro</span>
              <span className="valore">
                {riassuntoPreset(progetto.preset) ?? 'Non impostato: si parte da zero'}
              </span>
            </span>
            <Icona nome="avanti" dimensione={18} />
          </button>
        </section>

        {/*
          LE AZIONI DEL SOPRALLUOGO, a tessere uguali.
          Erano una riga che andava a capo da sola: etichette lunghe spezzate a
          metà, tessere di tre altezze diverse e «Panoramica» che usciva dal
          bordo. Tre per riga, stessa misura, icona sopra e nome sotto: le tre
          righe dicono anche tre cose diverse — mettere dentro le foto,
          ordinarle, portarle fuori.
        */}
        <div className="azioni-progetto">
          <button
            className="btn primario"
            disabled={importInCorso}
            onClick={() => apriScatto(null)}
          >
            <Icona nome="fotocamera" dimensione={22} />
            <span>Scatta</span>
          </button>
          <button className="btn" disabled={importInCorso} onClick={() => aggiungiA(null, 'galleria')}>
            <Icona nome="immagine" dimensione={22} />
            <span>Galleria</span>
          </button>
          <button
            className="btn"
            disabled={importInCorso}
            onClick={() => {
              sezioneTarget.current = null;
              apriPanoramica();
            }}
          >
            <Icona nome="immagine" dimensione={22} />
            <span>Panoramica</span>
          </button>
          <button className="btn" onClick={() => setSezioneInModifica('nuova')}>
            <Icona nome="cartella-piu" dimensione={22} />
            <span>Nuova sezione</span>
          </button>
          {/* i codici delle misure cominciano dalla lettera della foto: qui si
              vedono tutte insieme e si cambiano guardandole */}
          <button className="btn" onClick={() => setNomenclaturaAperta(true)}>
            <Icona nome="matita" dimensione={22} />
            <span>Nomenclatura</span>
          </button>
          <button className="btn" onClick={() => void nuovaPianta()}>
            <Icona nome="rettangolo" dimensione={22} />
            <span>Nuova pianta</span>
          </button>
          <button
            className="btn"
            disabled={pdfInCorso !== null}
            title="Esporta il report in PDF o tutto in uno ZIP"
            onClick={() => {
              if (foto.length === 0) {
                mostraToast('info', 'Aggiungi almeno una foto per generare il report.');
                return;
              }
              setOpzioniPdfAperte(true);
            }}
          >
            <Icona nome="condividi" dimensione={22} />
            <span>Esporta</span>
          </button>
          <button className="btn" onClick={() => void unaVolta('piano-di-taglio', creaPianoDiTaglio)}>
            <Icona nome="griglia" dimensione={22} />
            <span>Piano di taglio</span>
          </button>
          {leggiCollegamento() && (
            <button
              className="btn"
              disabled={invioMedis}
              title="Manda misure dei vetri, esposizioni e nesting al progetto pellicole di Medis"
              onClick={() => void mandaSopralluogoAMedis()}
            >
              <Icona nome="condividi" dimensione={22} />
              <span>{invioMedis ? 'Invio…' : 'Manda a Medis'}</span>
            </button>
          )}
          <button className="btn" onClick={() => inputSvg.current?.click()}>
            <Icona nome="disegno" dimensione={22} />
            <span>Apri SVG</span>
          </button>
          <input
            ref={inputSvg}
            type="file"
            accept=".svg,image/svg+xml"
            className="file-nascosto"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void importaSvg(f);
            }}
          />
        </div>

        <input
          ref={inputCamera}
          type="file"
          accept="image/*"
          capture="environment"
          className="file-nascosto"
          onChange={(e) => void acquisisci(e.target.files)}
        />
        <input
          ref={inputGalleria}
          type="file"
          accept="image/*"
          multiple
          className="file-nascosto"
          onChange={(e) => void acquisisci(e.target.files)}
        />
        {scattoAperto && (
          <ScattoRapido
            richiesta={scattoAperto.richiesta}
            onScatto={async (blob) => {
              const e = await salvaFoto([blob], true);
              contoScatti.current.oscurati += e.oscurati;
              contoScatti.current.senzaRilevamento += e.senzaRilevamento;
              // non entrata (spazio finito): il mirino la conta fra le perse,
              // e alla fine non dice «salvata» di una foto che non c'è
              if (e.importate === 0) throw new Error('foto non salvata');
            }}
            onChiudi={(quante) => {
              setScattoAperto(null);
              const { oscurati, senzaRilevamento } = contoScatti.current;
              contoScatti.current = { oscurati: 0, senzaRilevamento: 0 };
              if (quante > 0) {
                mostraToast(
                  'successo',
                  quante === 1
                    ? 'Foto salvata nel sopralluogo.'
                    : `${quante} foto salvate nel sopralluogo.`
                );
              }
              // quello che riguarda la privacy si dice sempre, anche se gli
              // avvisi scatto per scatto sono stati taciuti
              if (oscurati > 0) {
                mostraToast(
                  'info',
                  (oscurati === 1
                    ? 'Un’area è stata oscurata automaticamente (privacy: possibile volto). '
                    : `${oscurati} aree sono state oscurate automaticamente (privacy: possibili volti). `) +
                    'Nell’editor, con il pulsante 👤, puoi toglierle o aggiungerne.'
                );
              }
              if (senzaRilevamento > 0) {
                mostraToast(
                  'errore',
                  senzaRilevamento === 1
                    ? 'Attenzione: il rilevamento dei volti non è riuscito su una foto. Controllala con «Volti» nell’editor.'
                    : `Attenzione: il rilevamento dei volti non è riuscito su ${senzaRilevamento} foto. Controllale con «Volti» nell’editor.`
                );
              }
            }}
            onRipiego={() => {
              setScattoAperto(null);
              // la sezione di arrivo è già scelta: si cambia solo strada
              inputCamera.current?.click();
            }}
          />
        )}
        {panoramicaAperta && (
          <Panoramica
            richiesta={panoramicaAperta.richiesta}
            onFatta={async (blob, scatti) => {
              await salvaPanoramica(blob, scatti);
            }}
            onChiudi={chiudiPanoramica}
          />
        )}

        <h2>Foto ({fotoReali.length})</h2>
        {fotoReali.length === 0 && sezioni.length === 0 ? (
          <div className="vuoto">
            <div className="grande">
              <Icona nome="fotocamera" dimensione={46} />
            </div>
            <p>Nessuna foto. Scatta la prima foto del sopralluogo.</p>
            <p style={{ fontSize: 13, color: 'var(--testo-2)' }}>
              Suggerimento: crea delle sezioni (es. Piano 1, Piano 2) per organizzare le foto;
              l’etichetta della sezione (P1, P2) entra nei codici delle misure.
            </p>
          </div>
        ) : (
          <>
            {sezioni.map((s) => (
              <section key={s.id} className="gruppo-sezione">
                <div className="intestazione-sezione">
                  <h3>
                    {s.nome}
                    {s.etichetta ? <span className="badge-etichetta">{s.etichetta}</span> : null}
                    <span className="conta-sezione">{fotoDi(s.id).length}</span>
                  </h3>
                  <button
                    className="btn icona"
                    aria-label={`Azioni sezione ${s.nome}`}
                    onClick={(e) => apriMenuSezione(s, e)}
                  >
                    ⋮
                  </button>
                </div>
                {fotoDi(s.id).length > 0 ? (
                  grigliaFoto(fotoDi(s.id))
                ) : (
                  <p className="sezione-vuota">Sezione vuota: aggiungi le foto qui sotto.</p>
                )}
                {barraAggiungi(s.id)}
              </section>
            ))}
            {(fotoDi(null).length > 0 || sezioni.length > 0) && (
              <section className="gruppo-sezione">
                <div className="intestazione-sezione">
                  <h3>
                    {sezioni.length > 0 ? 'Senza sezione' : 'Tutte le foto'}
                    <span className="conta-sezione">{fotoDi(null).length}</span>
                  </h3>
                  {fotoDi(null).length > 0 && (
                    <button
                      className="btn icona"
                      aria-label="Azioni foto senza sezione"
                      onClick={(e) => apriMenuSenzaSezione(e)}
                    >
                      ⋮
                    </button>
                  )}
                </div>
                {fotoDi(null).length > 0 && grigliaFoto(fotoDi(null))}
                {barraAggiungi(null)}
              </section>
            )}
          </>
        )}

        {piante.length > 0 && (
          <section className="gruppo-sezione">
            <div className="intestazione-sezione">
              <h3>
                Piante stanza
                <span className="conta-sezione">{piante.length}</span>
              </h3>
            </div>
            {grigliaFoto(piante)}
          </section>
        )}

        {/* quello che è archiviato dentro il progetto: sta qui, non sciolto
            nella cartella, e si apre con un tocco */}
        {((pianiDiTaglio?.length ?? 0) > 0 || (disegni?.length ?? 0) > 0) && (
          <>
            <div className="sez-testa">
              <h2 className="sez-titolo">Piani di taglio e disegni</h2>
              {!selezione && (
                <button className="btn piccolo" onClick={() => setSelezione([])}>
                  <Icona nome="check" dimensione={17} /> Seleziona
                </button>
              )}
            </div>
            <div className="lista-griglia">
              {(pianiDiTaglio ?? []).map((l: LavoroNesting) => (
                <button
                  key={l.id}
                  className={`scheda${preso('nesting', l.id) ? ' presa' : ''}`}
                  onClick={() =>
                    selezione ? cambia('nesting', l.id) : naviga({ nome: 'nesting', id: l.id })
                  }
                >
                  {selezione ? (
                    <span className={`spunta${preso('nesting', l.id) ? ' presa' : ''}`}>
                      {preso('nesting', l.id) && <Icona nome="check" dimensione={16} />}
                    </span>
                  ) : (
                    <span className="glifo taglio">
                      <Icona nome="griglia" dimensione={22} />
                    </span>
                  )}
                  <span className="corpo">
                    <div className="titolo">
                      <span className="nome">{l.nome}</span>
                      <span className="badge-etichetta">Taglio</span>
                    </div>
                    <div className="sotto">{formattaData(l.modificatoIl)}</div>
                  </span>
                  <span
                    className="btn icona"
                    role="button"
                    aria-label={`Azioni piano di taglio ${l.nome}`}
                    onClick={(e) => menuAllegato('nesting', l, e)}
                  >
                    <Icona nome="altro" />
                  </span>
                </button>
              ))}
              {(disegni ?? []).map((d: DisegnoSvg) => (
                <button
                  key={d.id}
                  className={`scheda${preso('disegno', d.id) ? ' presa' : ''}`}
                  onClick={() =>
                    selezione ? cambia('disegno', d.id) : naviga({ nome: 'disegno', id: d.id })
                  }
                >
                  {selezione ? (
                    <span className={`spunta${preso('disegno', d.id) ? ' presa' : ''}`}>
                      {preso('disegno', d.id) && <Icona nome="check" dimensione={16} />}
                    </span>
                  ) : (
                    <span className="glifo disegno">
                      <Icona nome="disegno" dimensione={22} />
                    </span>
                  )}
                  <span className="corpo">
                    <div className="titolo">
                      <span className="nome">{d.nome}</span>
                      <span className="badge-etichetta">SVG</span>
                    </div>
                    <div className="sotto">
                      {d.larghezzaMm && d.altezzaMm
                        ? `${Math.round(d.larghezzaMm)} × ${Math.round(d.altezzaMm)} mm · `
                        : ''}
                      {formattaData(d.modificatoIl)}
                    </div>
                  </span>
                  <span
                    className="btn icona"
                    role="button"
                    aria-label={`Azioni disegno ${d.nome}`}
                    onClick={(e) => menuAllegato('disegno', d, e)}
                  >
                    <Icona nome="altro" />
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
        {importInCorso && <p style={{ color: 'var(--testo-2)' }}>Importazione foto in corso…</p>}
        {pdfInCorso && <p style={{ color: 'var(--testo-2)' }}>{pdfInCorso}</p>}
      </main>

      {opzioniPdfAperte && (
        <PannelloOpzioniPdf
          titolo="Esporta PDF o pacchetto ZIP"
          foto={foto}
          preparaImmagini={async () => (await import('../pdf/report')).preparaImmaginiProgetto(progetto.id)}
          generaAnteprima={async (opz, img) =>
            (await import('../pdf/report')).generaReportPdf(progetto, undefined, opz, img)
          }
          onChiudi={() => setOpzioniPdfAperte(false)}
          onGenera={(opzioni) => {
            setOpzioniPdfAperte(false);
            void generaPdf(opzioni);
          }}
          onGeneraZip={(opzioni) => {
            setOpzioniPdfAperte(false);
            void generaZip(opzioni);
          }}
          conPianoDiTaglio
        />
      )}
      {modificaDati && <FormDatiProgetto progetto={progetto} onChiudi={() => setModificaDati(false)} />}
      {presetAperto && (
        <PresetLavoro
          preset={progetto.preset}
          // il lavoro complesso: un preset per materiale, niente predefinito
          perMateriale={progetto.tipo === 'complesso'}
          richiediMateriali={progetto.tipo === 'complesso'}
          usoMateriali={usoMateriali}
          quanteForme={formeDelLavoro.length}
          onSalva={(p) => void aggiornaProgetto(progetto.id, { preset: p })}
          onApplicaTutto={(p) => void applicaPresetATutte(p)}
          onChiudi={() => setPresetAperto(false)}
        />
      )}
      {nomenclaturaAperta && (
        <Nomenclatura progetto={progetto} onChiudi={() => setNomenclaturaAperta(false)} />
      )}
      {bussolaFoto && <BussolaTelefono foto={bussolaFoto} onChiudi={() => setBussolaFoto(null)} />}
      {sezioneInModifica && (
        <FormSezione
          sezione={sezioneInModifica === 'nuova' ? null : sezioneInModifica}
          onChiudi={() => setSezioneInModifica(null)}
          onSalva={async (nome, etichetta) => {
            if (sezioneInModifica === 'nuova') await creaSezione(progetto.id, nome, etichetta);
            else await aggiornaSezione(progetto.id, sezioneInModifica.id, { nome, etichetta });
          }}
        />
      )}
      {assegnaFoto && (
        <SelettoreSezione
          sezioni={sezioni}
          attuale={assegnaFoto.sezioneId ?? null}
          onChiudi={() => setAssegnaFoto(null)}
          onScegli={async (sid) => {
            await assegnaFotoSezione(assegnaFoto.id, sid);
            setAssegnaFoto(null);
          }}
        />
      )}
      {/* UNA FOTO CHE CAMBIA SOPRALLUOGO: prima dove, poi in quale sezione */}
      {fotoDaSpostare && (
        <SelettoreCartella
          soloProgetti
          escludiProgettoId={progetto.id}
          titolo="Sposta la foto nel sopralluogo…"
          onChiudi={() => setFotoDaSpostare(null)}
          onScegli={async (dove) => {
            if (!dove.progettoId) return;
            const f = fotoDaSpostare;
            setFotoDaSpostare(null);
            const arrivo = await db.progetti.get(dove.progettoId);
            if (!arrivo) return;
            // se di là ci sono sezioni si chiede dove posarla, se no si va
            if ((arrivo.sezioni ?? []).length > 0) setSezioniArrivo({ foto: f, progetto: arrivo });
            else await traslocaFoto(f, arrivo, null);
          }}
        />
      )}
      {sezioniArrivo && (
        <SelettoreSezione
          sezioni={[...(sezioniArrivo.progetto.sezioni ?? [])].sort((a, b) => a.ordine - b.ordine)}
          attuale={null}
          titolo={`Dove, in "${sezioniArrivo.progetto.nome}"`}
          onChiudi={() => setSezioniArrivo(null)}
          onScegli={async (sid) => {
            const { foto: f, progetto: arrivo } = sezioniArrivo;
            setSezioniArrivo(null);
            await traslocaFoto(f, arrivo, sid);
          }}
        />
      )}
      {/* UNA SEZIONE INTERA che cambia sopralluogo, spostata o copiata */}
      {sezioneDaTraslocare && (
        <SelettoreCartella
          soloProgetti
          escludiProgettoId={progetto.id}
          titolo={
            sezioneDaTraslocare.modo === 'sposta'
              ? `Sposta "${sezioneDaTraslocare.nome}" nel sopralluogo…`
              : `Duplica "${sezioneDaTraslocare.nome}" nel sopralluogo…`
          }
          onChiudi={() => setSezioneDaTraslocare(null)}
          onScegli={async (dove) => {
            if (!dove.progettoId) return;
            const t = sezioneDaTraslocare;
            setSezioneDaTraslocare(null);
            await traslocaSezione(t, dove.progettoId);
          }}
        />
      )}
      {rinominaAllegato && (
        <Modale titolo="Rinomina" onChiudi={() => setRinominaAllegato(null)}>
          <div className="campo">
            <label>Nome</label>
            <input
              type="text"
              autoFocus
              defaultValue={rinominaAllegato.nome}
              onChange={(e) =>
                setRinominaAllegato({ ...rinominaAllegato, nome: e.target.value })
              }
            />
          </div>
          <div className="riga-pulsanti">
            <button className="btn" onClick={() => setRinominaAllegato(null)}>
              Annulla
            </button>
            <button
              className="btn primario"
              disabled={!rinominaAllegato.nome.trim()}
              onClick={async () => {
                const { tipo, id: idAll, nome } = rinominaAllegato;
                setRinominaAllegato(null);
                if (tipo === 'nesting') await rinominaNesting(idAll, nome.trim());
                else await rinominaDisegno(idAll, nome.trim());
              }}
            >
              Salva
            </button>
          </div>
        </Modale>
      )}
      <ConfermaDialog richiesta={conferma} onChiudi={() => setConferma(null)} />
      {menu && (
        <MenuContesto
          posizione={menu.pos}
          titolo={menu.titolo}
          voci={menu.voci}
          onChiudi={() => setMenu(null)}
        />
      )}
      {selezione && (
        <BarraSelezione
          quante={selezione.length}
          inCorso={invioInCorso}
          onCondividi={() => void condividiScelti()}
          onAnnulla={() => setSelezione(null)}
        />
      )}
    </div>
  );
}

function SelettoreStato({ progetto }: { progetto: Progetto }) {
  return (
    <select
      aria-label="Stato del progetto"
      value={progetto.stato}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => void aggiornaProgetto(progetto.id, { stato: e.target.value as StatoProgetto })}
      style={{
        background: 'var(--sfondo-3)',
        border: '1px solid var(--bordo)',
        borderRadius: 10,
        padding: '10px',
        minHeight: 44
      }}
    >
      <option value="bozza">Bozza</option>
      <option value="in_corso">In corso</option>
      <option value="completato">Completato</option>
    </select>
  );
}

function FormSezione({
  sezione,
  onChiudi,
  onSalva
}: {
  sezione: Sezione | null;
  onChiudi: () => void;
  onSalva: (nome: string, etichetta: string) => Promise<void>;
}) {
  const [nome, setNome] = useState(sezione?.nome ?? '');
  const [etichetta, setEtichetta] = useState(sezione?.etichetta ?? '');
  return (
    <Modale
      titolo={sezione ? 'Modifica sezione' : 'Nuova sezione'}
      onChiudi={onChiudi}
      centro
      tieni={nome !== (sezione?.nome ?? '') || etichetta !== (sezione?.etichetta ?? '')}
    >
      <div className="campo">
        <label>Nome (es. Piano 1)</label>
        <input autoFocus value={nome} onChange={(e) => setNome(e.target.value)} />
      </div>
      <div className="campo">
        <label>Etichetta (codice nelle misure, es. P1)</label>
        <input
          value={etichetta}
          maxLength={6}
          placeholder="facoltativa — es. P1"
          onChange={(e) => setEtichetta(e.target.value)}
          style={{ width: 180 }}
        />
        <p className="aiuto" style={{ marginTop: 4 }}>
          Compare davanti ai codici delle misure (es. <strong>P1</strong>.A1.1) e fa ripartire da
          .1 la numerazione dei duplicati di questa sezione.
        </p>
      </div>
      <div className="riga-pulsanti">
        <button className="btn" onClick={onChiudi}>
          Annulla
        </button>
        <button
          className="btn primario"
          disabled={!nome.trim()}
          onClick={() =>
            void unaVolta('salva-sezione', async () => {
              await onSalva(nome, etichetta);
              onChiudi();
            })
          }
        >
          Salva
        </button>
      </div>
    </Modale>
  );
}

function SelettoreSezione({
  sezioni,
  attuale,
  titolo,
  onChiudi,
  onScegli
}: {
  sezioni: Sezione[];
  attuale: string | null;
  titolo?: string;
  onChiudi: () => void;
  onScegli: (sezioneId: string | null) => void | Promise<void>;
}) {
  return (
    <Modale titolo={titolo ?? 'Sposta in sezione'} onChiudi={onChiudi} centro>
      <button className="scheda" onClick={() => void onScegli(null)}>
        <span className="corpo">
          <div className="titolo">Senza sezione</div>
        </span>
        {attuale === null ? <Icona nome="check" className="vai" /> : null}
      </button>
      {sezioni.map((s) => (
        <button key={s.id} className="scheda" onClick={() => void onScegli(s.id)}>
          <span className="glifo neutro">
            <Icona nome="piano" dimensione={20} />
          </span>
          <span className="corpo">
            <div className="titolo">
              {s.nome}
              {s.etichetta ? <span className="badge-etichetta">{s.etichetta}</span> : null}
            </div>
          </span>
          {attuale === s.id ? <Icona nome="check" className="vai" /> : null}
        </button>
      ))}
      {sezioni.length === 0 && (
        <p className="aiuto">Nessuna sezione: creane una con “Nuova sezione”.</p>
      )}
    </Modale>
  );
}

function FormDatiProgetto({ progetto, onChiudi }: { progetto: Progetto; onChiudi: () => void }) {
  const [nome, setNome] = useState(progetto.nome);
  const [cliente, setCliente] = useState(progetto.cliente);
  const [clienteId, setClienteId] = useState<string | null>(progetto.clienteId ?? null);
  const [luogo, setLuogo] = useState(progetto.luogo);
  const [note, setNote] = useState(progetto.note);
  const [etichetta, setEtichetta] = useState(progetto.etichetta ?? '');
  const [scegliCliente, setScegliCliente] = useState(false);

  // Autosave alla chiusura: nessun dato perso anche senza "Salva" esplicito
  const salva = async () => {
    if (!nome.trim()) {
      mostraToast('errore', 'Il nome del progetto non può essere vuoto.');
      return;
    }
    await aggiornaProgetto(progetto.id, {
      nome: nome.trim(),
      cliente,
      clienteId,
      luogo,
      note,
      etichetta: etichetta.trim() || undefined
    });
    onChiudi();
  };

  return (
    <Modale titolo="Dati del progetto" onChiudi={() => void salva()}>
      <div className="campo">
        <label>Nome del progetto *</label>
        <input value={nome} onChange={(e) => setNome(e.target.value)} />
      </div>
      <div className="campo">
        <label>Cliente {clienteId ? '(collegato all’anagrafica)' : ''}</label>
        <div style={{ display: 'flex', gap: 8 }}>
          <input value={cliente} onChange={(e) => setCliente(e.target.value)} style={{ flex: 1 }} />
          <button className="btn icona" onClick={() => setScegliCliente(true)} type="button" aria-label="Scegli cliente">
            <Icona nome="persone" />
          </button>
        </div>
      </div>
      {scegliCliente && (
        <SelettoreCliente
          onChiudi={() => setScegliCliente(false)}
          onScegli={(c) => {
            setClienteId(c?.id ?? null);
            if (c) setCliente(c.nome);
          }}
        />
      )}
      <div className="campo">
        <label>Luogo / indirizzo</label>
        <input value={luogo} onChange={(e) => setLuogo(e.target.value)} />
      </div>
      <div className="campo">
        <label>Etichetta (codice nelle forme, es. P1)</label>
        <input
          value={etichetta}
          maxLength={6}
          placeholder="facoltativa"
          onChange={(e) => setEtichetta(e.target.value)}
          style={{ width: 140 }}
        />
      </div>
      <div className="campo">
        <label>Note generali (compaiono nel PDF)</label>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <div className="riga-pulsanti">
        <button className="btn primario" onClick={() => void salva()}>
          Salva
        </button>
      </div>
    </Modale>
  );
}
