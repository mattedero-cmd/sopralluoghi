import type {
  Punto,
  RiferimentoPianta,
  SegmentoQuota,
  StatoSchizzoPianta,
  TipoVincoloPianta,
  VincoloPianta
} from '../db/types';
import { segmentoELato } from '../db/types';
import { risolviGeom, type VincoloGeom } from './solverGeom';

/**
 * PIANTE PARAMETRICHE (§12).
 *
 * Modello a LATI ORIENTATI: la figura è una sequenza di lati, ognuno con una
 * DIREZIONE (letta dalla geometria corrente, eventualmente agganciata a 30/45/90°)
 * e una LUNGHEZZA (la quota). I vertici sono l'OUTPUT: si ottengono percorrendo
 * i lati a partire da un'ancora. Così, modificando una quota, la geometria si
 * aggiorna davvero (i vertici collegati si spostano) e la figura resta chiusa.
 *
 * Il cuore è `risolviChiusura`: fissa le direzioni dei lati e risolve le
 * lunghezze ai minimi quadrati con vincolo di CHIUSURA (Σ Lᵢ·dᵢ = 0) più gli
 * eventuali lati bloccati/ancorati. È la generalizzazione ad angolo qualunque
 * di `ricostruisciOrtogonale` (che gestisce solo orizzontale/verticale).
 */

// ---------------------------------------------------------------------------
// Avvisi e risultato
// ---------------------------------------------------------------------------

export type AvvisoParametrico =
  | 'sovravincolato' // troppi lati bloccati: la figura non può chiudersi
  | 'direzione-degenere' // due lati liberi quasi paralleli: sistema mal condizionato
  | 'lato-corto' // un lato risolto è sotto la soglia minima
  | 'lunghezza-negativa'; // un lato dovrebbe avere lunghezza ≤ 0 con la direzione data

export interface EsitoParametrico {
  /** vertici risultanti (px); in caso di errore sono quelli originali, immutati */
  punti: Punto[];
  /** true = geometria aggiornata; false = modifica non applicata (vedi avvisi) */
  ok: boolean;
  avvisi: AvvisoParametrico[];
}

/** Ancora invariante attorno a cui la figura si riadatta. */
export interface AncoraChiusura {
  /** un vertice resta fermo */
  vertice?: number;
  /** un lato (indice del suo vertice `da`) resta rigido: posizione fissa */
  lato?: number;
  /** il centro di un lato resta fermo (crescita simmetrica) */
  centro?: number;
}

// ---------------------------------------------------------------------------
// Primitive geometriche interne
// ---------------------------------------------------------------------------

interface Versore {
  x: number;
  y: number;
  len: number;
}

function versore(a: Punto, b: Punto): Versore {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-9) return { x: 1, y: 0, len: 0 };
  return { x: dx / len, y: dy / len, len };
}

/** Aggancia la direzione (ux,uy) al multiplo di `passoGradi` più vicino. */
function agganciaVersore(ux: number, uy: number, passoGradi: number): { x: number; y: number } {
  const passo = (passoGradi * Math.PI) / 180;
  const ang = Math.round(Math.atan2(uy, ux) / passo) * passo;
  return { x: Math.cos(ang), y: Math.sin(ang) };
}

/** Percorre i lati (direzioni + lunghezze) a partire da un'origine. */
function cammina(origine: Punto, dir: Array<{ x: number; y: number }>, len: number[]): Punto[] {
  const out: Punto[] = [];
  let cx = origine.x;
  let cy = origine.y;
  for (let i = 0; i < dir.length; i++) {
    out.push({ x: cx, y: cy });
    cx += dir[i].x * len[i];
    cy += dir[i].y * len[i];
  }
  return out;
}

function baricentro(punti: Punto[]): Punto {
  let x = 0;
  let y = 0;
  for (const p of punti) {
    x += p.x;
    y += p.y;
  }
  return { x: x / punti.length, y: y / punti.length };
}

/** Intersezione delle rette (a→b) e (c→d); null se parallele. */
function intersezioneRette(a: Punto, b: Punto, c: Punto, d: Punto): Punto | null {
  const rx = b.x - a.x;
  const ry = b.y - a.y;
  const sx = d.x - c.x;
  const sy = d.y - c.y;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / den;
  return { x: a.x + t * rx, y: a.y + t * ry };
}

/**
 * Risolve un sistema lineare M·x = b (Gauss-Jordan con pivot parziale).
 * Restituisce null se la matrice è singolare (vincoli in conflitto/ridondanti).
 */
function risolviSistema(M: number[][], b: number[]): number[] | null {
  const m = M.length;
  const A = M.map((r, i) => [...r, b[i]]);
  for (let col = 0; col < m; col++) {
    let piv = col;
    for (let r = col + 1; r < m; r++) {
      if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r;
    }
    if (Math.abs(A[piv][col]) < 1e-9) return null;
    [A[col], A[piv]] = [A[piv], A[col]];
    const pivVal = A[col][col];
    for (let c = col; c <= m; c++) A[col][c] /= pivVal;
    for (let r = 0; r < m; r++) {
      if (r === col) continue;
      const f = A[r][col];
      if (f === 0) continue;
      for (let c = col; c <= m; c++) A[r][c] -= f * A[col][c];
    }
  }
  return A.map((r) => r[m]);
}

// ---------------------------------------------------------------------------
// (4)(5)(6) Solver di chiusura ai minimi quadrati
// ---------------------------------------------------------------------------

const PESO_LIBERO = 0.05; // i lati senza quota assorbono di più la correzione
const LATO_MINIMO_PX = 0.5;

/**
 * Risolve le lunghezze dei lati mantenendo le direzioni correnti e la CHIUSURA.
 * - `bersagli[i]`: lunghezza obiettivo (px) del lato i, o null = libero;
 * - `bloccati[i]`: true = lunghezza rigida (vincolo forte);
 * - `ancora`: punto invariante attorno a cui la figura si riadatta.
 * Minimizza Σ wᵢ(Lᵢ − tᵢ)² con vincoli di chiusura + lati bloccati (KKT).
 */
