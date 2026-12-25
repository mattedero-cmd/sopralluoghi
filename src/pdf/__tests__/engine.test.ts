import { expect, it, vi } from 'vitest';
import { creaBlobPdf } from '../engine';

it('il PDF esce intero, e un’immagine che non c’è è un errore, non un’attesa senza fine', async () => {
  const pdf = await creaBlobPdf({ content: ['Distinta di taglio', { text: 'Vetro 1', bold: true }] });
  const testo = await pdf.text();
  expect(pdf.type).toBe('application/pdf');
  expect(testo.slice(0, 5)).toBe('%PDF-');
  expect(testo.trimEnd().slice(-5)).toBe('%%EOF');
  // quando finisce la memoria per le immagini la tela dà «data:,»
  const muto = vi.spyOn(console, 'error').mockImplementation(() => {});
  await expect(creaBlobPdf({ content: [{ image: 'data:,', width: 100 }] })).rejects.toThrow('Il PDF non è riuscito');
  muto.mockRestore();
});
