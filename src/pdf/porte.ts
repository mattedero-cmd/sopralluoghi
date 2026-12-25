/**
 * Le PORTE nei PDF, come documento da consegnare a chi taglia e a chi monta:
 *
 * 1. elenco delle porte (quante, come si tagliano, quale gruppo di istruzioni);
 * 2. bobine delle porte a strisce DISEGNATE come nell'app, poi i rotoli che ne
 *    escono e i pezzi previsti su ogni rotolo;
 * 3. per ogni gruppo di porte con la stessa costruzione, le istruzioni di
 *    montaggio una volta sola, seguite dall'elenco dei pezzi di OGNI porta.
 */

import type { Content, TableCell } from 'pdfmake/interfaces';
import { formattaNumero } from '../utils/format';
import type { RiepilogoStrisce } from '../utils/portePiano';
import type { MontaggioPorta, PorteDelReport } from '../utils/porteDocumento';
import { LEGENDA_SIGLE, siglaDaNome, siglaPezzo } from '../utils/sigle';

/** Legenda delle sigle da scrivere sui pezzi (PA-E-MDX-CF). */
export function legendaSigle(): Content {
  return {
    stack: [
      {
        text: [
          { text: 'LEGENDA SIGLE', bold: true, color: VERDE, characterSpacing: 0.6 },
          { text: '   esempio: ', color: '#56636d' },
          { text: 'PA-E-MDX-CF', bold: true },
          { text: ' = porta A, lato esterno, montante destro, coprifilo', color: '#56636d' }
        ],
        fontSize: 9.5,
        margin: [0, 0, 0, 4]
      },
      {
        table: {
          widths: [62, '*', 62, '*'],
          body: (() => {
            const righe: TableCell[][] = [];
            for (let i = 0; i < LEGENDA_SIGLE.length; i += 2) {
              const [a, b] = [LEGENDA_SIGLE[i], LEGENDA_SIGLE[i + 1]];
              righe.push([
                { text: a[0], bold: true, fontSize: 9.5 },
                { text: a[1], fontSize: 9 },
                { text: b?.[0] ?? '', bold: true, fontSize: 9.5 },
                { text: b?.[1] ?? '', fontSize: 9 }
              ]);
            }
            return righe;
          })()
        },
        layout: 'noBorders'
      }
    ],
    fillColor: '#f2f5f7',
    margin: [0, 0, 0, 10]
  } as Content;
}

const mm = (v: number) => formattaNumero(Math.round(v * 10) / 10);
const VERDE = '#087b70';
const VERDE_CHIARO = '#dcefeb';
const GIALLO = '#c98a00';
const GIALLO_CHIARO = '#fff1cf';
const GRIGIO_BARRA = '#e6eaed';
const INCHIOSTRO = '#27333b';

function th(testo: string, allineamento: 'left' | 'center' | 'right' = 'left'): TableCell {
  return { text: testo, style: 'th', alignment: allineamento };
}
function td(testo: string, extra: Record<string, unknown> = {}): TableCell {
  return { text: testo, style: 'td', ...extra } as TableCell;
}

function tabella(
  intestazione: TableCell[],
  righe: TableCell[][],
  larghezze: (string | number)[],
  margine: [number, number, number, number] = [0, 4, 0, 12]
): Content {
  return {
    table: { headerRows: 1, widths: larghezze, body: [intestazione, ...righe], dontBreakRows: true },
    layout: {
      hLineWidth: (i: number) => (i === 1 ? 1 : 0.5),
      vLineWidth: () => 0,
      hLineColor: () => '#c9d2d8',
      paddingTop: () => 4,
      paddingBottom: () => 4
    },
    margin: margine
  } as Content;
}