export function risolviChiusura(
  punti: Punto[],
  bersagli: Array<number | null>,
  bloccati: boolean[],
  ancora?: AncoraChiusura
): EsitoParametrico {
  const n = punti.length;
  const avvisi: AvvisoParametrico[] = [];
  if (n < 3 || bersagli.length !== n || bloccati.length !== n) {
    return { punti: punti.slice(), ok: false, avvisi: ['sovravincolato'] };
  }

  // direzioni fisse + lunghezze correnti
  const dir: Array<{ x: number; y: number }> = [];
  const L0: number[] = [];
  for (let i = 0; i < n; i++) {
    const v = versore(punti[i], punti[(i + 1) % n]);
    if (v.len < 1e-9) avvisi.push('direzione-degenere');
    dir.push({ x: v.x, y: v.y });
    L0.push(v.len);
  }

  // obiettivi e pesi
  const t = bersagli.map((b, i) => (b != null ? b : L0[i]));
  const w = bersagli.map((b) => (b != null ? 1 : PESO_LIBERO));
  const hard: number[] = [];
  for (let i = 0; i < n; i++) if (bloccati[i]) hard.push(i);

  // vincoli A·L = b:  2 righe di chiusura (x,y) + una per ogni lato bloccato
  const A: number[][] = [];
  const rhs: number[] = [];
  A.push(dir.map((d) => d.x));
  rhs.push(0);
  A.push(dir.map((d) => d.y));
  rhs.push(0);
  for (const h of hard) {
    const row = new Array<number>(n).fill(0);
    row[h] = 1;
    A.push(row);
    rhs.push(t[h]);
  }

  // KKT:  M λ = (b − A t),  L = t + Winv Aᵀ λ
  const m = A.length;
  const winv = w.map((x) => 1 / x);
  const M: number[][] = [];
  for (let r = 0; r < m; r++) {
    const row = new Array<number>(m).fill(0);
    for (let c = 0; c < m; c++) {
      let s = 0;
      for (let k = 0; k < n; k++) s += A[r][k] * winv[k] * A[c][k];
      row[c] = s;
    }
    M.push(row);
  }
  // regolarizzazione (ridge) minima: rende M invertibile quando i vincoli sono
  // RIDONDANTI ma CONSISTENTI (es. due lati opposti bloccati alla stessa misura,
  // dove una riga di chiusura è combinazione lineare dei blocchi). Sposta la
  // soluzione in modo impercettibile; l'incoerenza VERA viene comunque
  // intercettata dalla validazione a valle (chiusura + blocchi rispettati).
  for (let r = 0; r < m; r++) M[r][r] += 1e-6;
  const At = new Array<number>(m); // A·t per riga
  for (let r = 0; r < m; r++) {
    let s = 0;
    for (let k = 0; k < n; k++) s += A[r][k] * t[k];
    At[r] = s;
  }
  const rhsKkt = rhs.map((b, r) => b - At[r]);
  const lambda = risolviSistema(M, rhsKkt);
  if (!lambda) {
    avvisi.push('sovravincolato');
    return { punti: punti.slice(), ok: false, avvisi };
  }
  const L = t.slice();
  for (let k = 0; k < n; k++) {
    let corr = 0;
    for (let r = 0; r < m; r++) corr += A[r][k] * lambda[r];
    L[k] = t[k] + winv[k] * corr;
  }

  // validazioni: lunghezze positive e chiusura effettiva
  for (let i = 0; i < n; i++) {
    if (L[i] <= 1e-6) {
      avvisi.push('lunghezza-negativa');
      return { punti: punti.slice(), ok: false, avvisi };
    }
    if (L[i] < LATO_MINIMO_PX) avvisi.push('lato-corto');
  }
  // i lati bloccati devono rispettare la misura richiesta: se la
  // regolarizzazione ha dovuto "spalmare" un'incoerenza, qui si scopre
  for (const h of hard) {
    if (Math.abs(L[h] - t[h]) > 0.5) {
      avvisi.push('sovravincolato');
      return { punti: punti.slice(), ok: false, avvisi };
    }
  }
  let rx = 0;
  let ry = 0;
  for (let i = 0; i < n; i++) {
    rx += dir[i].x * L[i];
    ry += dir[i].y * L[i];
  }
  if (Math.hypot(rx, ry) > 0.5) {
    avvisi.push('sovravincolato');
    return { punti: punti.slice(), ok: false, avvisi };
  }

  // ricostruisce i vertici e li trasla per rispettare l'ancora
  const raw = cammina({ x: 0, y: 0 }, dir, L);
  let tx = 0;
  let ty = 0;
  if (ancora?.lato != null) {
    const i = ancora.lato % n;
    tx = punti[i].x - raw[i].x;
    ty = punti[i].y - raw[i].y;
  } else if (ancora?.vertice != null) {
    const i = ((ancora.vertice % n) + n) % n;
    tx = punti[i].x - raw[i].x;
    ty = punti[i].y - raw[i].y;
  } else if (ancora?.centro != null) {
    const i = ancora.centro % n;
    const j = (i + 1) % n;
    const origMid = { x: (punti[i].x + punti[j].x) / 2, y: (punti[i].y + punti[j].y) / 2 };
    const rawMid = { x: (raw[i].x + raw[j].x) / 2, y: (raw[i].y + raw[j].y) / 2 };
    tx = origMid.x - rawMid.x;
    ty = origMid.y - rawMid.y;
  } else {
    const bo = baricentro(punti);
    const br = baricentro(raw);
    tx = bo.x - br.x;
    ty = bo.y - br.y;
  }
  const nuovi = raw.map((p) => ({ x: p.x + tx, y: p.y + ty }));
  return { punti: nuovi, ok: true, avvisi };
}

/**
 * Riadatta la geometria della pianta a partire dalle quote dei lati.
 * Legge da `segmenti` le lunghezze reali (× `pxPerReale`), i lati bloccati e le
 * ancore; `latoModificato` (indice del lato appena editato) viene bloccato.
 * Restituisce i nuovi vertici o, se i vincoli impediscono la chiusura, `ok:false`.
 */
export function risolviParametrico(
  punti: Punto[],
  segmenti: SegmentoQuota[],
  opts: { pxPerReale: number; latoModificato?: number; origine?: number }
): EsitoParametrico {
  const n = punti.length;
  const scala = opts.pxPerReale > 0 ? opts.pxPerReale : 0;
  const bersagli: Array<number | null> = [];
  const bloccati: boolean[] = [];
  let ancora: AncoraChiusura | undefined;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const seg = segmenti.find(
      (s) => segmentoELato(s, n) && ((s.da === i && s.a === j) || (s.da === j && s.a === i))
    );
    // un lato "comanda" (bersaglio) solo se è MANUALE (inserito a mano),
    // bloccato/ancorato, o è quello appena modificato; i lati AUTO restano
    // liberi e si adattano alla chiusura
    const driving =
      seg != null &&
      (seg.manuale || seg.bloccato || seg.ancora === 'lato' || i === opts.latoModificato);
    const val = driving && seg && seg.valore != null && scala > 0 ? seg.valore * scala : null;
    bersagli.push(val);
    bloccati.push(Boolean(driving));
    if (seg && seg.ancora && !ancora) {
      if (seg.ancora === 'lato') ancora = { lato: i };
      else if (seg.ancora === 'vertice-da') ancora = { vertice: seg.da };
      else if (seg.ancora === 'vertice-a') ancora = { vertice: seg.a };
      else if (seg.ancora === 'centro') ancora = { centro: i };
    }
  }
  // in assenza di ancore esplicite, l'ORIGINE (datum) resta ferma
  if (!ancora && opts.origine != null && opts.origine >= 0 && opts.origine < n) {
    ancora = { vertice: opts.origine };
  }
  return risolviChiusura(punti, bersagli, bloccati, ancora);
}

// ---------------------------------------------------------------------------
// Menu Pianta (Fase 2): quote/vincoli che comandano il disegno via il
// risolutore geometrico generale (diagonali, angoli e in genere vincoli non
// lineari che il modello a lati orientati non gestisce).
// ---------------------------------------------------------------------------

/**
 * Costruisce l'insieme di vincoli geometrici (px) di una pianta dai suoi
 * segmenti quotati (lati e diagonali, escluse le quote di RIFERIMENTO), dalle
 * ancore e dagli eventuali vincoli angolari. `pxPerReale` converte le quote
 * reali in pixel.
 */
/** Vertice ORIGINE di default: quello in basso a sinistra (x minima, y massima). */
export function origineDefault(punti: Punto[]): number {
  let best = 0;
  let score = Infinity;
  for (let i = 0; i < punti.length; i++) {
    const s = punti[i].x - punti[i].y; // piccolo x, grande y → punteggio minimo
    if (s < score) {
      score = s;
      best = i;
    }
  }
  return best;
}

/**
 * true = la quota COMANDA la geometria (fissa): non si riquota da sola.
 * Le DIAGONALI (tra due vertici non adiacenti) comandano sempre; i LATI solo se
 * manuali, bloccati o ancorati. Le quote di riferimento e i valori nulli no.
 */
export function quotaFissa(s: SegmentoQuota, n: number): boolean {
  if (s.riferimento || s.valore == null) return false;
  return !segmentoELato(s, n) || Boolean(s.manuale) || Boolean(s.bloccato) || s.ancora === 'lato';
}

