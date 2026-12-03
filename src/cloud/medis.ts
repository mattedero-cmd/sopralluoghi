/**
 * IL COLLEGAMENTO CON MEDIS (il gestionale), dicembre 2026.
 *
 * «Manda a Medis» spedisce il sopralluogo al progetto pellicole a controllo solare: le misure
 * REALI dei vetri con la loro esposizione e il nesting del piano di taglio (bobina e metri
 * lineari). Medis crea il progetto al primo invio e lo aggiorna ai successivi.
 *
 * L'indirizzo e la chiave si copiano da Medis («Pellicole solari» → «Collegamento con l'app
 * Sopralluoghi») e restano SOLO su questo dispositivo (localStorage): non vanno nei backup su file
 * né su Supabase, perché con la chiave chiunque potrebbe scrivere in Medis.
 */
import type { Esposizione } from '../db/types';

const CHIAVE_LOCALE = 'sopralluoghi.collegamentoMedis';

export interface CollegamentoMedis {
  /** https://…/api/integrazioni/sopralluoghi */
  indirizzo: string;
  chiave: string;
}

export function leggiCollegamento(): CollegamentoMedis | null {
  try {
    const t = localStorage.getItem(CHIAVE_LOCALE);
    if (!t) return null;
    const c = JSON.parse(t) as Partial<CollegamentoMedis>;
    return c.indirizzo && c.chiave ? { indirizzo: c.indirizzo, chiave: c.chiave } : null;
  } catch {
    return null;
  }
}

/** Salva (o, con null, toglie) il collegamento. Errore leggibile se l'indirizzo non va. */
export function salvaCollegamento(c: CollegamentoMedis | null): void {
  if (!c) {
    localStorage.removeItem(CHIAVE_LOCALE);
    return;
  }
  const indirizzo = c.indirizzo.trim();
  const chiave = c.chiave.trim();
  let url: URL;
  try {
    url = new URL(indirizzo);
  } catch {
    throw new Error('L’indirizzo di Medis non è valido: copialo da Medis così com’è.');
  }
  if (url.protocol !== 'https:' && url.hostname !== 'localhost')
    throw new Error('L’indirizzo di Medis deve cominciare con https://');
  if (chiave.length < 20) throw new Error('La chiave è troppo corta: copiala intera da Medis.');
  localStorage.setItem(CHIAVE_LOCALE, JSON.stringify({ indirizzo, chiave }));
}

/** Il sopralluogo come lo legge Medis (contratto v1, src/lib/pellicole/sopralluogo.ts di Medis). */
export interface InvioMedis {
  versione: 1;
  sopralluogoId: string;
  nome: string;
  cliente: string | null;
  luogo: string | null;
  posizione: { lat: number; lon: number } | null;
  vetri: {
    nome: string;
    sezione: string | null;
    esposizione: Esposizione | null;
    /** gradi esatti dalla bussola del telefono (0 = Nord, orario), se misurati */
    esposizioneGradi: number | null;
    larghezzaMm: number;
    altezzaMm: number;
    quantita: number;
    forma: string | null;
  }[];
  materiali: {
    nome: string;
    modo: 'bobina' | 'lastre';
    bobinaMm: number | null;
    metriLineari: number | null;
    mqPezzi: number;
    resa: number | null;
    rotoli: number | null;
    /** pezzi che il piano di taglio non riesce a mettere (più larghi della bobina, da dividere) */
    pezziFuori: string[];
  }[];
  inviatoIl: string;
}

export type EsitoInvio = { ok: true; link: string | null; creato: boolean } | { ok: false; errore: string };

/** Manda il sopralluogo. Non lancia mai: torna un esito da dire a chi usa l'app. */
export async function mandaAMedis(c: CollegamentoMedis, invio: InvioMedis): Promise<EsitoInvio> {
  if (!navigator.onLine) return { ok: false, errore: 'Sei offline: manda il sopralluogo quando torna la rete.' };
  try {
    const r = await fetch(c.indirizzo, {
      method: 'POST',
      headers: { Authorization: `Bearer ${c.chiave}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(invio)
    });
    const j = (await r.json().catch(() => null)) as { ok?: boolean; link?: string; creato?: boolean; error?: string } | null;
    if (r.ok && j?.ok) return { ok: true, link: j.link ?? null, creato: !!j.creato };
    if (r.status === 401) return { ok: false, errore: 'Medis non riconosce la chiave: generane una nuova in Medis e incollala nelle Impostazioni.' };
    return { ok: false, errore: j?.error ?? `Medis ha risposto con un errore (${r.status}).` };
  } catch {
    return { ok: false, errore: 'Medis non risponde: controlla la rete e l’indirizzo nelle Impostazioni.' };
  }
}
