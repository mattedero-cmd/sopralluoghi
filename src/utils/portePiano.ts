/**
 * LE PORTE NEL PIANO DI TAGLIO.
 *
 * Le porte rilevate nel sopralluogo arrivano nel piano di taglio con il numero
 * che danno le etichette sulle foto. Per ogni tipo di porta si decide come si
 * taglia:
 *
 * - **kit**: ogni pezzo alla sua misura esatta. I pezzi vanno in un'essenza
 *   tutta loro («Porte (kit)», su bobina): si impaginano insieme fra loro e
 *   mai con le forme delle pareti, come succede in laboratorio;
 * - **strisce**: i pezzi si tagliano da rotoli della loro larghezza, e i rotoli
 *   si ricavano tagliando le bobine. Il piano delle bobine (larghezze dei
 *   rotoli, scorte, avanzi) lo fa il rilievo porta; qui si tengono le sue scelte
 *   e un riepilogo per il PDF.
 *
 * I pezzi dell'essenza dei kit si rifanno da soli quando cambiano le porte, le
 * etichette o la scelta: non si modificano a mano. Si possono però portare su
 * un altro rotolo o dividere in teli: restano legati alla loro porta, e il kit
 * tiene solo quelli che avanzano.
 */

import type { Porta, PresetProgetto, Venatura } from '../db/types';
import type { LegameKit, PezzoNesting } from '../geometry/nesting';
import type { DocumentoNesting, MaterialeNesting } from './documentoNesting';
import { materialeNuovo } from './documentoNesting';
import { nuovoId } from './id';
import { prossimaTinta } from './tinte';
import { siglaPezzo } from './sigle';
import { materialeDelPreset, supportoDelMateriale } from './preset';
import { materialeRiga } from './porteMateriali';

export type ModoPorta = 'kit' | 'strisce';

/** Riepilogo del piano delle strisce, come lo consegna il rilievo porta. */
export interface RiepilogoStrisce {
  /** il materiale di questo piano (nome; '' = senza materiale), con i colori diversi */
  materiale?: string;
  /** larghezza della bobina madre (mm) */
  larghezza: number;
  /** metri di un rotolo */
  metriRotolo: number;
  /** bobine madri da tagliare */
  bobine: number;
  rotoli: Array<{
    larghezza: number;
    da: number;
    metri: number;
    rotoli: number;
    pezzi: Array<{ larghezza: number; lunghezza: number; quantita: number; nomi: string[] }>;
    /** rotoli di scorta di questa larghezza */
    scorta?: number;
    /** pezzi previsti, porta per porta */
    dettaglio?: Array<{ sigla?: string; pezzo: string; porta: string; quantita: number; larghezza: number; lunghezza: number }>;
  }>;
  /** come si taglia ogni gruppo di bobine uguali */
  tagli: Array<{
    bobine: number;
    strisce: Array<{ larghezza: number; scorta: boolean; intero: boolean }>;
    daDecidere: boolean;
  }>;
}

export interface PorteNesting {
  /** kit o strisce, per tipo di porta (id della porta); assente = strisce */
  modi: Record<string, ModoPorta>;
  /** essenza dove stanno i pezzi dei kit (delle porte senza materiale) */
  materialeKit?: string;
  /**
   * LE ESSENZE DEI KIT, UNA PER MATERIALE: id del materiale del preset →
   * id dell'essenza. Un kit di acidato e uno di sicurezza non stanno sulla
   * stessa bobina.
   */
  kitPerMateriale?: Record<string, string>;
  /** scelte del piano delle strisce (formato del rilievo porta) */
  piano?: Record<string, unknown>;
  /**
   * ultimo riepilogo del piano delle strisce: uno per materiale (le porte
   * salvate prima ne hanno uno solo, non in elenco)
   */
  riepilogo?: RiepilogoStrisce | RiepilogoStrisce[] | null;
  /** porte e quantità da cui è nato il riepilogo: se cambiano, va rifatto */
  firma?: string;
}