export function costruisciVincoliPianta(
  punti: Punto[],
  segmenti: SegmentoQuota[],
  vincoliPianta: VincoloPianta[] | undefined,
  pxPerReale: number,
  origine?: number
): VincoloGeom[] {
  const n = punti.length;
  const out: VincoloGeom[] = [];
  const latoFisso = new Set<number>(); // indice del lato (i→i+1) con lunghezza HARD
  // ORIGINE (datum): resta ferma, così le misure si propagano da lì. Si aggiunge
  // solo se NON ci sono già ancore esplicite (che fanno da riferimento fisso),
  // per non sovravincolare la figura.
  const haAncore = segmenti.some(
    (s) => s.ancora === 'lato' || s.ancora === 'vertice-da' || s.ancora === 'vertice-a'
  );
  if (!haAncore && origine != null && origine >= 0 && origine < n) {
    out.push({ tipo: 'fisso', a: origine, x: punti[origine].x, y: punti[origine].y });
  }
  for (const s of segmenti) {
    // comandano le quote FISSE: diagonali, e lati manuali/bloccati/ancorati.
    // I lati AUTO si adattano; le quote di riferimento misurano soltanto.
    if (!quotaFissa(s, n)) continue;
    if (s.da < 0 || s.a < 0 || s.da >= n || s.a >= n || s.da === s.a) continue;
    out.push({ tipo: 'lunghezza', a: s.da, b: s.a, valore: (s.valore as number) * pxPerReale });
    if (segmentoELato(s, n)) {
      const e = (s.da + 1) % n === s.a ? s.da : s.a;
      latoFisso.add(e);
    }
  }
  // preservazione DEBOLE della lunghezza dei lati NON fissi (auto/non quotati):
  // le quote non lineari (diagonali/angoli) comandano la forma per ROTAZIONE/
  // spostamento senza stravolgere i muri (peso basso = cede al vincolo forte)
  for (let i = 0; i < n; i++) {
    if (latoFisso.has(i)) continue;
    const j = (i + 1) % n;
    const len = Math.hypot(punti[j].x - punti[i].x, punti[j].y - punti[i].y);
    if (len > 1e-6) out.push({ tipo: 'lunghezza', a: i, b: j, valore: len, peso: 0.02 });
  }
  // ancore → vertici fissi
  for (const s of segmenti) {
    if (s.da < 0 || s.a < 0 || s.da >= n || s.a >= n) continue;
    if (s.ancora === 'lato') {
      out.push({ tipo: 'fisso', a: s.da, x: punti[s.da].x, y: punti[s.da].y });
      out.push({ tipo: 'fisso', a: s.a, x: punti[s.a].x, y: punti[s.a].y });
    } else if (s.ancora === 'vertice-da') {
      out.push({ tipo: 'fisso', a: s.da, x: punti[s.da].x, y: punti[s.da].y });
    } else if (s.ancora === 'vertice-a') {
      out.push({ tipo: 'fisso', a: s.a, x: punti[s.a].x, y: punti[s.a].y });
    }
  }
  // VINCOLI GEOMETRICI (Fase 2/3). Un riferimento 'lato' con indice i identifica
  // lo spigolo (i → (i+1)%n); un 'vertice' identifica il vertice.
  const spigolo = (r: { entita: string; indice?: number } | undefined): [number, number] | null => {
    if (!r || r.indice == null || r.indice < 0 || r.indice >= n) return null;
    return [r.indice, (r.indice + 1) % n];
  };
  const vertice = (r: { entita: string; indice?: number } | undefined): number | null =>
    r && r.indice != null && r.indice >= 0 && r.indice < n ? r.indice : null;
  for (const v of vincoliPianta ?? []) {
    if (v.riferimento) continue;
    // i vincoli del LIVELLO OGGETTI (riferimenti con oggettoId) sono gestiti da
    // applicaVincoliOggetti: qui verrebbero letti come indici del perimetro
    if (v.riferimenti.some((r) => r.oggettoId != null)) continue;
    const R = v.riferimenti;
    if (v.tipo === 'angolo') {
      const vert = vertice(R[0]);
      if (vert == null || v.valore == null) continue;
      out.push({ tipo: 'angolo', a: (vert - 1 + n) % n, v: vert, b: (vert + 1) % n, gradi: v.valore });
    } else if (v.tipo === 'orizzontale' || v.tipo === 'verticale') {
      const e = spigolo(R[0]);
      if (e) out.push({ tipo: v.tipo, a: e[0], b: e[1] });
    } else if (
      v.tipo === 'parallelo' ||
      v.tipo === 'perpendicolare' ||
      v.tipo === 'collineare' ||
      v.tipo === 'ugualeLunghezza'
    ) {
      // multi-elemento (§6): il primo riferimento fa da riferimento comune
      const e0 = spigolo(R[0]);
      if (!e0) continue;
      for (let k = 1; k < R.length; k++) {
        const ek = spigolo(R[k]);
        if (ek) out.push({ tipo: v.tipo, a: e0[0], b: e0[1], c: ek[0], d: ek[1] });
      }
    } else if (v.tipo === 'coincidente') {
      const va = vertice(R[0]);
      const vb = vertice(R[1]);
      if (va != null && vb != null && va !== vb) out.push({ tipo: 'coincidente', a: va, b: vb });
    }
  }
  return out;
}

/**
 * Risolve la geometria della pianta rispettando le quote/vincoli (comandano il
 * disegno) tramite il risolutore geometrico. Restituisce i nuovi vertici o
 * `ok:false` se i vincoli sono incompatibili (il chiamante avvisa).
 */
export function risolviPianta(
  punti: Punto[],
  segmenti: SegmentoQuota[],
  vincoliPianta: VincoloPianta[] | undefined,
  pxPerReale: number,
  origine?: number
): { punti: Punto[]; ok: boolean } {
  const vincoli = costruisciVincoliPianta(punti, segmenti, vincoliPianta, pxPerReale, origine);
  if (vincoli.length === 0) return { punti: punti.slice(), ok: true };
  const r = risolviGeom(punti, vincoli);
  return { punti: r.punti, ok: r.ok };
}

/**
 * Riposiziona gli oggetti interni dopo un cambio di geometria: gli oggetti
 * mantengono la loro distanza dall'ORIGINE (datum) traslando insieme ad essa.
 * Se l'origine non è definita/valida gli oggetti restano dove sono.
 */
export function riposizionaOggetti<T extends { x: number; y: number }>(
  oggetti: T[] | undefined,
  puntiVecchi: Punto[],
  puntiNuovi: Punto[],
  origine: number | undefined
): T[] | undefined {
  if (!oggetti || oggetti.length === 0) return oggetti;
  if (origine == null || origine < 0 || origine >= puntiVecchi.length || origine >= puntiNuovi.length) {
    return oggetti;
  }
  const dx = puntiNuovi[origine].x - puntiVecchi[origine].x;
  const dy = puntiNuovi[origine].y - puntiVecchi[origine].y;
  if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9) return oggetti;
  return oggetti.map((o) => ({ ...o, x: o.x + dx, y: o.y + dy }));
}

// ---------------------------------------------------------------------------
// QUOTA DI DISTANZA OGGETTO–LATO (schizzo parametrico, gradi di libertà).
// La quota misura la distanza tra un oggetto interno (centro o bordo) e un
// lato del perimetro. Modificandola si muove l'elemento LIBERO:
//   - niente ancorato            → si sposta l'intero oggetto;
//   - centro ancorato (cerchio)  → cambia il raggio (si muove la circonferenza);
//   - dimensione bloccata        → si sposta il centro;
//   - centro+dimensione bloccati → si sposta il LATO (se il muro è libero);
//   - tutto vincolato            → la quota è IMMODIFICABILE (mostrata ~…~).
// ---------------------------------------------------------------------------

/** Oggetto minimo per la geometria delle distanze (subset di OggettoPianta). */
export interface OggettoDistanza {
  id: string;
  tipo: 'rettangolo' | 'cerchio';
  x: number;
  y: number;
  larghezza?: number;
  altezza?: number;
  raggioPx?: number;
  centroAncorato?: boolean;
  dimensioneBloccata?: boolean;
}

/** Geometria calcolata di una quota di distanza oggetto–lato. */
export interface GeomDistanza {
  /** punto sull'oggetto (centro o bordo verso il lato) */
  p: Punto;
  /** piede sul lato (proiezione ortogonale) */
  f: Punto;
  /** punto medio (posizione dell'etichetta / bersaglio del tocco) */
  mid: Punto;
  /** distanza corrente in px (può essere negativa se l'oggetto oltrepassa il lato) */
  dPx: number;
  /** normale del lato ORIENTATA verso l'oggetto */
  nvo: Punto;
}

/** centro dell'oggetto in px ((x,y) = angolo basso-sx per i rettangoli) */
export function centroOggetto(o: OggettoDistanza): Punto {
  if (o.tipo === 'rettangolo') {
    return { x: o.x + (o.larghezza ?? 0) / 2, y: o.y - (o.altezza ?? 0) / 2 };
  }
  return { x: o.x, y: o.y };
}