/** Tre numeri in grande: quello che serve per preparare il materiale. */
function riquadriChiave(voci: Array<[string, string]>): Content {
  return {
    table: {
      widths: voci.map(() => '*'),
      body: [
        voci.map(([etichetta, valore]) => ({
          stack: [
            { text: etichetta.toUpperCase(), fontSize: 8, color: '#56636d', characterSpacing: 0.5 },
            { text: valore, fontSize: 20, bold: true, color: INCHIOSTRO, margin: [0, 2, 0, 0] }
          ],
          fillColor: '#f2f5f7',
          margin: [8, 6, 8, 6]
        }))
      ]
    },
    layout: {
      hLineWidth: () => 0,
      vLineWidth: (i: number) => (i > 0 && i < voci.length ? 6 : 0),
      vLineColor: () => '#ffffff'
    },
    margin: [0, 4, 0, 12]
  } as Content;
}

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/**
 * Una bobina come nell'app: la barra della larghezza intera, le strisce in
 * proporzione con la loro misura, le scorte in giallo, l'avanzo in grigio.
 */
function svgBobina(larghezzaBobina: number, strisce: RiepilogoStrisce['tagli'][number]['strisce']): string {
  const W = 515;
  const H = 74;
  const y0 = 18;
  const h = 40;
  const k = W / larghezzaBobina;
  const parti: string[] = [];
  // quota della bobina intera
  parti.push(
    `<line x1="0.5" y1="9" x2="${W - 0.5}" y2="9" stroke="#56636d" stroke-width="0.7"/>`,
    `<line x1="0.5" y1="5" x2="0.5" y2="13" stroke="#56636d" stroke-width="0.7"/>`,
    `<line x1="${W - 0.5}" y1="5" x2="${W - 0.5}" y2="13" stroke="#56636d" stroke-width="0.7"/>`,
    `<rect x="${W / 2 - 34}" y="3" width="68" height="11" fill="#ffffff"/>`,
    `<text x="${W / 2}" y="12" font-size="9" text-anchor="middle" fill="#56636d">${mm(larghezzaBobina)} mm</text>`
  );
  let x = 0;
  const segmento = (w: number, riempi: string, bordo: string, testo: string, sotto: string, colore: string) => {
    const larg = w * k;
    parti.push(
      `<rect x="${x + 0.4}" y="${y0}" width="${Math.max(0.5, larg - 0.8)}" height="${h}" fill="${riempi}" stroke="${bordo}" stroke-width="0.8"/>`
    );
    const cx = x + larg / 2;
    if (larg >= testo.length * 5.4 + 4) {
      parti.push(
        `<text x="${cx}" y="${y0 + h / 2 + 4}" font-size="10" font-weight="bold" text-anchor="middle" fill="${colore}">${esc(testo)}</text>`
      );
    } else {
      // striscia stretta: la misura in verticale
      parti.push(
        `<text x="${cx + 3.2}" y="${y0 + h / 2}" font-size="8.5" font-weight="bold" text-anchor="middle" fill="${colore}" transform="rotate(-90 ${cx + 3.2} ${y0 + h / 2})">${esc(testo)}</text>`
      );
    }
    if (sotto) {
      parti.push(
        `<text x="${cx}" y="${y0 + h + 11}" font-size="7.5" text-anchor="middle" fill="${colore}">${esc(sotto)}</text>`
      );
    }
    x += larg;
  };
  let usato = 0;
  for (const s of strisce) {
    if (s.scorta) segmento(s.larghezza, GIALLO_CHIARO, GIALLO, mm(s.larghezza), s.larghezza * k > 30 ? 'scorta' : '', '#7a5300');
    else if (s.intero) segmento(s.larghezza, GRIGIO_BARRA, '#9aa5ad', mm(s.larghezza), s.larghezza * k > 40 ? 'resto intero' : '', '#56636d');
    else segmento(s.larghezza, VERDE_CHIARO, VERDE, mm(s.larghezza), '', VERDE);
    usato += s.larghezza;
  }
  const resto = larghezzaBobina - usato;
  if (resto > 0.5) segmento(resto, '#f4f6f7', '#c3cbd1', mm(resto), resto * k > 34 ? 'avanzo' : '', '#7d8a93');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Helvetica, Arial, sans-serif">${parti.join('')}</svg>`;
}

