/**
 * IL SOPRALLUOGO PER MEDIS: dalle foto ai vetri, dal piano di taglio al consumo di bobina.
 *
 * - I VETRI sono le forme chiuse quotate sulle foto (rettangoli, poligoni, cerchi), con le misure
 *   REALI: le abbondanze servono al taglio della pellicola, non al vetro. Medis ci verifica il
 *   vetro (stress termico, limiti dei produttori lastra per lastra), quindi vuole il vetro com'è.
 *   Una forma divisa in teli resta UN vetro.
 * - L'ESPOSIZIONE è quella della foto se è stata detta, altrimenti quella della sua sezione.
 * - Il NESTING è il piano di taglio più recente del sopralluogo, ricalcolato con lo stesso motore
 *   della pagina del nesting: larghezza della bobina e metri lineari davvero consumati.
 */
import type { Annotazione, Esposizione, Foto, Progetto } from '../db/types';
import { ingombroTaglio } from '../geometry/pezziDaSopralluogo';
import { lunghezzaUsata } from '../geometry/nesting';
import { calcolaNestingAuto } from '../geometry/nestingSagome';
import {
  migraDocumento,
  opzioniRicerca,
  parametriDi,
  pezziDi,
  type MaterialeNesting
} from './documentoNesting';
import type { InvioMedis } from '../cloud/medis';

type FotoPerInvio = Pick<
  Foto,
  'id' | 'sezioneId' | 'esposizione' | 'esposizioneGradi' | 'geotag' | 'scala' | 'piano' | 'piani'
> & {
  ePianta?: boolean;
};

/** La stessa forma senza abbondanze: l'ingombro che resta è quello del vetro. */
export function senzaAbbondanze<T>(x: T): T {
  if (Array.isArray(x)) return x.map((v) => senzaAbbondanze(v)) as T;
  if (x && typeof x === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(x as Record<string, unknown>)) {
      if (/^abb/.test(k) || k === 'margine') continue;
      out[k] = senzaAbbondanze(v);
    }
    return out as T;
  }
  return x;
}

const nomeVetro = (a: Annotazione, n: number): string => {
  const r = a as { etichetta?: string; nota?: string };
  const t = (a.tipo === 'quotaRaggio' ? r.nota : r.etichetta)?.trim();
  return t || `Vetro ${n}`;
};

const FORME: Record<string, string> = {
  quotaRett: 'rettangolo',
  quotaPoligono: 'poligono',
  quotaRaggio: 'cerchio'
};

/** I vetri di un sopralluogo, foto per foto. */
export function vetriDaFoto(
  progetto: Pick<Progetto, 'sezioni'>,
  foto: FotoPerInvio[],
  annotazioniDi: (fotoId: string) => Annotazione[]
): InvioMedis['vetri'] {
  const sezioni = new Map((progetto.sezioni ?? []).map((s) => [s.id, s]));
  const vetri: InvioMedis['vetri'] = [];
  for (const f of foto) {
    if (f.ePianta) continue;
    const sez = f.sezioneId ? sezioni.get(f.sezioneId) : undefined;
    const esposizione: Esposizione | null = f.esposizione ?? sez?.esposizione ?? null;
    for (const a of annotazioniDi(f.id)) {
      if (!(a.tipo in FORME)) continue;
      const ing = ingombroTaglio(senzaAbbondanze(a), f);
      if (!ing || !(ing.larghezza > 0) || !(ing.altezza > 0)) continue;
      vetri.push({
        nome: nomeVetro(a, vetri.length + 1),
        sezione: sez?.nome ?? null,
        esposizione,
        // i gradi valgono solo se sono della foto (misurati lì), non della sezione
        esposizioneGradi: f.esposizione && f.esposizioneGradi != null ? f.esposizioneGradi : null,
        larghezzaMm: Math.round(ing.larghezza),
        altezzaMm: Math.round(ing.altezza),
        quantita: 1,
        forma: ing.sagoma?.forma ?? FORME[a.tipo]
      });
    }
  }
  return vetri;
}