/** semiestensione dell'oggetto lungo una direzione (funzione di supporto) */
function estensioneLungo(o: OggettoDistanza, dir: Punto): number {
  if (o.tipo === 'cerchio') return o.raggioPx ?? 0;
  // rettangolo allineato agli assi: supporto esatto lungo `dir`
  return (Math.abs(dir.x) * (o.larghezza ?? 0) + Math.abs(dir.y) * (o.altezza ?? 0)) / 2;
}

/**
 * Geometria della quota di distanza per il vincolo `v` (tipo 'distanza').
 * Riferimenti ammessi: PUNTO↔PUNTO (vertice, centro-lato, centro/bordo
 * oggetto — di oggetti e del perimetro), PUNTO↔LATO (perpendicolare) e il
 * caso classico bordo/centro oggetto ↔ lato. Null se i riferimenti non
 * sono validi (o lato↔lato, che non è una distanza puntuale).
 */
export function geomQuotaDistanza(
  punti: Punto[],
  oggetti: OggettoDistanza[] | undefined,
  v: VincoloPianta
): GeomDistanza | null {
  if (v.tipo !== 'distanza') return null;
  const [r0, r1] = v.riferimenti;
  if (!r0 || !r1) return null;
  const eLato = (r: RiferimentoPianta) => r.entita === 'lato';
  if (eLato(r0) && eLato(r1)) return null;

  // --- PUNTO ↔ LATO (perpendicolare al lato) --------------------------------
  if (eLato(r0) || eLato(r1)) {
    const rL = eLato(r0) ? r0 : r1;
    const rP = eLato(r0) ? r1 : r0;
    const L = lineaRiferimento(punti, oggetti, rL);
    if (!L) return null;
    const lung = Math.hypot(L.b.x - L.a.x, L.b.y - L.a.y);
    if (lung < 1e-6) return null;
    const dir = { x: (L.b.x - L.a.x) / lung, y: (L.b.y - L.a.y) / lung };
    const nrm = { x: -dir.y, y: dir.x };
    if (rP.entita === 'centroOggetto' || rP.entita === 'bordoOggetto') {
      // caso classico: centro/bordo dell'oggetto rispetto alla retta del lato
      const o = (oggetti ?? []).find((x) => x.id === rP.oggettoId);
      if (!o) return null;
      const c = centroOggetto(o);
      const sC = (c.x - L.a.x) * nrm.x + (c.y - L.a.y) * nrm.y;
      const segno = sC >= 0 ? 1 : -1;
      const nvo = { x: nrm.x * segno, y: nrm.y * segno }; // verso l'oggetto
      const distC = sC * segno;
      const ext = rP.entita === 'bordoOggetto' ? estensioneLungo(o, nvo) : 0;
      const dPx = distC - ext;
      const p = { x: c.x - nvo.x * ext, y: c.y - nvo.y * ext };
      const f = { x: p.x - nvo.x * dPx, y: p.y - nvo.y * dPx };
      return { p, f, mid: { x: (p.x + f.x) / 2, y: (p.y + f.y) / 2 }, dPx, nvo };
    }
    const P = puntoRiferimento(punti, oggetti, rP);
    if (!P) return null;
    const s = (P.x - L.a.x) * nrm.x + (P.y - L.a.y) * nrm.y;
    const segno = s >= 0 ? 1 : -1;
    const nvo = { x: nrm.x * segno, y: nrm.y * segno }; // verso il punto
    const dPx = s * segno;
    const f = { x: P.x - nvo.x * dPx, y: P.y - nvo.y * dPx };
    return { p: P, f, mid: { x: (P.x + f.x) / 2, y: (P.y + f.y) / 2 }, dPx, nvo };
  }

  // --- PUNTO ↔ PUNTO ---------------------------------------------------------
  // il "bordo" di un oggetto in una distanza puntuale è il punto del bordo
  // rivolto VERSO l'altro estremo
  const centroDi = (r: RiferimentoPianta): Punto | null =>
    r.entita === 'bordoOggetto'
      ? (() => {
          const o = (oggetti ?? []).find((x) => x.id === r.oggettoId);
          return o ? centroOggetto(o) : null;
        })()
      : puntoRiferimento(punti, oggetti, r);
  const c0 = centroDi(r0);
  const c1 = centroDi(r1);
  if (!c0 || !c1) return null;
  const estremo = (r: RiferimentoPianta, da: Punto, verso: Punto): Punto | null => {
    if (r.entita !== 'bordoOggetto') return da;
    const o = (oggetti ?? []).find((x) => x.id === r.oggettoId);
    if (!o) return null;
    const lung = Math.hypot(verso.x - da.x, verso.y - da.y);
    if (lung < 1e-6) return da;
    const dir = { x: (verso.x - da.x) / lung, y: (verso.y - da.y) / lung };
    const ext = estensioneLungo(o, dir);
    return { x: da.x + dir.x * ext, y: da.y + dir.y * ext };
  };
  const A = estremo(r0, c0, c1);
  const B = estremo(r1, c1, c0);
  if (!A || !B) return null;
  const d = Math.hypot(A.x - B.x, A.y - B.y);
  // direzione da B verso A: spostando il "proprietario" di A lungo nvo la
  // distanza cresce (con estremi coincidenti si usa l'asse X per convenzione)
  const nvo = d > 1e-6 ? { x: (A.x - B.x) / d, y: (A.y - B.y) / d } : { x: 1, y: 0 };
  return { p: A, f: B, mid: { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 }, dPx: d, nvo };
}

/** Che cosa si muove modificando la quota di distanza. */
export type LibertaDistanza = 'oggetto' | 'dimensione' | 'lato' | 'bloccata';

/** Il lato può traslare lungo la propria normale? Bloccano: origine su un suo
 *  vertice, ancore che fissano quei vertici o il lato stesso, quote FISSE sui
 *  lati adiacenti (la traslazione ne cambierebbe la lunghezza). */
export function latoMuovibile(
  punti: Punto[],
  segmenti: SegmentoQuota[],
  lato: number,
  origine?: number
): boolean {
  const n = punti.length;
  const va = lato;
  const vb = (lato + 1) % n;
  if (origine === va || origine === vb) return false;
  const prev = (lato - 1 + n) % n;
  const next = (lato + 1) % n;
  for (const s of segmenti) {
    if (!segmentoELato(s, n)) continue;
    const e = (s.da + 1) % n === s.a ? s.da : s.a;
    // ancore che fissano i vertici del lato (o il lato intero / il suo centro)
    if (s.ancora) {
      const fissati =
        s.ancora === 'lato' || s.ancora === 'centro'
          ? [s.da, s.a]
          : s.ancora === 'vertice-da'
            ? [s.da]
            : [s.a];
      if (fissati.includes(va) || fissati.includes(vb)) return false;
    }
    // lati adiacenti con quota fissa: traslare il muro ne cambierebbe la misura
    if ((e === prev || e === next) && quotaFissa(s, n)) return false;
  }
  return true;
}

/** il vincolo distanza è nel caso CLASSICO bordo/centro oggetto ↔ lato? */
function casoClassicoDistanza(v: VincoloPianta): { rifO: RiferimentoPianta; rifL: RiferimentoPianta } | null {
  const [r0, r1] = v.riferimenti;
  if (!r0 || !r1) return null;
  const rifL = r0.entita === 'lato' ? r0 : r1.entita === 'lato' ? r1 : null;
  const rifO = rifL === r0 ? r1 : r0;
  if (!rifL || rifL.oggettoId != null) return null;
  if (rifO.entita !== 'centroOggetto' && rifO.entita !== 'bordoOggetto') return null;
  return { rifO, rifL };
}