/** Piano delle bobine delle porte a strisce: grafica, rotoli, pezzi previsti. */
export function contenutoBobinePorte(r: RiepilogoStrisce): Content[] {
  const daDecidere = r.tagli.some((t) => t.daDecidere);
  const out: Content[] = [
    {
      text: `Bobine delle porte a strisce${r.materiale !== undefined ? ` · ${r.materiale || 'senza materiale'}` : ''}`,
      style: 'h2',
      tocItem: true
    } as Content,
    riquadriChiave([
      ['Bobine da tagliare', String(r.bobine)],
      ['Larghezza bobina', `${mm(r.larghezza)} mm`],
      ['Lunghezza rotolo', `${mm(r.metriRotolo)} m`]
    ])
  ];
  if (daDecidere) {
    out.push({
      text: 'Attenzione: su alcune bobine lo spazio libero non è ancora stato assegnato (scorta o avanzo).',
      color: '#a3480b',
      fontSize: 10,
      margin: [0, 0, 0, 8]
    } as Content);
  }

  // 1. come tagliare le bobine: la stessa barra dell'app
  out.push({ text: 'Taglio delle bobine', style: 'h3', margin: [0, 4, 0, 4] } as Content);
  for (const t of r.tagli) {
    out.push({
      stack: [
        {
          text: [
            { text: `${t.bobine} ${t.bobine === 1 ? 'bobina' : 'bobine'}`, bold: true, fontSize: 11 },
            { text: t.bobine === 1 ? '  tagliata così' : '  tagliate tutte così', fontSize: 9, color: '#56636d' }
          ]
        },
        { svg: svgBobina(r.larghezza, t.strisce), width: 515, margin: [0, 2, 0, 0] }
      ],
      unbreakable: true,
      margin: [0, 2, 0, 8]
    } as Content);
  }
  out.push({
    text: [
      { text: '■ ', color: VERDE },
      'striscia per i pezzi   ',
      { text: '■ ', color: GIALLO },
      'scorta   ',
      { text: '■ ', color: '#9aa5ad' },
      'avanzo / resto intero. Misure in mm.'
    ],
    fontSize: 8.5,
    color: '#56636d',
    margin: [0, 0, 0, 12]
  } as Content);

  // 2. rotoli risultanti: quanti, larghi quanto, lunghi quanto
  out.push({ text: 'Rotoli risultanti', style: 'h3', margin: [0, 4, 0, 2] } as Content);
  out.push(
    tabella(
      [th('Rotoli', 'center'), th('Larghezza'), th('Lunghezza rotolo'), th('Metri da tagliare', 'right')],
      r.rotoli.map((g) => [
        td(
          `${g.rotoli + (g.scorta ?? 0)}${g.scorta ? `\n(di cui ${g.scorta} scorta)` : ''}`,
          { alignment: 'center', bold: true, fontSize: 13 }
        ),
        td(`${mm(g.larghezza)} mm`, { bold: true, fontSize: 13 }),
        td(`${mm(r.metriRotolo)} m`, { bold: true, fontSize: 13 }),
        td(`${formattaNumero(g.metri)} m`, { alignment: 'right' })
      ]),
      [70, '*', '*', 90]
    )
  );

  // 3. pezzi previsti su ogni rotolo
  out.push({ text: 'Pezzi previsti per rotolo', style: 'h3', margin: [0, 4, 0, 2] } as Content);
  for (const g of r.rotoli) {
    const righe: TableCell[][] = (g.dettaglio && g.dettaglio.length
      ? g.dettaglio
      : g.pezzi.map((p) => ({
          sigla: '',
          pezzo: p.nomi.join(', '),
          porta: '',
          quantita: p.quantita,
          larghezza: p.larghezza,
          lunghezza: p.lunghezza
        }))
    ).map((d) => [
      td(d.sigla || d.porta.replace(/^Porta\s+/, 'P'), { bold: true }),
      td(d.pezzo, { fontSize: 8.5, color: '#56636d' }),
      td(String(d.quantita), { alignment: 'center', bold: true }),
      td(`${mm(d.larghezza)} × ${mm(d.lunghezza)}`, { alignment: 'right' })
    ]);
    out.push({
      stack: [
        { text: `Rotolo ${mm(g.larghezza)} mm`, bold: true, fontSize: 10.5, color: VERDE, margin: [0, 4, 0, 0] },
        tabella(
          [th('Sigla'), th('Pezzo'), th('Q.tà', 'center'), th('Dimensioni di taglio (mm)', 'right')],
          righe,
          [92, '*', 36, 110],
          [0, 2, 0, 8]
        )
      ]
    } as Content);
  }
  return out;
}

