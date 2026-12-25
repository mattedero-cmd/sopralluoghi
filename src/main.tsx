import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import { inizializzaStorage } from './db/repository';
import { mostraToast } from './state/toast';
import { saveStatusStore } from './state/saveStatus';
import { analizzaHash } from './router';
import { seguiVersioneNuova } from './utils/versioneNuova';
import './styles.css';

// Service worker: app shell in cache, funzionamento 100% offline.
// La versione nuova si scarica e si attiva da sola, ma solo quando non c'è
// niente a metà (utils/versioneNuova): i dati vivono in IndexedDB e il refresh
// non li tocca, quello che si sta ancora scrivendo in una finestra sì.
const versionePronta = seguiVersioneNuova({
  attiva: () => void attivaVersione(true),
  inArchivio: () => analizzaHash(window.location.hash).nome === 'archivio',
  staSalvando: () => saveStatusStore.get() !== 'salvato',
  onAttesa: () =>
    mostraToast('info', 'C’è una versione nuova dell’app: si attiva da sola appena torni all’archivio, o alla prossima apertura.', 6000)
});
const attivaVersione = registerSW({
  immediate: true,
  onNeedRefresh: versionePronta,
  onOfflineReady() {
    mostraToast('successo', 'App pronta per l’uso offline.');
  }
});

void inizializzaStorage();

/**
 * Se un modulo caricato "su richiesta" (es. il motore PDF) non si trova,
 * di solito è perché l'app è stata aggiornata e il service worker ha
 * sostituito gli asset con nuovi hash: gli URL vecchi non esistono più.
 * Invece di mostrare "Importing a module script failed", si ricarica una
 * volta sola per prendere la versione nuova.
 */
window.addEventListener('vite:preloadError', (e) => {
  e.preventDefault();
  const ora = Date.now();
  const ultimo = Number(sessionStorage.getItem('ricaricaChunk') || 0);
  if (ora - ultimo < 15000) return; // già ricaricato di recente: evita il loop
  sessionStorage.setItem('ricaricaChunk', String(ora));
  window.location.reload();
});

// Nessun errore silenzioso: anche gli imprevisti non gestiti vengono mostrati
window.addEventListener('unhandledrejection', (e) => {
  console.error(e.reason);
  mostraToast('errore', 'Errore imprevisto. Se il problema persiste, esegui un backup e ricarica.');
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
