import { afterEach, describe, expect, it, vi } from 'vitest';
import { aggiornaApp, appRaggiungibile, svuotaCacheApp } from '../aggiornaApp';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('svuotaCacheApp', () => {
  it('toglie i service worker e svuota tutte le cache degli asset', async () => {
    const disiscrivi = vi.fn().mockResolvedValue(true);
    const eliminaCache = vi.fn().mockResolvedValue(true);
    vi.stubGlobal('navigator', {
      serviceWorker: { getRegistrations: async () => [{ unregister: disiscrivi }] }
    });
    vi.stubGlobal('caches', {
      keys: async () => ['app-shell', 'workbox-precache'],
      delete: eliminaCache
    });

    await svuotaCacheApp();

    expect(disiscrivi).toHaveBeenCalledTimes(1);
    expect(eliminaCache).toHaveBeenCalledTimes(2);
    expect(eliminaCache).toHaveBeenCalledWith('workbox-precache');
  });

  it('un browser che non ha niente da svuotare non è un errore', async () => {
    vi.stubGlobal('navigator', {});
    vi.stubGlobal('caches', undefined);
    await expect(svuotaCacheApp()).resolves.toBeUndefined();
  });

  it('una cache che rifiuta di farsi leggere non blocca l’aggiornamento', async () => {
    vi.stubGlobal('navigator', {
      serviceWorker: {
        getRegistrations: async () => {
          throw new Error('non disponibile');
        }
      }
    });
    vi.stubGlobal('caches', {
      keys: async () => {
        throw new Error('modalità privata');
      }
    });
    await expect(svuotaCacheApp()).resolves.toBeUndefined();
  });
});

describe('aggiornaApp senza rete', () => {
  const conCache = () => {
    const disiscrivi = vi.fn().mockResolvedValue(true);
    const eliminaCache = vi.fn().mockResolvedValue(true);
    vi.stubGlobal('navigator', { serviceWorker: { getRegistrations: async () => [{ unregister: disiscrivi }] } });
    vi.stubGlobal('caches', { keys: async () => ['workbox-precache'], delete: eliminaCache });
    return { disiscrivi, eliminaCache };
  };

  it('non butta via la copia dell’app: senza rete non se ne potrebbe scaricare un’altra', async () => {
    const c = conCache();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Load failed')));
    await expect(aggiornaApp()).resolves.toBe(false);
    expect(c.disiscrivi).not.toHaveBeenCalled();
    expect(c.eliminaCache).not.toHaveBeenCalled();
  });

  it('nemmeno dietro la pagina di accesso di un Wi-Fi, che risponde ma non è l’app', async () => {
    const c = conCache();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>Accetta le condizioni</html>')));
    await expect(aggiornaApp()).resolves.toBe(false);
    expect(c.eliminaCache).not.toHaveBeenCalled();
  });

  it('con la rete svuota e ricarica', async () => {
    const c = conCache();
    const replace = vi.fn();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<div id="root"></div>')));
    vi.stubGlobal('window', { location: { href: 'https://app.test/#/impostazioni', replace } });
    await expect(aggiornaApp()).resolves.toBe(true);
    expect(c.eliminaCache).toHaveBeenCalledWith('workbox-precache');
    expect(replace).toHaveBeenCalledTimes(1);
  });

  it('una rete che non risponde mai conta come assente', async () => {
    vi.stubGlobal('fetch', (_u: string, o: RequestInit) =>
      new Promise((_ok, no) => o.signal!.addEventListener('abort', () => no(new Error('scaduta'))))
    );
    await expect(appRaggiungibile(20)).resolves.toBe(false);
  });
});