/** Con due ante, di quale anta è il pezzo: la sinistra o la destra. */
const antaDi = (r: MontaggioPorta['porta']['righe'][number]): 'ASX' | 'ADX' =>
  /(^|-)ADX\d*$/.test(r.sigla || siglaDaNome(r.nome)) ? 'ADX' : 'ASX';

/** Elenco dei pezzi di UNA porta: sigla, maestà e anta, quantità e misure. */
export function distintaPorta(m: MontaggioPorta, rotolo: (larghezza: number, materiale: string) => number | null): Content[] {
  const taglio = (r0: MontaggioPorta['porta']['righe'][number]) => {
    if (m.modo === 'kit') return 'Kit';
    const r = rotolo(r0.larghezza, m.materiali?.[m.porta.righe.indexOf(r0)] ?? '');
    return r ? `Rotolo ${mm(r)}` : '—';
  };
  // nei disegni ogni anta ricomincia da 1: con due ante la distinta fa uguale
  const doppia = m.porta.righe.some((r) => r.anta && antaDi(r) === 'ADX');
  const numerate = (parte: 'maestà' | 'A' | 'ASX' | 'ADX') =>
    m.porta.righe
      .filter((r) => (r.anta ? (doppia ? antaDi(r) : 'A') : 'maestà') === parte)
      .map((r, i) => ({ r, n: i + 1 }));
  // con i colori diversi sotto il nome del pezzo va il suo materiale
  const diversi = new Set((m.materiali ?? []).filter(Boolean)).size > 1;
  const materiale = (r: (typeof m.porta.righe)[number]) =>
    diversi ? m.materiali?.[m.porta.righe.indexOf(r)] || '' : '';
  const sezione = (titolo: string, righe: ReturnType<typeof numerate>): TableCell[][] =>
    righe.length === 0
      ? []
      : [
          [
            { text: titolo.toUpperCase(), colSpan: 7, bold: true, fontSize: 9, color: VERDE, fillColor: '#eef6f4', characterSpacing: 0.6 },
            {}, {}, {}, {}, {}, {}
          ] as TableCell[],
          ...righe.map(({ r, n }) => [
            td(String(n), { alignment: 'center', color: '#56636d' }),
            td(siglaPezzo(m.porta, r), { bold: true }),
            materiale(r)
              ? ({ stack: [
                  { text: r.nome, fontSize: 8.5, color: '#56636d' },
                  { text: materiale(r), fontSize: 8.5, bold: true, color: INCHIOSTRO }
                ] } as TableCell)
              : td(r.nome, { fontSize: 8.5, color: '#56636d' }),
            td(mm(r.larghezza), { alignment: 'right', bold: true }),
            td(mm(r.lunghezza), { alignment: 'right', bold: true }),
            td(String(m.quantita), { alignment: 'center', bold: true }),
            td(taglio(r))
          ])
        ];
  // la distinta di una porta resta intera su una pagina, se ci sta
  return [{ stack: [
    {
      text: [
        { text: `ELENCO PEZZI – ${m.porta.nome.toUpperCase()}`, bold: true },
        { text: `   ${m.quantita} ${m.quantita === 1 ? 'porta' : 'porte'} · ${m.modo === 'kit' ? 'kit (pezzi a misura)' : 'a strisce'}`, color: '#56636d', fontSize: 10 }
      ],
      fontSize: 13,
      color: INCHIOSTRO,
      margin: [0, 14, 0, 2]
    } as Content,
    tabella(
      [
        th('N°', 'center'),
        th('Sigla'),
        th('Pezzo'),
        th('Larghezza', 'right'),
        th('Lunghezza', 'right'),
        th('Q.tà', 'center'),
        th('Taglio')
      ],
      [
        ...sezione('Maestà', numerate('maestà')),
        ...(doppia
          ? [...sezione('Anta sinistra', numerate('ASX')), ...sezione('Anta destra', numerate('ADX'))]
          : sezione('Anta', numerate('A')))
      ],
      [24, 82, '*', 50, 52, 30, 56]
    ),
    {
      text: 'Misure in mm, già comprese di sormonti e abbondanze. N° = numero nei disegni di montaggio. Sul pezzo tagliato si scrive la sigla.',
      fontSize: 8,
      color: '#56636d',
      margin: [0, -6, 0, 6]
    } as Content
  ], unbreakable: true } as Content];
}

