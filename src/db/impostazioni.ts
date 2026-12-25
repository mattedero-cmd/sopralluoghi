import { IMPOSTAZIONI_DEFAULT, MIRINO_DEFAULT, type Impostazioni } from './types';

/** le impostazioni salvate; ai campi aggiunti nelle versioni nuove il valore di serie */
export function completaImpostazioni(i: Impostazioni | undefined | null): Impostazioni {
  return {
    ...IMPOSTAZIONI_DEFAULT,
    ...i,
    professionista: { ...IMPOSTAZIONI_DEFAULT.professionista, ...i?.professionista },
    stileDefault: { ...IMPOSTAZIONI_DEFAULT.stileDefault, ...i?.stileDefault },
    fiscale: { ...IMPOSTAZIONI_DEFAULT.fiscale, ...i?.fiscale },
    pdf: { ...IMPOSTAZIONI_DEFAULT.pdf, ...i?.pdf },
    mirino: { ...MIRINO_DEFAULT, ...i?.mirino }
  };
}

/** Confronta due impostazioni ignorando sessione cloud e timestamp di modifica. */
export function stesseImpostazioni(a: Impostazioni, b: Impostazioni): boolean {
  const senza = (i: Impostazioni) => {
    const { cloud: _c, modificatoIl: _m, ...resto } = completaImpostazioni(i);
    return stabile(resto); // ordine delle chiavi indifferente
  };
  return senza(a) === senza(b);
}

/** Serializzazione deterministica (chiavi ordinate) per confronti robusti. */
function stabile(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  if (Array.isArray(v)) return `[${v.map(stabile).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o)
    .sort()
    .map((k) => JSON.stringify(k) + ':' + stabile(o[k]))
    .join(',')}}`;
}

/** c'è almeno una cosa diversa da quelle di serie */
export function compilate(i: Impostazioni | undefined | null): i is Impostazioni {
  return !!i && !stesseImpostazioni(i, IMPOSTAZIONI_DEFAULT);
}

/**
 * Di quando sono le impostazioni. Quelle rimaste tutte di serie non hanno data:
 * su un telefono appena collegato risultavano le più recenti, e al posto di
 * nome, azienda e regime fiscale mettevano i campi vuoti su tutti gli altri.
 */
export function dataImpostazioni(i: Impostazioni | undefined | null): number {
  return compilate(i) ? (i.modificatoIl ?? 0) : 0;
}

/**
 * Le impostazioni di un telefono che si collega PER LA PRIMA VOLTA e quelle del
 * cloud: vincono le più recenti, ma ciò che lì è rimasto di serie e di là è
 * stato compilato si tiene.
 */
export function unisciImpostazioni(a: Impostazioni, b: Impostazioni): Impostazioni {
  const [nuove, vecchie] = dataImpostazioni(a) >= dataImpostazioni(b) ? [a, b] : [b, a];
  type Campi = Record<string, unknown>;
  const unisci = (n: Campi, v: Campi, serie: Campi): Campi => {
    const esito: Campi = { ...v, ...n };
    for (const [k, d] of Object.entries(serie)) {
      if (d !== null && typeof d === 'object') esito[k] = unisci(n[k] as Campi, v[k] as Campi, d as Campi);
      else if (n[k] === d) esito[k] = v[k];
    }
    return esito;
  };
  const campi = (i: Impostazioni) => completaImpostazioni(i) as unknown as Campi;
  return unisci(campi(nuove), campi(vecchie), campi(IMPOSTAZIONI_DEFAULT)) as unknown as Impostazioni;
}