/** I piani delle bobine delle porte a strisce, uno per materiale. */
export function riepiloghiStrisce(r: PorteNesting['riepilogo']): RiepilogoStrisce[] {
  if (!r) return [];
  return (Array.isArray(r) ? r : [r]).filter((x) => x && typeof x === 'object' && Array.isArray(x.rotoli));
}

/** Porte a strisce e quantità: cambia quando il piano delle bobine va rifatto. */
export function firmaStrisce(porte: Porta[], conto: Map<string, number>): string {
  return porte
    .map((p) => `${p.id}:${conto.get(p.id) ?? 0}:${p.modificatoIl}`)
    .sort()
    .join('|');
}

export const NOME_MATERIALE_KIT = 'Porte (kit)';

export function modoPorta(porte: PorteNesting | undefined, id: string): ModoPorta {
  return porte?.modi[id] ?? 'strisce';
}

/**
 * I pezzi dei kit: per ogni porta in kit, i suoi pezzi per il numero di porte.
 *
 * LA VENATURA VA PER IL LATO LUNGO. Il montante ha la fibra dal basso verso
 * l'alto, il traverso da destra a sinistra, la faccia dell'anta per la sua
 * altezza: in ogni pezzo della porta la fibra segue la LUNGHEZZA. Su un
 * materiale venato il pezzo si mette quindi con la lunghezza nel verso della
 * venatura e non si gira: un traverso con la fibra in piedi si vede subito.
 * Senza venatura il motore è libero di girarli come conviene.
 */
export function pezziKit(
  porte: Porta[],
  conto: Map<string, number>,
  modi: PorteNesting,
  venatura: Venatura = 'nessuna',
  /** solo i pezzi di questo materiale (colori diversi: ogni pezzo il suo) */
  prendi: (p: Porta, r: Porta['righe'][number]) => boolean = () => true
): Omit<PezzoNesting, 'tinta'>[] {
  const pezzi: Omit<PezzoNesting, 'tinta'>[] = [];
  for (const p of porte) {
    if (modoPorta(modi, p.id) !== 'kit') continue;
    const qty = conto.get(p.id) ?? 0;
    if (qty <= 0) continue;
    // un pezzo per sigla: sul pezzo tagliato si scrive la sigla (PA-E-MDX-CF)
    p.righe.forEach((r, i) => {
      if (!prendi(p, r)) return;
      // orizzontale: fibra lungo la larghezza del supporto → lunghezza in orizzontale
      const sdraiato = venatura === 'orizzontale';
      pezzi.push({
        id: `porta-${p.id}-${i}`,
        nome: siglaPezzo(p, r),
        larghezza: sdraiato ? r.lunghezza : r.larghezza,
        altezza: sdraiato ? r.larghezza : r.lunghezza,
        quantita: qty,
        ruotabile: venatura === 'nessuna'
      });
    });
  }
  return pezzi;
}

/** gli id di tutte le essenze dei kit del documento */
export function essenzeKit(porte: PorteNesting | undefined): string[] {
  if (!porte) return [];
  return [
    ...(porte.materialeKit ? [porte.materialeKit] : []),
    ...Object.values(porte.kitPerMateriale ?? {})
  ];
}

/** la riga che il kit si fa da solo; le altre della sua essenza le ha messe una mano */
export const eRigaKit = (p: PezzoNesting): boolean => !p.kit && p.id.startsWith('porta-');

/** la riga segue una porta: sta nel suo kit, o ne è uscita per un altro rotolo */
export const seguePorta = (p: PezzoNesting): boolean => !!p.kit || eRigaKit(p);