/** Grado di libertà della quota di distanza `v`. */
export function libertaDistanza(
  punti: Punto[],
  segmenti: SegmentoQuota[],
  oggetti: OggettoDistanza[] | undefined,
  v: VincoloPianta,
  origine?: number
): LibertaDistanza {
  if (v.tipo !== 'distanza') return 'bloccata';
  const classico = casoClassicoDistanza(v);
  if (classico) {
    const { rifO, rifL } = classico;
    const o = (oggetti ?? []).find((x) => x.id === rifO.oggettoId);
    if (!o || rifL.indice == null) return 'bloccata';
    const centroLibero = !o.centroAncorato;
    const dimLibera = !o.dimensioneBloccata;
    const muro = () => latoMuovibile(punti, segmenti, rifL.indice as number, origine);
    if (rifO.entita === 'centroOggetto') {
      // distanza dal CENTRO: la dimensione non c'entra
      if (centroLibero) return 'oggetto';
      return muro() ? 'lato' : 'bloccata';
    }
    // distanza dal BORDO
    if (centroLibero) return 'oggetto'; // (anche con dimensione bloccata: si sposta il centro)
    if (dimLibera && o.tipo === 'cerchio') return 'dimensione';
    return muro() ? 'lato' : 'bloccata';
  }
  // GENERALE (punto↔punto, punto↔lato): si trasla un oggetto libero, oppure
  // il lato del perimetro come ultima risorsa
  const [r0, r1] = v.riferimenti;
  if (!r0 || !r1) return 'bloccata';
  const oggDi = (r: RiferimentoPianta) =>
    r.oggettoId != null ? (oggetti ?? []).find((x) => x.id === r.oggettoId) : undefined;
  const o0 = oggDi(r0);
  const o1 = oggDi(r1);
  if ((o0 && !o0.centroAncorato) || (o1 && !o1.centroAncorato)) return 'oggetto';
  const rL =
    r0.entita === 'lato' && r0.oggettoId == null
      ? r0
      : r1.entita === 'lato' && r1.oggettoId == null
        ? r1
        : null;
  if (rL && rL.indice != null && latoMuovibile(punti, segmenti, rL.indice, origine)) return 'lato';
  return 'bloccata';
}

/**
 * Applica un nuovo valore (in px) alla quota di distanza muovendo l'elemento
 * libero. Restituisce le parti aggiornate, o null se la quota è bloccata o il
 * risultato è degenere (es. raggio ≤ 0).
 */
export function applicaDistanza<T extends OggettoDistanza>(
  punti: Punto[],
  segmenti: SegmentoQuota[],
  oggetti: T[] | undefined,
  v: VincoloPianta,
  dTargetPx: number,
  origine?: number
): { oggetti?: T[]; punti?: Punto[] } | null {
  const g = geomQuotaDistanza(punti, oggetti, v);
  if (!g) return null;
  const lib = libertaDistanza(punti, segmenti, oggetti, v, origine);
  if (lib === 'bloccata') return null;
  const delta = dTargetPx - g.dPx;
  const classico = casoClassicoDistanza(v);
  if (classico) {
    const { rifO, rifL } = classico;
    if (lib === 'oggetto') {
      // trasla l'intero oggetto lungo la normale (via dal lato = distanza cresce)
      return {
        oggetti: (oggetti ?? []).map((o) =>
          o.id === rifO.oggettoId ? { ...o, x: o.x + g.nvo.x * delta, y: o.y + g.nvo.y * delta } : o
        )
      };
    }
    if (lib === 'dimensione') {
      // centro fermo: cambia il raggio (la circonferenza si avvicina/allontana)
      const o = (oggetti ?? []).find((x) => x.id === rifO.oggettoId);
      const rNuovo = (o?.raggioPx ?? 0) - delta;
      if (rNuovo <= 1) return null;
      return {
        oggetti: (oggetti ?? []).map((x) => (x.id === rifO.oggettoId ? { ...x, raggioPx: rNuovo } : x))
      };
    }
    // 'lato': trasla il muro lungo la normale (verso l'oggetto = distanza cala)
    const idx = rifL.indice as number;
    const n = punti.length;
    const w = -delta; // spostamento del muro lungo nvo
    return {
      punti: punti.map((pt, i) =>
        i === idx || i === (idx + 1) % n ? { x: pt.x + g.nvo.x * w, y: pt.y + g.nvo.y * w } : pt
      )
    };
  }
  // GENERALE (punto↔punto, punto↔lato): trasla l'oggetto libero; il segno
  // dipende da quale estremo possiede (nvo cresce la distanza per il "lato A")
  const [r0, r1] = v.riferimenti;
  const oggDi = (r: RiferimentoPianta) =>
    r.oggettoId != null ? (oggetti ?? []).find((x) => x.id === r.oggettoId) : undefined;
  const o0 = oggDi(r0);
  const o1 = oggDi(r1);
  const rP = r0.entita === 'lato' ? r1 : r0; // l'estremo "punto" (per punto↔lato)
  const segnoDi = (r: RiferimentoPianta) => {
    if (r0.entita === 'lato' || r1.entita === 'lato') return r === rP ? 1 : -1;
    return r === r0 ? 1 : -1; // punto↔punto: nvo è orientata da B (r1) verso A (r0)
  };
  const mover =
    o0 && !o0.centroAncorato
      ? { id: o0.id, segno: segnoDi(r0) }
      : o1 && !o1.centroAncorato
        ? { id: o1.id, segno: segnoDi(r1) }
        : null;
  if (mover) {
    const k = delta * mover.segno;
    return {
      oggetti: (oggetti ?? []).map((o) =>
        o.id === mover.id ? { ...o, x: o.x + g.nvo.x * k, y: o.y + g.nvo.y * k } : o
      )
    };
  }
  // 'lato': trasla il muro del perimetro (verso il punto = distanza cala)
  const rL =
    r0.entita === 'lato' && r0.oggettoId == null
      ? r0
      : r1.entita === 'lato' && r1.oggettoId == null
        ? r1
        : null;
  if (!rL || rL.indice == null) return null;
  const n = punti.length;
  const w = -delta;
  return {
    punti: punti.map((pt, i) =>
      i === rL.indice || i === ((rL.indice as number) + 1) % n
        ? { x: pt.x + g.nvo.x * w, y: pt.y + g.nvo.y * w }
        : pt
    )
  };
}

/** Rimisura i valori delle quote di distanza dalla geometria corrente (dopo
 *  un solve/spostamento), lasciando intatti gli altri vincoli. */
export function rimisuraDistanze(
  vincoli: VincoloPianta[] | undefined,
  punti: Punto[],
  oggetti: OggettoDistanza[] | undefined,
  pxPerReale: number,
  arrotonda: (v: number) => number = (v) => Math.round(v * 100) / 100
): VincoloPianta[] | undefined {
  if (!vincoli || pxPerReale <= 0) return vincoli;
  return vincoli.map((v) => {
    if (v.tipo !== 'distanza') return v;
    const g = geomQuotaDistanza(punti, oggetti, v);
    if (!g) return v;
    return { ...v, valore: arrotonda(g.dPx / pxPerReale) };
  });
}

// ---------------------------------------------------------------------------
// VINCOLI TRA OGGETTI (stile Inventor): coincidente, allineamento orizzontale/
// verticale tra PUNTI (vertice, centro-lato, centro oggetto) e collinearità/
// complanarità tra LATI, anche tra oggetti diversi e col perimetro.
// Gli oggetti non ruotano: i vincoli si soddisfano con TRASLAZIONI rigide
// dell'oggetto libero (o del lato del perimetro, se tutto il resto è ancorato),
// iterate per far convergere le catene (es. cerchio sul rettangolo sulla base).
// ---------------------------------------------------------------------------

/** vertice i del rettangolo: 0=basso-sx, 1=basso-dx, 2=alto-dx, 3=alto-sx */
function verticeRettangolo(o: OggettoDistanza, i: number): Punto | null {
  if (o.tipo !== 'rettangolo') return null;
  const w = o.larghezza ?? 0;
  const h = o.altezza ?? 0;
  const c = [
    { x: o.x, y: o.y },
    { x: o.x + w, y: o.y },
    { x: o.x + w, y: o.y - h },
    { x: o.x, y: o.y - h }
  ];
  return c[((i % 4) + 4) % 4] ?? null;
}

/** Punto di un riferimento (vertice / centro-lato / centro), anche di oggetto. */
export function puntoRiferimento(
  punti: Punto[],
  oggetti: OggettoDistanza[] | undefined,
  r: RiferimentoPianta
): Punto | null {
  const n = punti.length;
  if (r.oggettoId == null) {
    if (r.indice == null || r.indice < 0 || r.indice >= n) return null;
    if (r.entita === 'vertice') return punti[r.indice];
    if (r.entita === 'centroLato') {
      const a = punti[r.indice];
      const b = punti[(r.indice + 1) % n];
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    }
    return null;
  }
  const o = (oggetti ?? []).find((x) => x.id === r.oggettoId);
  if (!o) return null;
  if (r.entita === 'centroOggetto') return centroOggetto(o);
  if (o.tipo !== 'rettangolo' || r.indice == null) return null;
  if (r.entita === 'vertice') return verticeRettangolo(o, r.indice);
  if (r.entita === 'centroLato') {
    const a = verticeRettangolo(o, r.indice);
    const b = verticeRettangolo(o, r.indice + 1);
    return a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : null;
  }
  return null;
}

