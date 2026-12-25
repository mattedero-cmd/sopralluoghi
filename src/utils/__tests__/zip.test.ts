import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { apriZip, crc32, ScrittoreZip } from '../zip';

const byte = (n: number, seme = 7) => Uint8Array.from({ length: n }, (_, i) => (i * 31 + seme) & 255).buffer;
const uguali = (a: ArrayBuffer | null | undefined, b: ArrayBuffer) =>
  !!a && a.byteLength === b.byteLength && Buffer.from(a).equals(Buffer.from(b));

describe('zip scritto un file alla volta', () => {
  it('il controllo è quello di tutti gli zip', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });

  it('lo apre un programma qualunque, col controllo dei contenuti', async () => {
    const z = new ScrittoreZip();
    await z.aggiungi('backup.json', '{"città":"Forlì"}');
    await z.aggiungi('foto/a.jpg', byte(5000));
    await z.aggiungi('Piano 2/Perché no.jpg', new Blob([byte(300, 9)]));
    await z.aggiungi('vuoto.txt', '');
    const aperto = await JSZip.loadAsync(await z.chiudi().arrayBuffer(), { checkCRC32: true });
    expect(Object.keys(aperto.files).filter((n) => !aperto.files[n].dir)).toEqual([
      'backup.json',
      'foto/a.jpg',
      'Piano 2/Perché no.jpg',
      'vuoto.txt'
    ]);
    expect(await aperto.file('backup.json')!.async('string')).toBe('{"città":"Forlì"}');
    expect(uguali(await aperto.file('foto/a.jpg')!.async('arraybuffer'), byte(5000))).toBe(true);
    expect(uguali(await aperto.file('Piano 2/Perché no.jpg')!.async('arraybuffer'), byte(300, 9))).toBe(true);
  });

  it('due file con lo stesso nome restano tutti e due', async () => {
    const z = new ScrittoreZip();
    for (const n of [1, 2, 3]) await z.aggiungi('Bagno 1.5/A - foto.jpg', byte(n));
    await z.aggiungi('senza estensione', 'x');
    await z.aggiungi('senza estensione', 'y');
    const letto = await apriZip(z.chiudi());
    expect((await letto.leggi('Bagno 1.5/A - foto.jpg'))?.byteLength).toBe(1);
    expect((await letto.leggi('Bagno 1.5/A - foto (2).jpg'))?.byteLength).toBe(2);
    expect((await letto.leggi('Bagno 1.5/A - foto (3).jpg'))?.byteLength).toBe(3);
    expect(await letto.testo('senza estensione (2)')).toBe('y');
  });
});

describe('zip letto un file alla volta', () => {
  const conJSZip = async (compression: 'STORE' | 'DEFLATE', comment?: string) => {
    const z = new JSZip();
    z.file('backup.json', '{"è":1}');
    z.file('foto/a.jpg', byte(70_000));
    return new Blob([await z.generateAsync({ type: 'arraybuffer', compression, comment })]);
  };

  it.each([
    ['i backup fatti finora', () => conJSZip('STORE')],
    ['con un commento in fondo', () => conJSZip('STORE', 'fatto a mano, '.repeat(40))],
    ['rifatto al computer, compresso', () => conJSZip('DEFLATE')]
  ])('apre %s', async (_nome, fai) => {
    const z = await apriZip(await fai());
    expect(z.ha('foto/a.jpg')).toBe(true);
    expect(z.ha('foto/b.jpg')).toBe(false);
    expect(await z.leggi('foto/b.jpg')).toBeNull();
    expect(await z.testo('backup.json')).toBe('{"è":1}');
    expect(uguali(await z.leggi('foto/a.jpg'), byte(70_000))).toBe(true);
  });

  it('quello che non è uno zip, o è tagliato a metà, si rifiuta', async () => {
    await expect(apriZip(new Blob(['non sono uno zip']))).rejects.toThrow();
    await expect(apriZip(new Blob([]))).rejects.toThrow();
    const intero = await conJSZip('STORE');
    await expect(apriZip(intero.slice(0, intero.size / 2))).rejects.toThrow();
  });
});