/** la sigla senza la porta: «PA-E-MDX» → «E-MDX» */
const siglaCorta = (nome: string) => nome.slice(nome.indexOf('-') + 1);
/** «porta-<porta>-»: le righe di una stessa porta */
const suaPorta = (idRiga: string) => idRiga.slice(0, idRiga.lastIndexOf('-') + 1);
const copieDi = (p: PezzoNesting) => Math.max(0, Math.round(p.quantita) || 0);
const uguali = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const daPiccola = (a: number, b: number): [number, number] => (a <= b ? [a, b] : [b, a]);

/**
 * Il legame da dare a una riga che esce dal suo kit (vedi `LegameKit`); niente
 * per i pezzi che non vengono da una porta.
 */
export function legameKit(
  doc: DocumentoNesting,
  essenza: string,
  p: PezzoNesting
): LegameKit | undefined {
  if (p.kit || !eRigaKit(p)) return p.kit;
  const via = doc.materiali.flatMap((m) => m.pezzi.filter((q) => q.kit?.id === p.id));
  return {
    id: p.id,
    sigla: siglaCorta(p.nome),
    materiale:
      Object.entries(doc.porte?.kitPerMateriale ?? {}).find(([, id]) => id === essenza)?.[0] ?? '',
    // tutte le porte: quelle rimaste nel kit e quelle già portate via
    su: copieDi(p) + distribuisci(via, null).via
  };
}

/** Il legame dei teli in cui si divide un pezzo di porta: insieme valgono uno. */
export function legameTelo(l: LegameKit, p: PezzoNesting, gruppo: string, n: number): LegameKit {
  return { ...l, telo: { gruppo, n, intero: daPiccola(p.larghezza, p.altezza) } };
}

/**
 * QUANTE COPIE STANNO FUORI DAL KIT, riga per riga.
 *
 * Con `tutte` (le porte di adesso) le quantità seguono le porte: se erano
 * state portate via tutte, quelle in più vanno con loro; se le porte calano
 * sotto quelle portate via, avanzano le ultime. Finché il numero di porte è
 * lo stesso comanda quello che c'è scritto.
 */
function distribuisci(
  righe: PezzoNesting[],
  tutte: number | null
): { copie: Map<string, number>; via: number } {
  const copie = new Map(righe.map((r) => [r.id, copieDi(r)]));
  // un pezzo intero fa gruppo da solo; i teli di un pezzo fanno un gruppo, e
  // un telo può stare in più righe (una parte su un altro rotolo)
  const gruppi = new Map<string, Map<number, string[]>>();
  for (const r of righe) {
    const g = r.kit?.telo?.gruppo ?? r.id;
    const n = r.kit?.telo?.n ?? 0;
    const teli = gruppi.get(g) ?? new Map<number, string[]>();
    teli.set(n, [...(teli.get(n) ?? []), r.id]);
    gruppi.set(g, teli);
  }
  const somma = (ids: string[]) => ids.reduce((t, id) => t + (copie.get(id) ?? 0), 0);
  const coperte = (g: Map<number, string[]>) => Math.max(0, ...[...g.values()].map(somma));
  const elenco = [...gruppi.values()];
  const totale = () => elenco.reduce((t, g) => t + coperte(g), 0);

  const prima = righe[0]?.kit?.su ?? 0;
  if (tutte !== null && elenco.length > 0 && tutte !== prima) {
    if (tutte > prima && totale() >= prima) {
      const mancano = tutte - totale();
      if (mancano > 0) {
        for (const ids of elenco[elenco.length - 1].values()) {
          copie.set(ids[0], (copie.get(ids[0]) ?? 0) + mancano);
        }
      }
    } else if (tutte < prima) {
      let avanzano = totale() - tutte;
      for (const g of [...elenco].reverse()) {
        if (avanzano <= 0) break;
        const cera = coperte(g);
        const resta = Math.max(0, cera - avanzano);
        avanzano -= cera - resta;
        for (const ids of g.values()) {
          let togli = somma(ids) - resta;
          for (const id of [...ids].reverse()) {
            if (togli <= 0) break;
            const n = Math.min(togli, copie.get(id) ?? 0);
            copie.set(id, (copie.get(id) ?? 0) - n);
            togli -= n;
          }
        }
      }
    }
  }
  return { copie, via: totale() };
}