/**
 * Capitolo PORTE in coda al PDF del sopralluogo.
 */
/**
 * LA FOTO DEL RILIEVO UNA VOLTA SOLA. Il collage delle foto di una porta è
 * una foto del progetto: nel report sta già fra le foto, e lì resta. Nelle
 * istruzioni di montaggio dello stesso documento va solo se il report non la
 * contiene (foto esclusa dall'esportazione). Restituisce, per porta, l'id
 * della foto da mettere nelle istruzioni.
 */
export function collageDaAllegare(
  portaIds: string[],
  collage: Map<string, { id: string }>,
  fotoNelReport: Set<string>
): Map<string, string> {
  const out = new Map<string, string>();
  for (const id of portaIds) {
    const f = collage.get(id);
    if (f && !fotoNelReport.has(f.id)) out.set(id, f.id);
  }
  return out;
}

export function contenutoPorte(
  dati: PorteDelReport,
  opzioni: {
    bobine: boolean;
    orizzontale?: boolean;
    /** per porta: il collage delle sue foto (data URL) da mettere nelle istruzioni */
    fotoRilievo?: Map<string, string>;
  }
): Content[] {
  const out: Content[] = [
    { text: 'Porte', style: 'h1', pageBreak: 'before', tocItem: true } as Content,
    tabella(
      [th('Porta'), th('Quantità', 'center'), th('Tipo di taglio'), th('Istruzioni di montaggio')],
      dati.porte.map((p) => [
        td(p.porta.lettera, { bold: true, fontSize: 12 }),
        td(String(p.quantita), { alignment: 'center', bold: true, fontSize: 12 }),
        td(p.modo === 'kit' ? 'Kit (pezzi a misura)' : 'Strisce da bobina'),
        td(`Gruppo ${p.gruppo}`)
      ]),
      [60, 70, '*', '*']
    )
  ];
  if (opzioni.bobine) for (const b of dati.bobine) out.push(...contenutoBobinePorte(b));

  // larghezza del rotolo di ogni pezzo a strisce, nel piano del suo materiale
  const rotolo = (w: number, materiale: string) => {
    const piano =
      dati.bobine.length > 1 ? dati.bobine.find((b) => (b.materiale ?? '') === materiale) : dati.bobine[0];
    return piano?.rotoli.find((g) => g.pezzi.some((p) => p.larghezza === w))?.larghezza ?? null;
  };
  const area: [number, number] = opzioni.orizzontale ? [760, 470] : [515, 690];
  for (const g of dati.gruppi) {
    out.push({
      text: `GRUPPO ${g.numero} – ISTRUZIONI DI MONTAGGIO – ${g.nome.toUpperCase()}`,
      style: 'h2',
      pageBreak: 'before',
      tocItem: true
    } as Content);
    if (g.pagine.length === 0) {
      out.push({ text: 'Istruzioni non disponibili per queste porte.', style: 'dati' } as Content);
    }
    g.pagine.forEach((img, i) => {
      out.push({ image: img, fit: area, alignment: 'center', ...(i > 0 ? { pageBreak: 'before' } : {}) } as Content);
    });
    // le foto del rilievo delle porte del gruppo, se il report non le ha già
    for (const p of g.porte) {
      const img = opzioni.fotoRilievo?.get(p.porta.id);
      if (!img) continue;
      out.push({ text: `Foto del rilievo · ${p.porta.nome}`, style: 'h3', pageBreak: 'before' } as Content);
      out.push({ image: img, fit: [area[0], area[1] - 30], alignment: 'center' } as Content);
    }
    // le distinte, una per porta, dopo le istruzioni comuni, con la legenda delle sigle
    out.push({ text: '', pageBreak: 'before' } as Content);
    out.push(legendaSigle());
    for (const p of g.porte) out.push(...distintaPorta(p, rotolo));
  }
  return out;
}
