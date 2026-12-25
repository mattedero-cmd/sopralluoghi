import { useEffect, useRef, useState } from 'react';
import {
  MIRINO_CLASSICO,
  MIRINO_DEFAULT,
  type ConfigCloud,
  type Fiscale,
  type Impostazioni,
  type Mirino,
  type Unita
} from '../db/types';
import { disegnaMirino } from '../editor/mirino';
import { nomeRegime } from '../fiscale/calcolo';
import { accediCloud, disconnettiCloud } from '../cloud/supabaseBackup';
import { leggiCollegamento, salvaCollegamento } from '../cloud/medis';
import { sincronizza } from '../cloud/sincronizzazione';
import {
  leggiImpostazioni,
  salvaImpostazioni,
  statoStorage,
  type StatoStorage
} from '../db/repository';
import { esportaBackup, importaBackup, type Avanzamento } from '../db/backup';
import { naviga } from '../router';
import { CampoNumero } from '../components/CampoNumero';
import { StatoApp } from '../components/comuni';
import { mostraToast } from '../state/toast';
import { aInputDataOra, formattaByte, formattaDataOra } from '../utils/format';
import { scaricaBlob } from '../utils/share';
import { aggiornaApp } from '../utils/aggiornaApp';
import { mantieniSchermoAcceso } from '../utils/schermo';

/** cambia le impostazioni a schermo e in archivio: solo i campi che la funzione restituisce */
type Aggiorna = (modifiche: (i: Impostazioni) => Partial<Impostazioni>) => Promise<void>;