/** Segmento di un riferimento 'lato' (perimetro o lato di un rettangolo). */
export function lineaRiferimento(
  punti: Punto[],
  oggetti: OggettoDistanza[] | undefined,
  r: RiferimentoPianta
): { a: Punto; b: Punto } | null {
  if (r.entita !== 'lato' || r.indice == null) return null;
  if (r.oggettoId == null) {
    const n = punti.length;
    if (r.indice < 0 || r.indice >= n) return null;
    return { a: punti[r.indice], b: punti[(r.indice + 1) % n] };
  }
  const o = (oggetti ?? []).find((x) => x.id === r.oggettoId);
  if (!o || o.tipo !== 'rettangolo') return null;
  const a = verticeRettangolo(o, r.indice);
  const b = verticeRettangolo(o, r.indice + 1);
  return a && b ? { a, b } : null;
}

/** tipi di vincolo gestiti dal livello oggetti (con almeno un riferimento-oggetto) */
const TIPI_VINCOLO_OGGETTI: TipoVincoloPianta[] = [
  'coincidente',
  'orizzontale',
  'verticale',
  'collineare'
];

/** il vincolo `v` appartiene al livello oggetti? */
export function eVincoloOggetti(v: VincoloPianta): boolean {
  return (
    !v.riferimento &&
    TIPI_VINCOLO_OGGETTI.includes(v.tipo) &&
    v.riferimenti.length >= 2 &&
    v.riferimenti.some((r) => r.oggettoId != null)
  );
}

export interface EsitoVincoliOggetti<T extends OggettoDistanza> {
  punti: Punto[];
  oggetti: T[];
  /** vincoli soddisfatti (residuo nullo sulla geometria FINALE) */
  applicati: number;
  /** vincoli NON soddisfatti (tutto ancorato, lati non paralleli, riferimenti rotti, conflitti) */
  falliti: number;
  /** id dei vincoli non soddisfatti (per distinguere il nuovo dai preesistenti) */
  fallitiIds: string[];
}

/**
 * Applica i vincoli tra oggetti traslando l'elemento LIBERO di ciascuno:
 * l'oggetto del primo riferimento se non ancorato, altrimenti quello del
 * secondo; per la collinearità, come ultima risorsa, il LATO del perimetro
 * (se muovibile). Itera più passate per far convergere le catene.
 * Restituisce null se non ci sono vincoli del livello oggetti.
 */
export function applicaVincoliOggetti<T extends OggettoDistanza>(
  punti0: Punto[],
  segmenti: SegmentoQuota[],
  oggetti0: T[] | undefined,
  vincoli: VincoloPianta[] | undefined,
  origine?: number
): EsitoVincoliOggetti<T> | null {
  const attivi = (vincoli ?? []).filter(eVincoloOggetti);
  if (attivi.length === 0 || !oggetti0 || oggetti0.length === 0) return null;
  let punti = punti0;
  let oggetti = oggetti0;

  const spostaOggetto = (id: string, dx: number, dy: number) => {
    oggetti = oggetti.map((o) => (o.id === id ? { ...o, x: o.x + dx, y: o.y + dy } : o));
  };
  const oggettoDi = (r: RiferimentoPianta): T | undefined =>
    r.oggettoId != null ? oggetti.find((o) => o.id === r.oggettoId) : undefined;

  /** delta che porta l'elemento di rA sul bersaglio di rB, per il vincolo `v`
   *  sulla geometria CORRENTE (null = riferimenti rotti / lati non paralleli) */
  const deltaVerso = (
    v: VincoloPianta,
    rA: RiferimentoPianta,
    rB: RiferimentoPianta
  ): Punto | null => {
    if (v.tipo === 'collineare') {
      const LA = lineaRiferimento(punti, oggetti, rA);
      const LB = lineaRiferimento(punti, oggetti, rB);
      if (!LA || !LB) return null;
      const lA = Math.hypot(LA.b.x - LA.a.x, LA.b.y - LA.a.y);
      const lB = Math.hypot(LB.b.x - LB.a.x, LB.b.y - LB.a.y);
      if (lA < 1e-6 || lB < 1e-6) return null;
      const dA = { x: (LA.b.x - LA.a.x) / lA, y: (LA.b.y - LA.a.y) / lA };
      const dB = { x: (LB.b.x - LB.a.x) / lB, y: (LB.b.y - LB.a.y) / lB };
      // gli oggetti non ruotano: la collinearità vale solo tra lati PARALLELI
      if (Math.abs(dA.x * dB.y - dA.y * dB.x) > 0.12) return null;
      const nB = { x: -dB.y, y: dB.x };
      const midA = { x: (LA.a.x + LA.b.x) / 2, y: (LA.a.y + LA.b.y) / 2 };
      const dist = (midA.x - LB.a.x) * nB.x + (midA.y - LB.a.y) * nB.y;
      return { x: -nB.x * dist, y: -nB.y * dist };
    }
    const A = puntoRiferimento(punti, oggetti, rA);
    const B = puntoRiferimento(punti, oggetti, rB);
    if (!A || !B) return null;
    if (v.tipo === 'orizzontale') return { x: 0, y: B.y - A.y }; // stessa Y
    if (v.tipo === 'verticale') return { x: B.x - A.x, y: 0 }; // stessa X
    return { x: B.x - A.x, y: B.y - A.y }; // coincidente
  };

  // le catene convergono un anello per passata: le passate scalano col numero
  // di vincoli (l'uscita anticipata tiene economico il caso comune)
  const passate = Math.max(6, attivi.length + 2);
  for (let passata = 0; passata < passate; passata++) {
    let maxSpostamento = 0;
    for (const v of attivi) {
      const [r0, r1] = v.riferimenti;
      if (!r0 || !r1) continue;
      // 1) muove l'oggetto del primo riferimento, se libero
      const o0 = oggettoDi(r0);
      const o1 = oggettoDi(r1);
      let delta: Punto | null = null;
      if (o0 && !o0.centroAncorato && o0.id !== o1?.id) {
        delta = deltaVerso(v, r0, r1);
        if (delta) {
          spostaOggetto(o0.id, delta.x, delta.y);
          maxSpostamento = Math.max(maxSpostamento, Math.hypot(delta.x, delta.y));
          continue;
        }
      }
      // 2) altrimenti quello del secondo
      if (o1 && !o1.centroAncorato && o1.id !== o0?.id) {
        delta = deltaVerso(v, r1, r0);
        if (delta) {
          spostaOggetto(o1.id, delta.x, delta.y);
          maxSpostamento = Math.max(maxSpostamento, Math.hypot(delta.x, delta.y));
          continue;
        }
      }
      // 3) collineare con tutto ancorato: trasla il LATO del perimetro se libero
      if (v.tipo === 'collineare') {
        const rPerim = r0.oggettoId == null ? r0 : r1.oggettoId == null ? r1 : null;
        const rAltro = rPerim === r0 ? r1 : r0;
        if (
          rPerim &&
          rPerim.entita === 'lato' &&
          rPerim.indice != null &&
          latoMuovibile(punti, segmenti, rPerim.indice, origine)
        ) {
          const d = deltaVerso(v, rPerim, rAltro);
          if (d && (Math.abs(d.x) > 1e-9 || Math.abs(d.y) > 1e-9)) {
            const va = rPerim.indice;
            const vb = (rPerim.indice + 1) % punti.length;
            punti = punti.map((pt, i) =>
              i === va || i === vb ? { x: pt.x + d.x, y: pt.y + d.y } : pt
            );
            maxSpostamento = Math.max(maxSpostamento, Math.hypot(d.x, d.y));
          }
        }
      }
    }
    if (maxSpostamento < 0.01) break;
  }

  // VERIFICA FINALE: i "soddisfatti" si giudicano sul residuo della geometria
  // FINALE (mai sull'essere riusciti a muovere qualcosa): i conflitti tra
  // vincoli e le catene non convergute risultano così FALLITI, e i vincoli
  // temporaneamente violati durante le passate non restano segnati per errore.
  const falliti = new Set<string>();
  for (const v of attivi) {
    const [r0, r1] = v.riferimenti;
    if (!r0 || !r1) {
      falliti.add(v.id);
      continue;
    }
    const residuo = deltaVerso(v, r0, r1);
    if (!residuo || Math.hypot(residuo.x, residuo.y) >= 0.5) falliti.add(v.id);
  }
  return {
    punti,
    oggetti,
    applicati: attivi.length - falliti.size,
    falliti: falliti.size,
    fallitiIds: [...falliti]
  };
}

