import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { leggiCollegamento, mandaAMedis, salvaCollegamento, type InvioMedis } from '../medis';

// IL COLLEGAMENTO CON MEDIS: indirizzo e chiave solo sul dispositivo, esiti leggibili.
const memoria = new Map<string, string>();
beforeEach(() => {
  memoria.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => memoria.get(k) ?? null,
    setItem: (k: string, v: string) => void memoria.set(k, v),
    removeItem: (k: string) => void memoria.delete(k)
  });
  vi.stubGlobal('navigator', { onLine: true });
});
afterEach(() => vi.unstubAllGlobals());

const BUONO = {
  indirizzo: ' https://gestione.esempio.it/api/integrazioni/sopralluoghi ',
  chiave: ' sop_abcdefghijklmnopqrstuvwxyz '
};
const invio = { versione: 1, sopralluogoId: 'x' } as unknown as InvioMedis;

describe('salvare il collegamento', () => {
  it('pulisce e salva; si legge; si toglie', () => {
    expect(leggiCollegamento()).toBeNull();
    salvaCollegamento(BUONO);
    expect(leggiCollegamento()).toEqual({
      indirizzo: 'https://gestione.esempio.it/api/integrazioni/sopralluoghi',
      chiave: 'sop_abcdefghijklmnopqrstuvwxyz'
    });
    salvaCollegamento(null);
    expect(leggiCollegamento()).toBeNull();
  });
  it('rifiuta indirizzi non validi, non https e chiavi corte', () => {
    expect(() => salvaCollegamento({ ...BUONO, indirizzo: 'boh' })).toThrow(/non è valido/);
    expect(() => salvaCollegamento({ ...BUONO, indirizzo: 'http://gestione.esempio.it/x' })).toThrow(
      /https/
    );
    expect(() => salvaCollegamento({ ...BUONO, chiave: 'corta' })).toThrow(/troppo corta/);
    expect(leggiCollegamento()).toBeNull();
  });
  it('un valore rovinato nel dispositivo vale «nessun collegamento»', () => {
    memoria.set('sopralluoghi.collegamentoMedis', '{rotto');
    expect(leggiCollegamento()).toBeNull();
    memoria.set('sopralluoghi.collegamentoMedis', JSON.stringify({ indirizzo: 'https://m.it' }));
    expect(leggiCollegamento()).toBeNull();
  });
});

describe('mandare a Medis', () => {
  const c = { indirizzo: 'https://m.it/api', chiave: 'sop_abcdefghijklmnopqrstuvwxyz' };
  const risposta = (status: number, corpo: unknown) =>
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(corpo), { status }))
    );

  it('manda la chiave nell’header e legge il link', async () => {
    const f = vi.fn(
      async (_u: string, _o: RequestInit) =>
        new Response(JSON.stringify({ ok: true, link: 'https://m.it/pellicole/1', creato: true }), {
          status: 200
        })
    );
    vi.stubGlobal('fetch', f);
    expect(await mandaAMedis(c, invio)).toEqual({
      ok: true,
      link: 'https://m.it/pellicole/1',
      creato: true
    });
    const [url, opz] = f.mock.calls[0];
    expect(url).toBe('https://m.it/api');
    expect((opz.headers as Record<string, string>).Authorization).toBe(`Bearer ${c.chiave}`);
    expect(JSON.parse(opz.body as string)).toEqual(invio);
  });

  it('chiave sbagliata, errore di Medis, rete assente, offline', async () => {
    risposta(401, { ok: false });
    expect(await mandaAMedis(c, invio)).toMatchObject({
      ok: false,
      errore: expect.stringMatching(/chiave/)
    });
    risposta(400, { ok: false, error: 'Nel sopralluogo non ci sono vetri con le misure.' });
    expect(await mandaAMedis(c, invio)).toEqual({
      ok: false,
      errore: 'Nel sopralluogo non ci sono vetri con le misure.'
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('rete');
      })
    );
    expect(await mandaAMedis(c, invio)).toMatchObject({
      ok: false,
      errore: expect.stringMatching(/non risponde/)
    });
    vi.stubGlobal('navigator', { onLine: false });
    expect(await mandaAMedis(c, invio)).toMatchObject({
      ok: false,
      errore: expect.stringMatching(/offline/)
    });
  });
});
