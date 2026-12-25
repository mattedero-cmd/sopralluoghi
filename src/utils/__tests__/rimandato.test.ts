import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { creaRimandato } from '../rimandato';

describe('salvare fra un attimo, ma salvare sempre', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('mentre si scrive si salva una volta sola, con l’ultima versione', async () => {
    const scritti: number[] = [];
    const r = creaRimandato<number>(async (n) => scritti.push(n), 700);
    r.programma(1);
    await vi.advanceTimersByTimeAsync(400);
    r.programma(2);
    await vi.advanceTimersByTimeAsync(400);
    expect(scritti).toEqual([]);
    expect(r.inAttesa()).toBe(true);
    await vi.advanceTimersByTimeAsync(400);
    expect(scritti).toEqual([2]);
    expect(r.inAttesa()).toBe(false);
  });

  it('uscendo subito la modifica non si perde, e non si scrive due volte', async () => {
    const scritti: number[] = [];
    const r = creaRimandato<number>(async (n) => scritti.push(n), 700);
    r.programma(7);
    await vi.advanceTimersByTimeAsync(50);
    await r.subito();
    expect(scritti).toEqual([7]);
    await vi.advanceTimersByTimeAsync(5000);
    expect(scritti).toEqual([7]);
  });

  it('due campi diversi cambiati di fila arrivano tutti e due', async () => {
    // lo sconto appena scritto e poi, senza respirare, il regime fiscale
    type M = { sconto?: number; regime?: string };
    const scritti: M[] = [];
    const r = creaRimandato<M>(async (m) => scritti.push(m), 350, (a, b) => ({ ...a, ...b }));
    r.programma({ sconto: 10 });
    r.programma({ regime: 'ordinario' });
    await vi.advanceTimersByTimeAsync(400);
    expect(scritti).toEqual([{ sconto: 10, regime: 'ordinario' }]);
  });

  it('se la scrittura non riesce si ritenta, senza passare sopra al nuovo', async () => {
    const scritti: Record<string, number>[] = [];
    let rotto = true;
    const r = creaRimandato<Record<string, number>>(
      async (m) => {
        if (rotto) throw new Error('spazio finito');
        scritti.push(m);
      },
      350,
      (a, b) => ({ ...a, ...b })
    );
    r.programma({ a: 1, b: 1 });
    await vi.advanceTimersByTimeAsync(400);
    expect(r.inAttesa()).toBe(true);
    rotto = false;
    r.programma({ b: 2 });
    await vi.advanceTimersByTimeAsync(400);
    expect(scritti).toEqual([{ a: 1, b: 2 }]);
  });

  it('di un lavoro cancellato non si scrive più niente', async () => {
    const scritti: number[] = [];
    const r = creaRimandato<number>(async (n) => scritti.push(n), 700);
    r.programma(1);
    r.annulla();
    await r.subito();
    await vi.advanceTimersByTimeAsync(5000);
    expect(scritti).toEqual([]);
    expect(r.inAttesa()).toBe(false);
  });
});