export function ImpostazioniPage() {
  const [imp, setImp] = useState<Impostazioni | null>(null);
  const [storage, setStorage] = useState<StatoStorage | null>(null);
  const [operazione, setOperazione] = useState<string | null>(null);
  /** quante volte si è ripristinato: i campi del cloud ripartono da quelli del backup */
  const [ripristini, setRipristini] = useState(0);
  const inputRestore = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void leggiImpostazioni().then(setImp);
    void statoStorage().then(setStorage);
  }, []);

  if (!imp) return <div className="app" />;

  const aggiorna: Aggiorna = (modifiche) => {
    setImp((i) => i && { ...i, ...modifiche(i) });
    return salvaImpostazioni(modifiche);
  };

  const scelta = (modifiche: Partial<Impostazioni>) => void aggiorna(() => modifiche);

  const aggiornaProf = (campo: keyof Impostazioni['professionista'], valore: string) => {
    void aggiorna((i) => ({ professionista: { ...i.professionista, [campo]: valore } }));
  };

  const backup = async () => {
    setOperazione('Preparazione backup…');
    const rilasciaSchermo = mantieniSchermoAcceso();
    try {
      const blob = await esportaBackup(setOperazione);
      const data = aInputDataOra(Date.now()).slice(0, 10);
      scaricaBlob(blob, `sopralluoghi_backup_${data}.zip`);
      mostraToast('successo', 'Backup esportato. Conservalo in un luogo sicuro.');
    } catch (e) {
      mostraToast('errore', e instanceof Error ? e.message : 'Backup non riuscito.');
    } finally {
      rilasciaSchermo();
      setOperazione(null);
    }
  };

  const ripristina = async (file: File | undefined) => {
    if (!file) return;
    if (
      !window.confirm(
        'Il ripristino unisce il contenuto del backup all’archivio attuale (gli elementi con lo stesso id vengono sovrascritti). Continuare?'
      )
    ) {
      return;
    }
    setOperazione('Ripristino in corso…');
    // a schermo spento il telefono ferma l'app, e il ripristino con lei
    const rilasciaSchermo = mantieniSchermoAcceso();
    try {
      const esito = await importaBackup(file, setOperazione);
      // le impostazioni sono quelle del backup: si restava su quelle di prima,
      // e alla prima lettera scritta tornavano sopra a quelle ripristinate
      setImp(await leggiImpostazioni());
      setRipristini((n) => n + 1);
      mostraToast(
        'successo',
        `Ripristino completato: ${esito.progetti} progetti, ${esito.foto} foto, ${esito.annotazioni} annotazioni.`
      );
      void statoStorage().then(setStorage);
    } catch (e) {
      mostraToast('errore', e instanceof Error ? e.message : 'Ripristino non riuscito.');
    } finally {
      rilasciaSchermo();
      setOperazione(null);
      if (inputRestore.current) inputRestore.current.value = '';
    }
  };

  return (
    <div className="app">
      <header className="barra">
        <button className="btn icona" aria-label="Indietro" onClick={() => naviga({ nome: 'archivio', cartellaId: null })}>
          ←
        </button>
        <h1>Impostazioni</h1>
        <StatoApp />
      </header>
      <main className="contenuto">
        <h2>Dati professionali (copertina del PDF)</h2>
        <div className="campo">
          <label>Nome e cognome</label>
          <input value={imp.professionista.nome} onChange={(e) => aggiornaProf('nome', e.target.value)} />
        </div>
        <div className="campo">
          <label>Azienda</label>
          <input value={imp.professionista.azienda} onChange={(e) => aggiornaProf('azienda', e.target.value)} />
        </div>
        <div className="campo">
          <label>Telefono</label>
          <input value={imp.professionista.telefono} onChange={(e) => aggiornaProf('telefono', e.target.value)} />
        </div>
        <div className="campo">
          <label>Email</label>
          <input value={imp.professionista.email} onChange={(e) => aggiornaProf('email', e.target.value)} />
        </div>
        <div className="campo">
          <label>Indirizzo</label>
          <input value={imp.professionista.indirizzo} onChange={(e) => aggiornaProf('indirizzo', e.target.value)} />
        </div>

        <h2>Quotatura</h2>
        <div className="campo">
          <label>Soglia di auto-aggancio / snap (pixel immagine)</label>
          <CampoNumero
            intero
            min={4}
            seVuoto="resta"
            valore={imp.sogliaSnap}
            onCambia={(v) => scelta({ sogliaSnap: Math.min(100, v) })}
          />
        </div>
        <div className="campo">
          <label>Dimensione di quote e testi sulle nuove annotazioni</label>
          <select
            value={String(imp.fattoreDimensione)}
            onChange={(e) => scelta({ fattoreDimensione: Number(e.target.value) })}
          >
            <option value="0.7">Piccola</option>
            <option value="1">Media</option>
            <option value="1.4">Grande</option>
            <option value="1.8">Molto grande</option>
          </select>
        </div>
        <div className="campo">
          <label>Unità predefinita</label>
          <select value={imp.unitaDefault} onChange={(e) => scelta({ unitaDefault: e.target.value as Unita })}>
            <option value="mm">millimetri</option>
            <option value="cm">centimetri</option>
            <option value="m">metri</option>
          </select>
        </div>
        <div className="campo">
          <label>Colore predefinito delle annotazioni</label>
          <input
            type="color"
            value={imp.stileDefault.colore}
            onChange={(e) => scelta({ stileDefault: { ...imp.stileDefault, colore: e.target.value } })}
            style={{ height: 48, padding: 4 }}
          />
        </div>

        <h2>Foto</h2>
        <div className="campo">
          <label>Risoluzione delle foto archiviate (lato massimo)</label>
          <select
            value={String(imp.fotoLatoMax)}
            onChange={(e) => scelta({ fotoLatoMax: Number(e.target.value) })}
          >
            <option value="1600">1600 px — leggera (più foto in meno spazio)</option>
            <option value="2560">2560 px — consigliata</option>
            <option value="3200">3200 px — massima (occupa più spazio)</option>
          </select>
        </div>
        <label className="fisc-check campo">
          <input
            type="checkbox"
            checked={imp.censuraVoltiAuto !== false}
            onChange={(e) => scelta({ censuraVoltiAuto: e.target.checked })}
          />
          Oscura automaticamente i volti nelle foto (privacy)
        </label>
        <span style={{ color: 'var(--testo-2)', fontSize: 13, marginTop: -4 }}>
          I volti vengono cercati sul dispositivo (nessun invio a servizi esterni) e oscurati
          nell’editor, nelle miniature, nel PDF e nelle immagini condivise. La foto originale non
          viene modificata: puoi togliere o aggiungere riquadri dall’editor, con «Volti». Nessun
          rilevamento è infallibile: controlla sempre le foto prima di consegnare un report.
        </span>
        {imp.censuraVoltiAuto !== false && (
          <>
            <label className="fisc-check campo" style={{ marginLeft: 16 }}>
              <input
                type="checkbox"
                checked={imp.censuraVoltiPermanente === true}
                onChange={(e) => scelta({ censuraVoltiPermanente: e.target.checked })}
              />
              Oscuramento definitivo già all’importazione
            </label>
            <span style={{ color: 'var(--testo-2)', fontSize: 13, marginTop: -4, marginLeft: 16 }}>
              Più severo: i volti vengono cancellati dai pixel archiviati, quindi non restano sul
              dispositivo e non finiscono in backup o sincronizzazione.{' '}
              <strong>Non è reversibile</strong> e non lascia riquadri da rivedere: se il
              rilevamento sbaglia, quella parte di foto è persa. Con l’interruttore spento puoi
              comunque rendere definitivo l’oscuramento foto per foto, dall’editor, dopo averlo
              verificato.
            </span>
          </>
        )}

        <h2>Mirino di precisione</h2>
        <p className="aiuto">
          La croce che compare nella lente quando posi un punto con il dito. Di serie prende, tratto
          per tratto, il colore complementare di ciò che attraversa: così resta leggibile su
          qualsiasi sfondo, che sia un serramento bianco o una siepe scura.
        </p>
        <SezioneMirino imp={imp} aggiorna={aggiorna} />

        <h2>Report PDF</h2>
        <div className="campo">
          <label>Colore di titoli e intestazioni</label>
          <input
            type="color"
            value={imp.pdf.colore}
            onChange={(e) => scelta({ pdf: { ...imp.pdf, colore: e.target.value } })}
            style={{ height: 48, padding: 4 }}
          />
        </div>
        <div className="campo">
          <label>Piè di pagina personalizzato (vuoto = nome azienda)</label>
          <input
            value={imp.pdf.pieDiPagina}
            onChange={(e) => scelta({ pdf: { ...imp.pdf, pieDiPagina: e.target.value } })}
            placeholder="es. P.IVA 01234567890 — www.esempio.it"
          />
        </div>
        <div className="campo">
          <label>Dati sotto ogni foto</label>
          <span className="segmenti" role="group">
            <button
              className={imp.pdf.mostraDataScatto ? 'attivo' : ''}
              onClick={() => scelta({ pdf: { ...imp.pdf, mostraDataScatto: !imp.pdf.mostraDataScatto } })}
            >
              📅 Data scatto
            </button>
            <button
              className={imp.pdf.mostraGeotag ? 'attivo' : ''}
              onClick={() => scelta({ pdf: { ...imp.pdf, mostraGeotag: !imp.pdf.mostraGeotag } })}
            >
              📍 Geotag
            </button>
          </span>
        </div>

        <h2>Regime fiscale e preventivi</h2>
        <SezioneFiscale imp={imp} aggiorna={aggiorna} />

        <h2>Backup e sicurezza dei dati</h2>
        <p style={{ color: 'var(--testo-2)' }}>
          Il backup locale contiene tutto l'archivio (progetti, foto originali e annotazioni) in un
          unico file. Esegui backup regolari e conservali fuori dal dispositivo.
        </p>
        <div className="riga-pulsanti">
          <button className="btn primario" disabled={operazione !== null} onClick={() => void backup()}>
            ⬇️ Esporta backup
          </button>
          <button className="btn" disabled={operazione !== null} onClick={() => inputRestore.current?.click()}>
            ⬆️ Ripristina da file
          </button>
        </div>
        <input
          ref={inputRestore}
          type="file"
          accept=".zip,application/zip"
          className="file-nascosto"
          onChange={(e) => void ripristina(e.target.files?.[0])}
        />
        {operazione && <p style={{ color: 'var(--testo-2)', marginTop: 10 }}>{operazione}</p>}

        <h2>Backup cloud (Supabase)</h2>
        <SezioneCloud
          key={ripristini}
          imp={imp}
          aggiorna={aggiorna}
          ricaricaImpostazioni={() => void leggiImpostazioni().then(setImp)}
        />

        <h2>Collegamento con Medis</h2>
        <SezioneMedis />

        <h2>Spazio di archiviazione</h2>
        {storage ? (
          <p style={{ color: storage.percentuale > 80 ? 'var(--pericolo)' : 'var(--testo-2)' }}>
            In uso: {formattaByte(storage.usatoByte)} di {formattaByte(storage.quotaByte)} (
            {storage.percentuale.toFixed(1)}%).{' '}
            {storage.persistente
              ? 'Archiviazione persistente attiva: il browser non eliminerà i dati automaticamente.'
              : 'Archiviazione persistente NON garantita dal browser: esegui backup frequenti.'}
          </p>
        ) : (
          <p style={{ color: 'var(--testo-2)' }}>Informazioni sullo spazio non disponibili.</p>
        )}

        <h2>Versione dell’app</h2>
        <p style={{ color: 'var(--testo-2)' }}>
          {__VERSIONE__ ? (
            <>
              Versione <strong>{__VERSIONE__}</strong> ·{' '}
            </>
          ) : null}
          Build <strong>{__BUILD__}</strong> (UTC). È la data della versione che sta girando su
          questo dispositivo: se non corrisponde all’ultima pubblicata, l’app installata sta
          ancora servendo la copia che ha in cache.
        </p>
        <div className="riga-pulsanti">
          <button
            className="btn primario"
            disabled={operazione !== null}
            onClick={() => {
              setOperazione('Aggiornamento in corso…');
              void aggiornaApp().then((ok) => {
                if (ok) return; // la pagina si sta già ricaricando
                setOperazione(null);
                mostraToast(
                  'errore',
                  'Senza rete l’app non si può riscaricare: resta quella che hai, che funziona. Riprova quando torna la linea.'
                );
              });
            }}
          >
            🔄 Aggiorna all’ultima versione
          </button>
        </div>
        <p style={{ color: 'var(--testo-2)', fontSize: 13, marginTop: 8 }}>
          Butta la copia in cache e ricarica dalla rete. <strong>I lavori non si toccano</strong>:
          progetti, foto e piani di taglio stanno nel database del dispositivo, non nella cache.
          Serve la rete attiva.
        </p>

        <p style={{ color: 'var(--testo-2)', fontSize: 13, marginTop: 30 }}>
          Sopralluoghi — applicazione offline-first. I dati restano sul dispositivo; il backup su
          file e il backup cloud sono le copie di sicurezza esterne.
        </p>
      </main>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Backup cloud: stato sempre visibile, accesso, backup e ripristino.
// Offline-first: il cloud è solo una copia di sicurezza, mai un requisito.
// ---------------------------------------------------------------------------

function SezioneCloud({
  imp,
  aggiorna,
  ricaricaImpostazioni
}: {
  imp: Impostazioni;
  aggiorna: Aggiorna;
  ricaricaImpostazioni: () => void;
}) {
  const cloud = imp.cloud ?? null;
  const [url, setUrl] = useState(cloud?.url ?? '');
  const [anonKey, setAnonKey] = useState(cloud?.anonKey ?? '');
  const [email, setEmail] = useState(cloud?.email ?? '');
  const [password, setPassword] = useState('');
  const [operazione, setOperazione] = useState<string | null>(null);
  const [progresso, setProgresso] = useState<number | null>(null);

  const connesso = Boolean(cloud?.refreshToken);

  // aggiorna testo e barra di avanzamento delle operazioni cloud
  const riporta: Avanzamento = (msg, fr) => {
    setOperazione(msg);
    setProgresso(fr ?? null);
  };

  const salvaConfig = () => {
    const campi = { url: url.trim(), anonKey: anonKey.trim(), email: email.trim() };
    const mai: ConfigCloud = { ...campi, refreshToken: null, userId: null, ultimoBackup: null, ultimaSync: null };
    return aggiorna((i) => ({ cloud: { ...mai, ...i.cloud, ...campi } }));
  };

  const sincronizzaOra = async () => {
    setOperazione('Sincronizzazione in corso…');
    setProgresso(0);
    try {
      const r = await sincronizza(riporta);
      mostraToast(
        'successo',
        `Sincronizzazione completata. Scaricate ${r.scaricate} foto, caricate ${r.caricate}. ` +
          `In archivio: ${r.progetti} progetti, ${r.fotoCloud} foto sul cloud.`
      );
      ricaricaImpostazioni();
    } catch (e) {
      mostraToast('errore', e instanceof Error ? e.message : 'Sincronizzazione non riuscita.');
    } finally {
      setOperazione(null);
      setProgresso(null);
    }
  };

  const accedi = async () => {
    setOperazione('Accesso al cloud…');
    try {
      // prima si aspetta che la chiave appena scritta sia in archivio: se no
      // partiva quella di prima, e il primo tentativo falliva
      await salvaConfig();
      await accediCloud(email.trim(), password);
      setPassword('');
      mostraToast('successo', 'Accesso al cloud riuscito.');
      ricaricaImpostazioni();
    } catch (e) {
      mostraToast('errore', e instanceof Error ? e.message : 'Accesso non riuscito.');
    } finally {
      setOperazione(null);
    }
  };

  return (
    <>
      <p style={{ color: 'var(--testo-2)' }}>
        Sincronizzazione tra i tuoi dispositivi su un progetto Supabase gratuito. Setup una tantum:
        crea il progetto su supabase.com, un utente (Authentication), un bucket privato chiamato
        «backup» con le policy per gli utenti autenticati, poi incolla qui URL e chiave anon. Usa lo
        stesso account su ogni dispositivo per sincronizzare.
      </p>
      <div className="campo">
        <label>URL del progetto (https://xxx.supabase.co)</label>
        <input value={url} onChange={(e) => setUrl(e.target.value)} onBlur={() => void salvaConfig()} inputMode="url" />
      </div>
      <div className="campo">
        <label>Chiave anon (public)</label>
        <input value={anonKey} onChange={(e) => setAnonKey(e.target.value)} onBlur={() => void salvaConfig()} />
      </div>
      {!connesso ? (
        <>
          <div className="campo">
            <label>Email</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="campo">
            <label>Password</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <div className="riga-pulsanti">
            <button
              className="btn primario"
              disabled={operazione !== null || !url.trim() || !anonKey.trim() || !email.trim() || !password}
              onClick={() => void accedi()}
            >
              🔐 Accedi al cloud
            </button>
          </div>
        </>
      ) : (
        <>
          <p style={{ fontWeight: 700 }}>
            ✅ Connesso come {cloud?.email}.{' '}
            <span style={{ color: 'var(--testo-2)', fontWeight: 400 }}>
              {cloud?.ultimaSync
                ? `Ultima sincronizzazione: ${formattaDataOra(cloud.ultimaSync)}.`
                : 'Mai sincronizzato.'}
            </span>
          </p>
          <p className="sotto" style={{ color: 'var(--testo-2)', marginTop: -4 }}>
            La sincronizzazione è incrementale: carica solo le foto nuove e scarica quelle che
            mancano su questo dispositivo. Si avvia con «Sincronizza adesso» e dal promemoria di
            fine sessione; usa lo stesso account su tutti i dispositivi.
          </p>
          <div className="riga-pulsanti">
            <button className="btn primario" disabled={operazione !== null} onClick={() => void sincronizzaOra()}>
              🔄 Sincronizza adesso
            </button>
            <button
              className="btn"
              disabled={operazione !== null}
              onClick={() => {
                void disconnettiCloud().then(ricaricaImpostazioni);
              }}
            >
              Disconnetti
            </button>
          </div>
        </>
      )}
      {operazione && (
        <div style={{ marginTop: 10 }}>
          <p style={{ color: 'var(--testo-2)', margin: '0 0 6px' }}>
            {operazione}
            {progresso != null ? ` ${Math.round(progresso * 100)}%` : ''}
          </p>
          {progresso != null && (
            <div className="barra-avanzamento">
              <div className="riempimento" style={{ width: `${Math.round(progresso * 100)}%` }} />
            </div>
          )}
        </div>
      )}
    </>
  );
}

function SezioneFiscale({ imp, aggiorna }: { imp: Impostazioni; aggiorna: Aggiorna }) {
  const f = imp.fiscale;
  const set = (m: Partial<Fiscale>) =>
    void aggiorna((i) => ({ fiscale: { ...i.fiscale, ...m }, ivaDefault: m.ivaDefault ?? i.ivaDefault }));
  const conIva = f.regime !== 'forfettario';
  return (
    <>
      <div className="campo">
        <label>Regime fiscale</label>
        <span className="segmenti" role="group">
          {(['forfettario', 'semplificato', 'ordinario'] as const).map((r) => (
            <button key={r} className={f.regime === r ? 'attivo' : ''} onClick={() => set({ regime: r })}>
              {nomeRegime(r)}
            </button>
          ))}
        </span>
        <p className="aiuto">Determina la struttura del preventivo e del PDF (con o senza IVA, ritenuta, ecc.).</p>
      </div>

      {conIva && (
        <>
          <div className="campo">
            <label>IVA predefinita (%)</label>
            <CampoNumero
              valore={f.ivaDefault}
              onCambia={(v) => set({ ivaDefault: Math.min(100, v) })}
            />
          </div>
          <div className="campo">
            <label style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <input
                type="checkbox"
                checked={f.ritenutaAttiva}
                onChange={() => set({ ritenutaAttiva: !f.ritenutaAttiva })}
              />
              Ritenuta d’acconto attiva di default
            </label>
            <CampoNumero
              valore={f.ritenutaPercento}
              onCambia={(v) => set({ ritenutaPercento: Math.min(100, v) })}
              style={{ width: 120 }}
            />
            <span className="aiuto">Percentuale ritenuta (es. 20%).</span>
          </div>
          <div className="campo">
            <label style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <input type="checkbox" checked={f.cassaAttiva} onChange={() => set({ cassaAttiva: !f.cassaAttiva })} />
              Cassa previdenziale / rivalsa attiva di default
            </label>
            <CampoNumero
              valore={f.cassaPercento}
              onCambia={(v) => set({ cassaPercento: Math.min(100, v) })}
              style={{ width: 120 }}
            />
            <span className="aiuto">Percentuale cassa/contributo (es. 4%); di norma concorre alla base IVA.</span>
          </div>
        </>
      )}

      <div className="campo">
        <label>Marca da bollo</label>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <CampoNumero
            valore={f.bolloImporto}
            onCambia={(v) => set({ bolloImporto: v })}
            style={{ width: 110 }}
            etichetta="Importo bollo in euro"
          />
          <span className="aiuto">€ importo</span>
          <CampoNumero
            valore={f.bolloSoglia}
            onCambia={(v) => set({ bolloSoglia: v })}
            style={{ width: 120 }}
            etichetta="Soglia bollo in euro"
          />
          <span className="aiuto">€ soglia</span>
        </div>
        <p className="aiuto">Suggerita oltre la soglia sui documenti senza IVA (di norma € 77,47 → € 2,00).</p>
      </div>

      {f.regime === 'forfettario' && (
        <>
          <div className="campo">
            <label>Coefficiente di redditività (%)</label>
            <CampoNumero
              valore={f.coefficienteForfettario}
              onCambia={(v) => set({ coefficienteForfettario: Math.min(100, v) })}
              style={{ width: 120 }}
            />
            <p className="aiuto">Collegato al codice ATECO/attività; uso indicativo nel preventivo.</p>
          </div>
          <div className="campo">
            <label>Dicitura fiscale forfettario (stampata nel PDF)</label>
            <textarea
              value={f.dicituraForfettario}
              rows={3}
              onChange={(e) => set({ dicituraForfettario: e.target.value })}
            />
          </div>
        </>
      )}
    </>
  );
}


// ---------------------------------------------------------------------------
// Mirino della lente di precisione
// ---------------------------------------------------------------------------

function SezioneMirino({
  imp,
  aggiorna
}: {
  imp: Impostazioni;
  aggiorna: Aggiorna;
}) {
  const m: Mirino = { ...MIRINO_DEFAULT, ...imp.mirino };
  const set = (mod: Partial<Mirino>) =>
    void aggiorna((i) => ({ mirino: { ...MIRINO_DEFAULT, ...i.mirino, ...mod } }));

  return (
    <>
      <AnteprimaMirino mirino={m} />

      <div className="campo">
        <label>Colore del filetto</label>
        <select value={m.colore} onChange={(e) => set({ colore: e.target.value as Mirino['colore'] })}>
          <option value="complementare">Complementare a ciò che attraversa (consigliato)</option>
          <option value="bianco">Bianco</option>
          <option value="nero">Nero</option>
          <option value="giallo">Giallo</option>
          <option value="magenta">Magenta</option>
          <option value="verde">Verde</option>
        </select>
      </div>

      <div className="campo">
        <label>Spessore del filetto: {m.spessore.toFixed(1)} px</label>
        <input
          type="range"
          min={1}
          max={6}
          step={0.5}
          value={m.spessore}
          onChange={(e) => set({ spessore: Number(e.target.value) })}
        />
      </div>

      <div className="campo">
        <label>Vuoto al centro: {m.vuoto === 0 ? 'nessuno (croce continua)' : `${m.vuoto} px`}</label>
        <input
          type="range"
          min={0}
          max={20}
          step={1}
          value={m.vuoto}
          onChange={(e) => set({ vuoto: Number(e.target.value) })}
        />
        <p className="aiuto">
          A zero i due filetti si incrociano: il punto è esattamente dove si toccano, ed è la
          posizione più precisa da leggere.
        </p>
      </div>

      <label className="fisc-check campo">
        <input type="checkbox" checked={m.cerchio} onChange={(e) => set({ cerchio: e.target.checked })} />
        Cerchietto al centro
      </label>

      {m.colore !== 'complementare' && (
        <label className="fisc-check campo">
          <input type="checkbox" checked={m.alone} onChange={(e) => set({ alone: e.target.checked })} />
          Alone scuro dietro il filetto
        </label>
      )}

      <div className="campo">
        <label>Dimensione della lente</label>
        <select value={String(m.lato)} onChange={(e) => set({ lato: Number(e.target.value) })}>
          <option value="120">120 px — discreta</option>
          <option value="150">150 px — consigliata</option>
          <option value="190">190 px — grande</option>
          <option value="230">230 px — molto grande</option>
        </select>
      </div>

      <div className="campo">
        <label>Ingrandimento della lente</label>
        <select
          value={String(m.ingrandimento)}
          onChange={(e) => set({ ingrandimento: Number(e.target.value) })}
        >
          <option value="2">2× la vista</option>
          <option value="3">3× la vista — consigliato</option>
          <option value="4">4× la vista</option>
          <option value="5">5× la vista</option>
        </select>
        <p className="aiuto">Comunque mai oltre 6× l’immagine, per non ingrandire la sgranatura.</p>
      </div>

      <div className="campo" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="btn" onClick={() => set(MIRINO_DEFAULT)}>
          Ripristina il predefinito
        </button>
        <button className="btn" onClick={() => set(MIRINO_CLASSICO)}>
          Torna al mirino classico
        </button>
      </div>
      <p className="aiuto">
        «Classico» è il mirino delle versioni precedenti: filetto bianco con alone, vuoto e
        cerchietto al centro.
      </p>
    </>
  );
}

/** Lato del riquadro di prova, in px CSS. */
const LATO_PROVA = 220;

/**
 * Prova del mirino su una striscia di colori: bianco, grigio medio, nero e
 * tinte sature. È il caso peggiore per un filetto a colore fisso, e mostra a
 * colpo d'occhio cosa fa il complementare.
 */
function AnteprimaMirino({ mirino }: { mirino: Mirino }) {
  const rif = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = rif.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const lato = Math.round(LATO_PROVA * dpr);
    canvas.width = lato;
    canvas.height = lato;
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // fondo a bande verticali + una fascia orizzontale, per incrociare
    // tutti i casi difficili con entrambi i bracci
    const bande = ['#ffffff', '#808080', '#000000', '#c8102e', '#0a7d2b', '#1a4f8b'];
    const w = lato / bande.length;
    bande.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(i * w, 0, Math.ceil(w), lato);
    });
    const grad = ctx.createLinearGradient(0, 0, lato, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0.85)');
    grad.addColorStop(0.5, 'rgba(128,128,128,0.85)');
    grad.addColorStop(1, 'rgba(255,255,255,0.85)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, lato * 0.38, lato, lato * 0.24);

    disegnaMirino(ctx, lato, mirino, dpr, false);
  }, [mirino]);

  return (
    <div className="campo">
      <label>Prova</label>
      <canvas
        ref={rif}
        style={{
          width: LATO_PROVA,
          height: LATO_PROVA,
          maxWidth: '100%',
          borderRadius: 12,
          border: '1px solid var(--bordo)'
        }}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Collegamento con Medis: indirizzo e chiave copiati da Medis («Pellicole solari» → «Collegamento
// con l'app Sopralluoghi»). Restano solo su questo dispositivo, fuori dai backup.
// ---------------------------------------------------------------------------

function SezioneMedis() {
  const iniziale = leggiCollegamento();
  const [indirizzo, setIndirizzo] = useState(iniziale?.indirizzo ?? '');
  const [chiave, setChiave] = useState('');
  const [attivo, setAttivo] = useState(!!iniziale);
  const salva = () => {
    try {
      salvaCollegamento({ indirizzo, chiave });
      setAttivo(true);
      setChiave('');
      mostraToast('successo', 'Collegamento con Medis salvato.');
    } catch (e) {
      mostraToast('errore', e instanceof Error ? e.message : 'Collegamento non salvato.');
    }
  };
  return (
    <>
      <p style={{ color: 'var(--testo-2)', marginBottom: 8 }}>
        Con il collegamento, nel sopralluogo compare «Manda a Medis»: manda le misure dei vetri
        con la loro esposizione e il nesting al progetto pellicole di Medis. Indirizzo e chiave si
        copiano da Medis, in «Pellicole solari» → «Collegamento con l’app Sopralluoghi». Restano
        solo su questo dispositivo, fuori dai backup.
      </p>
      <p style={{ marginBottom: 8 }}>{attivo ? '✅ Collegamento attivo.' : 'Nessun collegamento.'}</p>
      <div className="campo">
        <label>Indirizzo di Medis</label>
        <input
          value={indirizzo}
          placeholder="https://…/api/integrazioni/sopralluoghi"
          onChange={(e) => setIndirizzo(e.target.value)}
          inputMode="url"
          autoCapitalize="off"
        />
      </div>
      <div className="campo">
        <label>Chiave{attivo ? ' (per cambiarla incolla quella nuova)' : ''}</label>
        <input
          value={chiave}
          placeholder={attivo ? '•••••• salvata' : 'sop_…'}
          onChange={(e) => setChiave(e.target.value)}
          autoCapitalize="off"
          autoComplete="off"
        />
      </div>
      <div className="riga-pulsanti">
        <button className="btn primario" disabled={!indirizzo.trim() || !chiave.trim()} onClick={salva}>
          Salva il collegamento
        </button>
        {attivo && (
          <button
            className="btn"
            onClick={() => {
              salvaCollegamento(null);
              setAttivo(false);
              mostraToast('successo', 'Collegamento con Medis tolto da questo dispositivo.');
            }}
          >
            Togli
          </button>
        )}
      </div>
    </>
  );
}