/** i versi girati a mano che valgono ancora: stessa riga, stesse misure, stessa copia */
function versiRimasti(
  m: MaterialeNesting,
  pezzi: PezzoNesting[]
): MaterialeNesting['orientamenti'] {
  return Object.fromEntries(
    Object.entries(m.orientamenti).filter(([chiave]) => {
      const taglio = chiave.lastIndexOf('#');
      const prima = m.pezzi.find((p) => p.id === chiave.slice(0, taglio));
      const dopo = pezzi.find((p) => p.id === chiave.slice(0, taglio));
      return (
        !!prima &&
        !!dopo &&
        prima.larghezza === dopo.larghezza &&
        prima.altezza === dopo.altezza &&
        Number(chiave.slice(taglio + 1)) < copieDi(dopo)
      );
    })
  );
}

/**
 * Rifà le essenze dei kit secondo porte, etichette e scelte. Se non cambia
 * niente restituisce lo stesso documento (per identità).
 *
 * Un'essenza per materiale: le porte in kit di un materiale del preset vanno
 * in «Porte (kit) · Solare», col supporto di quel materiale; quelle senza
 * materiale nell'essenza di sempre, «Porte (kit)».
 *
 * QUELLO CHE È USCITO DAL KIT NON SI RIFÀ. Una riga portata su un altro rotolo
 * resta lì, con le misure e il numero della sua porta, e nel kit ne restano di
 * meno; cancellandola, i pezzi tornano nel kit. Le righe aggiunte a mano
 * nell'essenza del kit restano dove sono.
 */
