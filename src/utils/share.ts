import { mostraToast } from '../state/toast';
import { createStore } from '../state/store';

export function scaricaBlob(blob: Blob, nomeFile: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nomeFile;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Il telefono chiede prima «vuoi scaricare?», e il file lo legge dopo: con
  // mezzo minuto, chi rispondeva con calma non trovava più niente da scaricare
  setTimeout(() => URL.revokeObjectURL(url), 10 * 60_000);
}

/** Un file pronto che per partire aspetta un tocco (vedi `CondivisionePronta`) */
export const condivisioneInAttesa = createStore<{ file: File; titolo: string } | null>(null);

/**
 * Condivisione tramite Web Share API (verso Foto, email, messaggistica…)
 * con fallback affidabile al download. Una PWA non può scrivere
 * direttamente nella galleria di sistema: questi sono i due canali sicuri.
 *
 * Il telefono apre la condivisione solo se un dito l'ha appena chiesta. Un PDF
 * con molte foto ci mette di più, e quando era pronto il tocco era già vecchio:
 * la condivisione veniva rifiutata e il file scaricato, senza dire perché.
 * Adesso in quel caso si chiede un altro tocco.
 */
export async function condividiOScarica(blob: Blob, nomeFile: string, titolo: string): Promise<void> {
  const file = new File([blob], nomeFile, { type: blob.type });
  await manda(file, titolo, () => condivisioneInAttesa.set({ file, titolo }));
}

/** Il tocco che mancava: si riprova, e se il telefono rifiuta ancora si scarica */
export async function condividiAdesso({ file, titolo }: { file: File; titolo: string }): Promise<void> {
  await manda(file, titolo, () => scaricaEDillo(file));
}

async function manda(file: File, titolo: string, seServeUnTocco: () => void): Promise<void> {
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: titolo });
      return;
    } catch (err) {
      const nome = err instanceof Error ? err.name : '';
      // L'utente ha annullato: nessun errore da segnalare
      if (nome === 'AbortError') return;
      if (nome === 'NotAllowedError') return seServeUnTocco();
      // Condivisione fallita: si ripiega sul download
    }
  }
  scaricaEDillo(file);
}

export function scaricaEDillo(file: File): void {
  scaricaBlob(file, file.name);
  mostraToast('info', `File scaricato: ${file.name}`);
}

/** Nome file sicuro a partire da un titolo libero */
export function nomeFileSicuro(titolo: string, estensione: string): string {
  const base = titolo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9 _-]/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .slice(0, 60);
  return `${base || 'sopralluogo'}.${estensione}`;
}
