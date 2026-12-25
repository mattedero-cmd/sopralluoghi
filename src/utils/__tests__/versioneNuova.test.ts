import { describe, expect, it } from 'vitest';
import { siPuoRicaricare, type StatoPagina } from '../versioneNuova';

/**
 * LA VERSIONE NUOVA NON DEVE PORTARSI VIA QUELLO CHE SI STA SCRIVENDO.
 */
const quieta: StatoPagina = { toccata: false, inArchivio: true, finestre: 0, staSalvando: false };

describe('quando si può ricaricare per una versione nuova', () => {
  it('subito, se dall’apertura nessuno ha toccato niente — anche su una foto', () => {
    expect(siPuoRicaricare(quieta)).toBe(true);
    expect(siPuoRicaricare({ ...quieta, inArchivio: false })).toBe(true);
  });

  it('mai con una finestra aperta: preset, porta, misura', () => {
    expect(siPuoRicaricare({ ...quieta, finestre: 1 })).toBe(false);
    expect(siPuoRicaricare({ ...quieta, toccata: true, finestre: 1 })).toBe(false);
  });

  it('mai mentre si sta salvando', () => {
    expect(siPuoRicaricare({ ...quieta, staSalvando: true })).toBe(false);
  });

  it('dopo che si è cominciato a lavorare, solo dall’archivio', () => {
    expect(siPuoRicaricare({ ...quieta, toccata: true })).toBe(true);
    expect(siPuoRicaricare({ ...quieta, toccata: true, inArchivio: false })).toBe(false);
  });
});