export function sincronizzaKit(
  doc: DocumentoNesting,
  porte: Porta[],
  conto: Map<string, number>,
  preset?: PresetProgetto
): DocumentoNesting {
  const sez = doc.porte;
  if (!sez) return doc;
  const essenzaDi = (k: string) => (k ? sez.kitPerMateriale?.[k] : sez.materialeKit);

  // il materiale di un pezzo, se c'è ancora nel preset ('' = nessuno): con
  // i colori diversi i pezzi di una porta vanno in essenze diverse
  const chiaveDi = (p: Porta, r: Porta['righe'][number]) => materialeRiga(p, r, preset);
  const materialeDi = new Map<string, string>();
  for (const p of porte) p.righe.forEach((r, i) => materialeDi.set(`porta-${p.id}-${i}`, chiaveDi(p, r)));

  // i pezzi dei kit come si mettono in un'essenza con quella venatura
  const calcolati = new Map<Venatura, Map<string, Omit<PezzoNesting, 'tinta'>>>();
  const pezziIn = (v: Venatura) => {
    const gia = calcolati.get(v);
    if (gia) return gia;
    const nuovi = new Map(pezziKit(porte, conto, sez, v).map((p) => [p.id, p]));
    calcolati.set(v, nuovi);
    return nuovi;
  };
  const interi = pezziIn('nessuna');

  /** il pezzo di cui parla una riga uscita dal kit, se c'è ancora e vale ancora */
  const pezzoDi = (m: MaterialeNesting, l: LegameKit): string | null => {
    const stessi = [...interi.values()].filter(
      (p) => suaPorta(p.id) === suaPorta(l.id) && siglaCorta(p.nome) === l.sigla
    );
    const p = stessi.find((x) => x.id === l.id) ?? stessi[0];
    if (!p || materialeDi.get(p.id) !== l.materiale) return null;
    // la porta è cambiata: i teli di prima non fanno più il pezzo
    if (l.telo) return uguali(l.telo.intero, daPiccola(p.larghezza, p.altezza)) ? p.id : null;
    // riportata nel suo kit: la riprende lui
    return essenzaDi(l.materiale) === m.id ? null : p.id;
  };

  const uscite = new Map<string, PezzoNesting[]>();
  for (const m of doc.materiali) {
    for (const riga of m.pezzi) {
      const id = riga.kit && pezzoDi(m, riga.kit);
      if (id) uscite.set(id, [...(uscite.get(id) ?? []), riga]);
    }
  }
  const copie = new Map<string, number>();
  const via = new Map<string, number>();
  for (const [id, righe] of uscite) {
    const d = distribuisci(righe, interi.get(id)!.quantita);
    d.copie.forEach((n, riga) => copie.set(riga, n));
    via.set(id, d.via);
  }

  /** la riga com'è adesso la sua porta; niente se la porta non c'è più */
  const aggiornata = (m: MaterialeNesting, riga: PezzoNesting): PezzoNesting | null => {
    if (!riga.kit) return riga;
    const id = pezzoDi(m, riga.kit);
    const quantita = copie.get(riga.id) ?? 0;
    if (!id || quantita <= 0) return null;
    const p = pezziIn(m.venatura).get(id)!;
    const dopo: PezzoNesting = {
      ...riga,
      ...(riga.kit.telo ? {} : { nome: p.nome, larghezza: p.larghezza, altezza: p.altezza }),
      quantita,
      kit: { ...riga.kit, id, su: interi.get(id)!.quantita }
    };
    return uguali(riga, dopo) ? riga : dopo;
  };

  /** quello che resta nel kit di un materiale */
  const restano = (k: string, venatura: Venatura, prima: PezzoNesting[]): PezzoNesting[] => {
    const tinte = new Map(prima.map((p) => [p.id, p.tinta]));
    return [...pezziIn(venatura).values()]
      .filter((p) => materialeDi.get(p.id) === k)
      .map((p, i) => ({
        ...p,
        quantita: p.quantita - (via.get(p.id) ?? 0),
        tinta: tinte.get(p.id) ?? prossimaTinta(i)
      }))
      .filter((p) => p.quantita > 0);
  };

  const kitDi = new Map<string, string>();
  if (sez.materialeKit) kitDi.set(sez.materialeKit, '');
  for (const [k, id] of Object.entries(sez.kitPerMateriale ?? {})) kitDi.set(id, k);

  let cambiato = false;
  let materiali = doc.materiali.map((m) => {
    const k = kitDi.get(m.id);
    const tenute = m.pezzi
      .filter((p) => k === undefined || !eRigaKit(p))
      .map((p) => aggiornata(m, p))
      .filter((p): p is PezzoNesting => p !== null);
    const pezzi = k === undefined ? tenute : [...restano(k, m.venatura, m.pezzi), ...tenute];
    if (uguali(m.pezzi, pezzi)) return m;
    cambiato = true;
    return { ...m, pezzi, orientamenti: versiRimasti(m, pezzi) };
  });

  let materialeKit = sez.materialeKit;
  const kitPerMateriale: Record<string, string> = { ...(sez.kitPerMateriale ?? {}) };
  const lega = (k: string, id: string | undefined) => {
    if (!k) materialeKit = id;
    else if (id) kitPerMateriale[k] = id;
    else delete kitPerMateriale[k];
    cambiato = true;
  };
  const conPezzi = new Set([...interi.keys()].map((id) => materialeDi.get(id) ?? ''));
  for (const k of new Set(['', ...Object.keys(kitPerMateriale), ...conPezzi])) {
    const id = essenzaDi(k);
    const esistente = id ? materiali.find((m) => m.id === id) : undefined;
    if (esistente && esistente.pezzi.length > 0) {
      // restano solo righe scritte a mano: è un'essenza come le altre
      if (!conPezzi.has(k)) lega(k, undefined);
      continue;
    }
    if (esistente) materiali = materiali.filter((m) => m.id !== id);
    if (id) lega(k, undefined);

    const supporto = k ? supportoDelMateriale(preset, k) : undefined;
    const pezzi = restano(k, supporto?.venatura ?? 'nessuna', []);
    if (pezzi.length === 0) continue;
    const nomeMat = k ? materialeDelPreset(preset, k)?.nome : undefined;
    const nuova: MaterialeNesting = {
      ...materialeNuovo(nuovoId(), nomeMat ? `${NOME_MATERIALE_KIT} · ${nomeMat}` : NOME_MATERIALE_KIT, supporto),
      // i kit si tagliano da bobina, se il materiale non dice altro
      modo: supporto?.modo ?? 'bobina',
      pezzi
    };
    materiali = [...materiali, nuova];
    lega(k, nuova.id);
  }
  if (!cambiato) return doc;

  if (materiali.length === 0) materiali = [materialeNuovo(nuovoId(), 'Materiale 1')];
  const { materialeKit: _a, kitPerMateriale: _b, ...resto } = sez;
  return {
    ...doc,
    materiali,
    attivo: materiali.some((m) => m.id === doc.attivo) ? doc.attivo : materiali[0].id,
    porte: {
      ...resto,
      ...(materialeKit ? { materialeKit } : {}),
      ...(Object.keys(kitPerMateriale).length ? { kitPerMateriale } : {})
    }
  };
}

