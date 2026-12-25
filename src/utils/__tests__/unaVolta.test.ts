import { describe, expect, it } from 'vitest';
import { unaVolta } from '../unaVolta';

/** Due tocchi sul pulsante «Crea» facevano due progetti. */
describe('unaVolta', () => {
  it('il secondo tocco, mentre il primo lavora, non fa niente', async () => {
    let fatti = 0;
    let finisci = () => {};
    const lavoro = () => unaVolta('crea', () => new Promise<number>((ok) => (finisci = () => ok(++fatti))));
    const primo = lavoro();
    const secondo = lavoro();
    finisci();
    expect(await secondo).toBeUndefined();
    expect(await primo).toBe(1);
    expect(fatti).toBe(1);
  });

  it('finito il primo si può rifare, anche se è andato male, e azioni diverse non si disturbano', async () => {
    await expect(unaVolta('x', async () => { throw new Error('no'); })).rejects.toThrow('no');
    expect(await unaVolta('x', async () => 1)).toBe(1);
    const [a, b] = await Promise.all([unaVolta('a', async () => 'a'), unaVolta('b', async () => 'b')]);
    expect([a, b]).toEqual(['a', 'b']);
  });
});