// ---------------------------------------------------------------------------
// (9) Stato di vincolatura dello schizzo (indicatore visivo del Menu Pianta)
// ---------------------------------------------------------------------------

/**
 * Stima lo stato di vincolatura di una pianta (§9), con conteggio dei gradi di
 * libertà (euristica alla CAD):
 * - lati di perimetro FISSI (manuali/bloccati/ancorati) e DIAGONALI fisse, più i
 *   VINCOLI geometrici, riducono i gradi di libertà;
 * - `completo` quando i lati di perimetro liberi sono ≤ 2 (la chiusura li ricava);
 * - `sovravincolato` quando il totale dei vincoli supera i gradi di libertà
 *   della forma (2n − 3): probabile ridondanza/conflitto.
 * Il conflitto REALE resta rilevato dal solver al momento della modifica.
 */
export function statoSchizzo(
  punti: Punto[],
  segmenti: SegmentoQuota[],
  vincoli?: VincoloPianta[]
): StatoSchizzoPianta {
  const n = punti.length;
  if (n < 3) return 'nonVincolato';
  let latiFissi = 0;
  let diagFisse = 0;
  for (const s of segmenti) {
    if (!quotaFissa(s, n)) continue;
    if (segmentoELato(s, n)) latiFissi++;
    else diagFisse++;
  }
  let geom = 0;
  for (const v of vincoli ?? []) {
    if (v.riferimento) continue;
    // i vincoli del livello OGGETTI non consumano gradi di libertà del perimetro
    if (v.riferimenti.some((r) => r.oggettoId != null)) continue;
    const k = Math.max(0, v.riferimenti.length - 1);
    if (v.tipo === 'coincidente') geom += 2;
    else if (v.tipo === 'collineare') geom += 2 * k;
    else if (v.tipo === 'parallelo' || v.tipo === 'perpendicolare' || v.tipo === 'ugualeLunghezza')
      geom += k;
    else if (v.tipo === 'orizzontale' || v.tipo === 'verticale' || v.tipo === 'angolo') geom += 1;
  }
  const totale = latiFissi + diagFisse + geom;
  if (totale === 0) return 'nonVincolato';
  if (totale > 2 * n - 3) return 'sovravincolato';
  return n - latiFissi <= 2 ? 'completo' : 'parziale';
}

// ---------------------------------------------------------------------------
// (1) Snap angolare dello schizzo
// ---------------------------------------------------------------------------

/**
 * Aggancia le direzioni dei lati al passo angolare (30/45/90°) e richiude la
 * figura risolvendo le lunghezze. I lati la cui direzione è entro
 * `tolleranzaGradi` da un valore valido vengono agganciati; gli altri restano.
 * Evita micro-segmenti storti mantenendo la figura chiusa.
 */
export function snapAngoliPoligono(punti: Punto[], passoGradi: number, tolleranzaGradi = 8): Punto[] {
  const n = punti.length;
  if (n < 3 || !(passoGradi > 0)) return punti.slice();
  const dir: Array<{ x: number; y: number }> = [];
  const len: number[] = [];
  for (let i = 0; i < n; i++) {
    const v = versore(punti[i], punti[(i + 1) % n]);
    len.push(v.len);
    if (v.len < 1e-9) {
      dir.push({ x: 1, y: 0 });
      continue;
    }
    const agg = agganciaVersore(v.x, v.y, passoGradi);
    const cos = Math.max(-1, Math.min(1, v.x * agg.x + v.y * agg.y));
    const diff = (Math.acos(cos) * 180) / Math.PI;
    dir.push(diff <= tolleranzaGradi ? agg : { x: v.x, y: v.y });
  }
  const puntiSnap = cammina(punti[0], dir, len);
  const chiuso = risolviChiusura(
    puntiSnap,
    len.map(() => null),
    len.map(() => false)
  );
  // se la richiusura fallisce, `puntiSnap` sarebbe un anello NON chiuso/degenere
  // (l'ultimo lato resta implicito e può auto-intersecare): meglio restituire la
  // figura originale, comunque valida e chiusa, piuttosto che una forma sbagliata
  return chiuso.ok ? chiuso.punti : punti.slice();
}

// ---------------------------------------------------------------------------
// (2) Fusione dei lati collineari consecutivi
// ---------------------------------------------------------------------------

/** Angolo di "svolta" al vertice b (0 = perfettamente allineato). */
function svoltaGradi(a: Punto, b: Punto, c: Punto): number {
  const u = versore(a, b);
  const v = versore(b, c);
  if (u.len < 1e-9 || v.len < 1e-9) return 0;
  const cos = Math.max(-1, Math.min(1, u.x * v.x + u.y * v.y));
  return (Math.acos(cos) * 180) / Math.PI;
}

/** Indice del lato in avanti (i→(i+1)%n) rappresentato da un segmento lato. */
function indiceLatoAvanti(seg: SegmentoQuota, n: number): number | null {
  if ((seg.da + 1) % n === seg.a) return seg.da;
  if ((seg.a + 1) % n === seg.da) return seg.a;
  return null;
}

/**
 * Fonde i vertici in cui due lati consecutivi sono (quasi) collineari: rimuove
 * il vertice intermedio e unisce i due lati in uno solo, sommandone le quote.
 * Aggiorna gli indici di TUTTI i segmenti (lati e diagonali). Restituisce null
 * se non c'è nulla da fondere o si scenderebbe sotto i 3 vertici.
 */
export function fondiCollineari(
  punti: Punto[],
  segmenti: SegmentoQuota[],
  tolleranzaGradi = 4,
  origine?: number
): { punti: Punto[]; segmenti: SegmentoQuota[]; rimossi: number; origine?: number } | null {
  const n = punti.length;
  if (n < 4) return null;
  // indici originali sopravvissuti, in ordine
  let idx = punti.map((_, i) => i);
  let cambiato = true;
  while (cambiato && idx.length > 3) {
    cambiato = false;
    for (let k = 0; k < idx.length; k++) {
      const m = idx.length;
      const a = punti[idx[(k - 1 + m) % m]];
      const b = punti[idx[k]];
      const c = punti[idx[(k + 1) % m]];
      if (svoltaGradi(a, b, c) <= tolleranzaGradi) {
        idx.splice(k, 1);
        cambiato = true;
        break;
      }
    }
  }
  const rimossi = n - idx.length;
  if (rimossi === 0) return null;

  const nuoviPunti = idx.map((i) => punti[i]);
  const m = nuoviPunti.length;
  // mappa vertice originale → nuovo (o -1 se rimosso)
  const mappa = new Array<number>(n).fill(-1);
  idx.forEach((orig, nuovo) => (mappa[orig] = nuovo));

  // valori dei lati originali per indice-avanti
  const segLato = new Map<number, SegmentoQuota>();
  for (const seg of segmenti) {
    if (!segmentoELato(seg, n)) continue;
    const e = indiceLatoAvanti(seg, n);
    if (e != null) segLato.set(e, seg);
  }

  const nuoviSeg: SegmentoQuota[] = [];
  // nuovi lati: ogni lato nuovo assorbe gli originali del suo tratto
  for (let k = 0; k < m; k++) {
    const from = idx[k];
    const to = idx[(k + 1) % m];
    let somma = 0;
    let qualcuno = false;
    let esiste = false;
    let primo: SegmentoQuota | undefined;
    let e = from;
    // percorre gli spigoli originali da `from` fino a `to`
    // (protezione anti-loop: al più n passi)
    for (let passi = 0; passi < n; passi++) {
      const seg = segLato.get(e);
      if (seg) {
        esiste = true;
        if (!primo) primo = seg;
        if (seg.valore != null) {
          somma += seg.valore;
          qualcuno = true;
        }
      }
      e = (e + 1) % n;
      if (e === to) break;
    }
    if (esiste) {
      nuoviSeg.push({
        ...(primo ?? {}),
        da: k,
        a: (k + 1) % m,
        valore: qualcuno ? somma : null,
        // un lato fuso perde il simbolo esplicito (verrà ridedotto)
        simbolo: primo?.simbolo
      });
    }
  }
  // diagonali: sopravvivono se entrambi gli estremi restano e non duplicano
  // un segmento già prodotto (una diagonale i cui estremi diventano adiacenti
  // coinciderebbe con un lato fuso)
  const giaPresente = (nd: number, na: number) =>
    nuoviSeg.some((x) => (x.da === nd && x.a === na) || (x.da === na && x.a === nd));
  for (const seg of segmenti) {
    if (segmentoELato(seg, n)) continue;
    const nd = mappa[seg.da];
    const na = mappa[seg.a];
    if (nd >= 0 && na >= 0 && nd !== na && !giaPresente(nd, na))
      nuoviSeg.push({ ...seg, da: nd, a: na });
  }
  // rimappa l'ORIGINE (indice vertice): se il vertice datum è stato fuso via,
  // torna al default (undefined → basso-sx ricalcolato)
  const nuovaOrigine =
    origine == null || mappa[origine] < 0 ? undefined : mappa[origine];
  return { punti: nuoviPunti, segmenti: nuoviSeg, rimossi, origine: nuovaOrigine };
}