/** Normalizza la sezione porte di un documento salvato. */
export function normalizzaPorte(g: unknown): PorteNesting | undefined {
  if (!g || typeof g !== 'object') return undefined;
  const s = g as Record<string, unknown>;
  const modi: Record<string, ModoPorta> = {};
  if (s.modi && typeof s.modi === 'object') {
    for (const [k, v] of Object.entries(s.modi as Record<string, unknown>)) {
      if (v === 'kit' || v === 'strisce') modi[k] = v;
    }
  }
  return {
    modi,
    ...(typeof s.materialeKit === 'string' ? { materialeKit: s.materialeKit } : {}),
    ...(s.kitPerMateriale && typeof s.kitPerMateriale === 'object'
      ? {
          kitPerMateriale: Object.fromEntries(
            Object.entries(s.kitPerMateriale as Record<string, unknown>).filter(
              (e): e is [string, string] => typeof e[1] === 'string'
            )
          )
        }
      : {}),
    ...(s.piano && typeof s.piano === 'object' ? { piano: s.piano as Record<string, unknown> } : {}),
    ...(s.riepilogo && typeof s.riepilogo === 'object'
      ? { riepilogo: s.riepilogo as RiepilogoStrisce | RiepilogoStrisce[] }
      : {}),
    ...(typeof s.firma === 'string' ? { firma: s.firma } : {})
  };
}

/** Un gruppo di porte con le stesse istruzioni di montaggio. */
export interface GruppoMontaggio {
  /** 1, 2, 3… nell'ordine delle porte */
  numero: number;
  porte: Porta[];
}

/**
 * STESSE ISTRUZIONI DI MONTAGGIO: porte della stessa famiglia (la porta creata
 * da zero e le sue copie) con la stessa firma costruttiva. Una porta senza
 * firma (salvata prima che esistesse) fa gruppo a sé: mai istruzioni comuni
 * senza la certezza che la costruzione sia la stessa.
 */
export function gruppiMontaggio(porte: Porta[]): GruppoMontaggio[] {
  const gruppi = new Map<string, Porta[]>();
  for (const p of porte) {
    const chiave = `${p.famiglia ?? p.id}|${p.firma ?? p.id}`;
    const g = gruppi.get(chiave);
    if (g) g.push(p);
    else gruppi.set(chiave, [p]);
  }
  return [...gruppi.values()].map((porte, i) => ({ numero: i + 1, porte }));
}

/** «Porta A» o «Porte A, B, C». */
export function nomePorte(porte: Porta[]): string {
  return porte.length === 1
    ? porte[0].nome
    : `Porte ${porte.map((p) => p.lettera).join(', ')}`;
}