/** Il consumo di un materiale del piano di taglio, come lo mostra la pagina del nesting. */
export function consumoMateriale(m: MaterialeNesting): InvioMedis['materiali'][number] {
  const esito = calcolaNestingAuto(parametriDi(m), pezziDi(m), opzioniRicerca(m));
  let areaPezzi = 0;
  for (const l of esito.lastre)
    for (const pc of l.piazzamenti) areaPezzi += pc.areaVera ?? pc.larghezzaFinita * pc.altezzaFinita;
  const pezziFuori = esito.scartati.map((x) => x.nome);
  if (m.modo !== 'bobina')
    return {
      nome: m.nome,
      modo: 'lastre',
      bobinaMm: null,
      metriLineari: null,
      mqPezzi: Math.round((areaPezzi / 1e6) * 100) / 100,
      resa: null,
      rotoli: null,
      pezziFuori
    };
  const usatiMm = esito.lastre.reduce((s, l) => s + lunghezzaUsata(l, m.margine), 0);
  const areaConsumata = m.bobina.larghezza * usatiMm;
  return {
    nome: m.nome,
    modo: 'bobina',
    bobinaMm: m.bobina.larghezza,
    metriLineari: Math.round(usatiMm / 10) / 100,
    mqPezzi: Math.round((areaPezzi / 1e6) * 100) / 100,
    resa: areaConsumata > 0 ? Math.round((areaPezzi / areaConsumata) * 1000) / 10 : null,
    rotoli: esito.lastre.filter((l) => l.piazzamenti.length > 0).length,
    pezziFuori
  };
}

/** I materiali del piano di taglio più recente (documento grezzo dell'archivio). */
export function materialiDaPiano(documento: unknown): InvioMedis['materiali'] {
  const doc = migraDocumento(documento);
  if (!doc) return [];
  return doc.materiali.filter((m) => m.pezzi.length > 0).map(consumoMateriale);
}

/** Il punto: la media dei geotag delle foto, se ce ne sono. */
export function posizioneDaFoto(foto: FotoPerInvio[]): InvioMedis['posizione'] {
  const g = foto.map((f) => f.geotag).filter((x): x is NonNullable<typeof x> => !!x);
  if (!g.length) return null;
  return {
    lat: Math.round((g.reduce((t, x) => t + x.lat, 0) / g.length) * 1e6) / 1e6,
    lon: Math.round((g.reduce((t, x) => t + x.lng, 0) / g.length) * 1e6) / 1e6
  };
}

/** Tutto l'invio di un sopralluogo, letto dal database del dispositivo. */
export async function costruisciInvio(progettoId: string): Promise<InvioMedis> {
  const { db } = await import('../db/db');
  const progetto = await db.progetti.get(progettoId);
  if (!progetto) throw new Error('Sopralluogo non trovato.');
  const { fotoLeggere } = await import('../db/fotoLeggere');
  const foto = (await fotoLeggere(progettoId)).sort((a, b) => a.ordine - b.ordine);
  const ann = await db.annotazioni
    .where('fotoId')
    .anyOf(foto.map((f) => f.id))
    .toArray();
  const perFoto = new Map<string, Annotazione[]>();
  for (const a of ann) perFoto.set(a.fotoId, [...(perFoto.get(a.fotoId) ?? []), a]);
  const piani = await db.nesting.where('progettoId').equals(progettoId).toArray();
  const ultimo = piani.sort((a, b) => b.modificatoIl - a.modificatoIl)[0];
  return {
    versione: 1,
    sopralluogoId: progetto.id,
    nome: progetto.nome,
    cliente: progetto.cliente?.trim() || null,
    luogo: progetto.luogo?.trim() || null,
    posizione: posizioneDaFoto(foto),
    vetri: vetriDaFoto(progetto, foto, (id) => perFoto.get(id) ?? []),
    materiali: ultimo ? materialiDaPiano(ultimo.documento) : [],
    inviatoIl: new Date().toISOString()
  };
}