// ---------------------------------------------------------------------------
// (3) Eliminazione di un lato con richiusura
// ---------------------------------------------------------------------------

function isLatoTra(seg: SegmentoQuota, i: number, j: number): boolean {
  return (seg.da === i && seg.a === j) || (seg.da === j && seg.a === i);
}

/**
 * Elimina il lato in avanti `indiceLato` (i→(i+1)%n) richiudendo la figura:
 * i due vertici del lato collassano in uno (intersezione dei lati adiacenti, o
 * punto medio se paralleli) e gli indici dei segmenti vengono aggiornati.
 * Restituisce null se si scenderebbe sotto i 3 vertici.
 */
export function eliminaLatoRichiudi(
  punti: Punto[],
  segmenti: SegmentoQuota[],
  indiceLato: number,
  origine?: number
): { punti: Punto[]; segmenti: SegmentoQuota[]; origine?: number } | null {
  const n = punti.length;
  if (n < 4) return null;
  const i = ((indiceLato % n) + n) % n;
  const j = (i + 1) % n;
  const prev = (i - 1 + n) % n;
  const next = (j + 1) % n;

  const medio = { x: (punti[i].x + punti[j].x) / 2, y: (punti[i].y + punti[j].y) / 2 };
  let vstar = intersezioneRette(punti[prev], punti[i], punti[j], punti[next]) ?? medio;
  // intersezione troppo lontana (lati quasi paralleli) → punto medio
  const scalaLato = Math.max(
    Math.hypot(punti[i].x - punti[prev].x, punti[i].y - punti[prev].y),
    Math.hypot(punti[next].x - punti[j].x, punti[next].y - punti[j].y),
    1
  );
  if (Math.hypot(vstar.x - medio.x, vstar.y - medio.y) > 3 * scalaLato) vstar = medio;

  // nuovi vertici: si rimuove j, si riposiziona i su vstar
  const nuoviPunti: Punto[] = [];
  const mappa = new Array<number>(n).fill(-1);
  for (let k = 0; k < n; k++) {
    if (k === j) continue;
    mappa[k] = nuoviPunti.length;
    nuoviPunti.push(k === i ? vstar : punti[k]);
  }

  const nuoviSeg: SegmentoQuota[] = [];
  const giaPresente = (nd: number, na: number) =>
    nuoviSeg.some((x) => (x.da === nd && x.a === na) || (x.da === na && x.a === nd));
  for (const seg of segmenti) {
    if (isLatoTra(seg, i, j)) continue; // il lato eliminato sparisce
    const da = seg.da === j ? i : seg.da;
    const a = seg.a === j ? i : seg.a;
    const nd = mappa[da];
    const na = mappa[a];
    // scarta segmenti degeneri (nd===na) o che, dopo il collasso, duplicano
    // un segmento già presente (es. una diagonale ricondotta su un lato)
    if (nd < 0 || na < 0 || nd === na || giaPresente(nd, na)) continue;
    nuoviSeg.push({ ...seg, da: nd, a: na });
  }
  // rimappa l'ORIGINE: se il datum era il vertice rimosso (j) collassa su i;
  // se resta valido si sposta al nuovo indice, altrimenti torna al default
  const src = origine == null ? undefined : origine === j ? i : origine;
  const nuovaOrigine = src == null || mappa[src] < 0 ? undefined : mappa[src];
  return { punti: nuoviPunti, segmenti: nuoviSeg, origine: nuovaOrigine };
}

/**
 * GLI SPIGOLI DICHIARATI A SQUADRO SEGUONO IL LORO VERTICE.
 *
 * Tolto un lato gli indici slittano, e il novanta detto sullo stipite finirebbe
 * sullo spigolo accanto: la forma vera del pezzo uscirebbe storta senza che
 * nessuno l'abbia chiesto. Un vertice che non c'è più porta via il suo segno.
 */
export function angoliRettiDopo(
  prima: readonly Punto[],
  dopo: readonly Punto[],
  retti: readonly number[] | undefined
): number[] | undefined {
  if (!retti?.length) return undefined;
  const nuovi = retti
    .map((i) => (prima[i] ? dopo.findIndex((q) => q.x === prima[i].x && q.y === prima[i].y) : -1))
    .filter((i) => i >= 0);
  return nuovi.length ? nuovi : undefined;
}

/**
 * SEMPLIFICA (§11): pulisce il perimetro rimuovendo i lati troppo CORTI
 * (collassandone i vertici) e fondendo quelli quasi COLLINEARI, così restano
 * solo i muri significativi. Rimappa l'origine. Restituisce null se non c'è
 * nulla da semplificare (o si scenderebbe sotto i 3 vertici).
 */
export function semplificaPianta(
  punti: Punto[],
  segmenti: SegmentoQuota[],
  origine?: number,
  sogliaLatoPx?: number,
  tolleranzaGradi = 6
): { punti: Punto[]; segmenti: SegmentoQuota[]; origine?: number; rimossi: number } | null {
  let p = punti.slice();
  let s = segmenti.slice();
  let o = origine;
  let rimossi = 0;
  // soglia lato: default = 2% della diagonale del bounding box (min 6 px)
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const pt of p) {
    minX = Math.min(minX, pt.x);
    minY = Math.min(minY, pt.y);
    maxX = Math.max(maxX, pt.x);
    maxY = Math.max(maxY, pt.y);
  }
  const soglia = sogliaLatoPx ?? Math.max(6, Math.hypot(maxX - minX, maxY - minY) * 0.02);
  // 1) rimuove i lati SOTTO soglia (il più corto), finché possibile
  for (let guard = 0; guard < punti.length + 8 && p.length > 3; guard++) {
    let minLen = Infinity;
    let minI = -1;
    for (let i = 0; i < p.length; i++) {
      const q = p[(i + 1) % p.length];
      const len = Math.hypot(q.x - p[i].x, q.y - p[i].y);
      if (len < minLen) {
        minLen = len;
        minI = i;
      }
    }
    if (minI < 0 || minLen >= soglia) break;
    const r = eliminaLatoRichiudi(p, s, minI, o);
    if (!r) break;
    p = r.punti;
    s = r.segmenti;
    o = r.origine;
    rimossi++;
  }
  // 2) fonde i lati collineari residui
  const f = fondiCollineari(p, s, tolleranzaGradi, o);
  if (f) {
    p = f.punti;
    s = f.segmenti;
    o = f.origine;
    rimossi += f.rimossi;
  }
  if (rimossi === 0) return null;
  return { punti: p, segmenti: s, origine: o, rimossi };
}
