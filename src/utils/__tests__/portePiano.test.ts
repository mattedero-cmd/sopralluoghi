import { describe, expect, it } from 'vitest';
import type { Porta } from '../../db/types';
import { materialeNuovo, migraDocumento, trasferisciPezzi, type DocumentoNesting } from '../documentoNesting';
import {
  eRigaKit,
  firmaStrisce,
  gruppiMontaggio,
  legameKit,
  legameTelo,
  NOME_MATERIALE_KIT,
  nomePorte,
  pezziKit,
  sincronizzaKit
} from '../portePiano';

const righe = [
  { nome: 'Traverso · Stipite', larghezza: 158, lunghezza: 854, anta: false },
  { nome: 'Montante DX · Stipite', larghezza: 158, lunghezza: 2142, anta: false },
  { nome: 'Montante SX · Stipite', larghezza: 158, lunghezza: 2142, anta: false },
  { nome: 'Anta · Faccia interna', larghezza: 930, lunghezza: 2230, anta: true }
];
function porta(id: string, lettera: string): Porta {
  return {
    id,
    progettoId: 'p',
    nome: `Porta ${lettera}`,
    lettera,
    descrizione: '',
    config: {},
    righe,
    creatoIl: 1,
    modificatoIl: 1
  };
}
function documento(modi: Record<string, 'kit' | 'strisce'>): DocumentoNesting {
  const m = materialeNuovo('m1', 'Pareti');
  return { versione: 2, nome: 'Taglio', materiali: [m], attivo: 'm1', porte: { modi } };
}

describe('porte nel piano di taglio', () => {
  it('in kit ogni pezzo porta la sua sigla e la quantità delle porte', () => {
    const pezzi = pezziKit([porta('a', 'A')], new Map([['a', 12]]), { modi: { a: 'kit' } });
    expect(pezzi.map((p) => [p.nome, p.quantita])).toEqual([
      ['PA-T-S', 12],
      ['PA-MDX-S', 12],
      ['PA-MSX-S', 12],
      ['PA-I-A', 12]
    ]);
  });

  it('la sigla salvata dal rilievo porta comanda sul nome', () => {
    const p = { ...porta('a', 'A'), righe: [{ ...righe[1], sigla: 'E-MDX-S' }] };
    expect(pezziKit([p], new Map([['a', 1]]), { modi: { a: 'kit' } })[0].nome).toBe('PA-E-MDX-S');
  });

  it('con la venatura il lato lungo va nel verso della fibra e il pezzo non gira', () => {
    const conto = new Map([['a', 1]]);
    const v = pezziKit([porta('a', 'A')], conto, { modi: { a: 'kit' } }, 'verticale');
    const traverso = v.find((p) => p.nome.includes('-T-'))!;
    expect([traverso.larghezza, traverso.altezza, traverso.ruotabile]).toEqual([158, 854, false]);
    const o = pezziKit([porta('a', 'A')], conto, { modi: { a: 'kit' } }, 'orizzontale');
    const montante = o.find((p) => p.nome.includes('-MDX-'))!;
    expect([montante.larghezza, montante.altezza, montante.ruotabile]).toEqual([2142, 158, false]);
    // senza venatura il motore li gira come conviene
    expect(pezziKit([porta('a', 'A')], conto, { modi: { a: 'kit' } }).every((p) => p.ruotabile)).toBe(true);
  });

  it('cambiando la venatura dell\'essenza dei kit i pezzi si rimettono nel verso giusto', () => {
    const porte = [porta('a', 'A')];
    const conto = new Map([['a', 1]]);
    const d1 = sincronizzaKit(documento({ a: 'kit' }), porte, conto);
    const id = d1.porte!.materialeKit!;
    // l'utente mette venatura orizzontale e gira a mano una copia
    const d2 = {
      ...d1,
      materiali: d1.materiali.map((m) =>
        m.id === id ? { ...m, venatura: 'orizzontale' as const, orientamenti: { 'x#0': true } } : m
      )
    };
    const d3 = sincronizzaKit(d2, porte, conto);
    const kit = d3.materiali.find((m) => m.id === id)!;
    expect(kit.orientamenti).toEqual({});
    const traverso = kit.pezzi.find((p) => p.nome.includes('-T-'))!;
    expect([traverso.larghezza, traverso.altezza, traverso.ruotabile]).toEqual([854, 158, false]);
  });

  it('a strisce (il predefinito) non entra niente nei kit', () => {
    expect(pezziKit([porta('a', 'A')], new Map([['a', 3]]), { modi: {} })).toHaveLength(0);
  });

  it('i kit hanno la loro essenza su bobina, che si toglie quando non servono più', () => {
    const porte = [porta('a', 'A'), porta('b', 'B')];
    const conto = new Map([['a', 2], ['b', 5]]);
    const d1 = sincronizzaKit(documento({ a: 'kit' }), porte, conto);
    expect(d1.materiali).toHaveLength(2);
    const kit = d1.materiali.find((m) => m.id === d1.porte?.materialeKit)!;
    expect(kit.nome).toBe(NOME_MATERIALE_KIT);
    expect(kit.modo).toBe('bobina');
    expect(kit.pezzi.every((p) => p.nome.startsWith('PA-'))).toBe(true);
    // stessa situazione: stesso documento
    expect(sincronizzaKit(d1, porte, conto)).toBe(d1);
    // le etichette cambiano: le quantità seguono
    const d2 = sincronizzaKit(d1, porte, new Map([['a', 3], ['b', 5]]));
    expect(d2.materiali.find((m) => m.id === kit.id)!.pezzi[0].quantita).toBe(3);
    // tutto a strisce: l'essenza dei kit sparisce
    const d3 = sincronizzaKit({ ...d2, porte: { ...d2.porte!, modi: { a: 'strisce' } }, attivo: kit.id }, porte, conto);
    expect(d3.materiali.map((m) => m.nome)).toEqual(['Pareti']);
    expect(d3.attivo).toBe('m1');
    expect(d3.porte?.materialeKit).toBeUndefined();
  });

  it('la sezione porte resta nel salvataggio', () => {
    const d = sincronizzaKit(documento({ a: 'kit' }), [porta('a', 'A')], new Map([['a', 1]]));
    const letto = migraDocumento(JSON.parse(JSON.stringify(d)));
    expect(letto?.porte?.modi).toEqual({ a: 'kit' });
    expect(letto?.porte?.materialeKit).toBe(d.porte?.materialeKit);
  });

  it('la firma cambia con le quantità', () => {
    const p = [porta('a', 'A')];
    expect(firmaStrisce(p, new Map([['a', 1]]))).not.toBe(firmaStrisce(p, new Map([['a', 2]])));
  });

  it('stessa famiglia e stessa firma: stesse istruzioni; una porta nuova fa gruppo a sé', () => {
    const a = { ...porta('a', 'A'), famiglia: 'a', firma: 'x' };
    const b = { ...porta('b', 'B'), famiglia: 'a', firma: 'x' };
    const c = { ...porta('c', 'C'), famiglia: 'a', firma: 'y' }; // modificata nella costruzione
    const d = { ...porta('d', 'D'), famiglia: 'd', firma: 'x' }; // da zero, costruita uguale
    const e = porta('e', 'E'); // salvata prima delle famiglie
    const g = gruppiMontaggio([a, b, c, d, e]);
    expect(g.map((x) => nomePorte(x.porte))).toEqual(['Porte A, B', 'Porta C', 'Porta D', 'Porta E']);
    expect(g.map((x) => x.numero)).toEqual([1, 2, 3, 4]);
  });
});

describe('colori diversi di una porta', () => {
  const preset = {
    materiali: [
      { id: 'sol', nome: 'Solare' },
      { id: 'aci', nome: 'Acidato' },
      { id: 'leg', nome: 'Legno' }
    ]
  } as never;
  const righeLati = [
    { nome: 'Montante DX · Stipite · Striscia 1', sigla: 'E-MDX-S', larghezza: 77, lunghezza: 2142, anta: false },
    { nome: 'Montante DX · Stipite · Striscia 2', sigla: 'I-MDX-S', larghezza: 96, lunghezza: 2136, anta: false },
    { nome: 'Anta · Faccia esterna', sigla: 'E-A', larghezza: 930, lunghezza: 2230, anta: true },
    { nome: 'Anta · Faccia interna', sigla: 'I-A', larghezza: 930, lunghezza: 2230, anta: true }
  ];
  it('maestà e anta in essenze diverse', () => {
    const p = { ...porta('a', 'A'), materialeId: 'sol', materiali: { antaE: 'leg', antaI: 'leg' } };
    const d = sincronizzaKit(documento({ a: 'kit' }), [p], new Map([['a', 1]]), preset);
    const kit = d.porte!.kitPerMateriale!;
    expect(Object.keys(kit).sort()).toEqual(['leg', 'sol']);
    const nomi = (id: string) => d.materiali.find((m) => m.id === kit[id])!.pezzi.map((x) => x.nome);
    expect(nomi('leg')).toEqual(['PA-I-A']);
    expect(nomi('sol')).toHaveLength(3);
  });
  it('con i lati diversi ogni pezzo prende il materiale del suo lato', () => {
    const p = {
      ...porta('a', 'A'),
      righe: righeLati,
      latiDiversi: true,
      materialeId: 'sol',
      materiali: { maestaI: 'aci', antaI: 'aci' }
    };
    const d = sincronizzaKit(documento({ a: 'kit' }), [p], new Map([['a', 2]]), preset);
    const kit = d.porte!.kitPerMateriale!;
    const nomi = (id: string) => d.materiali.find((m) => m.id === kit[id])!.pezzi.map((x) => x.nome);
    expect(nomi('sol')).toEqual(['PA-E-MDX-S', 'PA-E-A']);
    expect(nomi('aci')).toEqual(['PA-I-MDX-S', 'PA-I-A']);
  });
  it('senza lati diversi i posti interni non contano', () => {
    const p = { ...porta('a', 'A'), righe: righeLati, materialeId: 'sol', materiali: { maestaI: 'aci' } };
    const d = sincronizzaKit(documento({ a: 'kit' }), [p], new Map([['a', 1]]), preset);
    expect(Object.keys(d.porte!.kitPerMateriale!)).toEqual(['sol']);
  });
});

describe('pezzi portati fuori dal kit', () => {
  const FACCIA = 'PA-I-A';
  const porte = [porta('a', 'A')];
  const porteN = (n: number) => new Map([['a', n]]);
  const partenza = (n: number) => sincronizzaKit(documento({ a: 'kit' }), porte, porteN(n));
  const kitDi = (d: DocumentoNesting) => d.materiali.find((m) => m.id === d.porte?.materialeKit);
  /** essenza → copie della faccia dell'anta */
  const facce = (d: DocumentoNesting) =>
    d.materiali.flatMap((m) =>
      m.pezzi
        .filter((p) => p.nome.startsWith(FACCIA))
        .map((p) => [m.id === d.porte?.materialeKit ? 'kit' : m.nome, p.nome, p.quantita])
    );
  const sposta = (d: DocumentoNesting, copie?: number, copia = false) => {
    const kit = kitDi(d)!;
    const riga = kit.pezzi.find((p) => p.nome === FACCIA)!;
    return trasferisciPezzi(d, {
      da: kit.id,
      a: null,
      nome: 'Rotolo largo',
      pezzi: [riga.id],
      ...(copie ? { quantita: { [riga.id]: copie } } : {}),
      copia
    });
  };
  const cambia = (
    d: DocumentoNesting,
    essenza: string,
    f: (p: DocumentoNesting['materiali'][number]['pezzi']) => DocumentoNesting['materiali'][number]['pezzi']
  ): DocumentoNesting => ({
    ...d,
    materiali: d.materiali.map((m) => (m.nome === essenza ? { ...m, pezzi: f(m.pezzi) } : m))
  });

  it('spostati su un altro rotolo non ricompaiono nel kit', () => {
    const d = sposta(partenza(4));
    // riaprendo il piano non cambia niente: stesso documento
    expect(sincronizzaKit(d, porte, porteN(4))).toBe(d);
    expect(facce(d)).toEqual([['Rotolo largo', FACCIA, 4]]);
    // e nemmeno dopo averlo salvato e riletto
    const letto = migraDocumento(JSON.parse(JSON.stringify(d)))!;
    expect(sincronizzaKit(letto, porte, porteN(4))).toBe(letto);
  });

  it('portandone una parte, nel kit restano le altre', () => {
    const d = sincronizzaKit(sposta(partenza(6), 4), porte, porteN(6));
    expect(facce(d)).toEqual([['kit', FACCIA, 2], ['Rotolo largo', FACCIA, 4]]);
    // due porte in più: vanno nel kit, le quattro restano dove le ho messe
    expect(facce(sincronizzaKit(d, porte, porteN(8)))).toEqual([['kit', FACCIA, 4], ['Rotolo largo', FACCIA, 4]]);
    // e se le porte calano si toglie prima dal kit
    expect(facce(sincronizzaKit(d, porte, porteN(5)))).toEqual([['kit', FACCIA, 1], ['Rotolo largo', FACCIA, 4]]);
    expect(facce(sincronizzaKit(d, porte, porteN(3)))).toEqual([['Rotolo largo', FACCIA, 3]]);
  });

  it('portate via tutte, le porte in più vanno con loro', () => {
    const d = sincronizzaKit(sposta(partenza(4)), porte, porteN(6));
    expect(facce(d)).toEqual([['Rotolo largo', FACCIA, 6]]);
    expect(facce(sincronizzaKit(d, porte, porteN(2)))).toEqual([['Rotolo largo', FACCIA, 2]]);
  });

  it('tolte dal rotolo, o scritte in meno, tornano nel kit', () => {
    const d = sposta(partenza(4));
    expect(facce(sincronizzaKit(cambia(d, 'Rotolo largo', () => []), porte, porteN(4)))).toEqual([['kit', FACCIA, 4]]);
    const meno = cambia(d, 'Rotolo largo', (pp) => pp.map((p) => ({ ...p, quantita: 1 })));
    expect(facce(sincronizzaKit(meno, porte, porteN(4)))).toEqual([['kit', FACCIA, 3], ['Rotolo largo', FACCIA, 1]]);
    // di più: è una scelta di chi scrive
    const piu = cambia(d, 'Rotolo largo', (pp) => pp.map((p) => ({ ...p, quantita: 5 })));
    expect(sincronizzaKit(piu, porte, porteN(4))).toBe(piu);
  });

  it('riportate nel kit si fondono con le sue', () => {
    const d = sincronizzaKit(sposta(partenza(6), 4), porte, porteN(6));
    const largo = d.materiali.find((m) => m.nome === 'Rotolo largo')!;
    const tornate = trasferisciPezzi(d, { da: largo.id, a: kitDi(d)!.id, pezzi: largo.pezzi.map((p) => p.id) });
    expect(facce(sincronizzaKit(tornate, porte, porteN(6)))).toEqual([['kit', FACCIA, 6]]);
  });

  it('seguono le misure della porta anche fuori dal kit', () => {
    const larga = [{ ...porta('a', 'A'), righe: righe.map((r) => (r.anta ? { ...r, larghezza: 1030 } : r)) }];
    const d = sincronizzaKit(sposta(partenza(4)), larga, porteN(4));
    const riga = d.materiali.find((m) => m.nome === 'Rotolo largo')!.pezzi[0];
    expect([riga.larghezza, riga.altezza, riga.quantita]).toEqual([1030, 2230, 4]);
    // la porta ha un pezzo in più davanti: la riga ritrova il suo per sigla
    const unaInPiu = [{ ...porta('a', 'A'), righe: [{ nome: 'Traverso · Coprifilo', larghezza: 60, lunghezza: 900, anta: false }, ...righe] }];
    const d2 = sincronizzaKit(sposta(partenza(4)), unaInPiu, porteN(4));
    expect(facce(d2)).toEqual([['Rotolo largo', FACCIA, 4]]);
    expect(d2.materiali.find((m) => m.nome === 'Rotolo largo')!.pezzi[0].larghezza).toBe(930);
    expect(kitDi(d2)!.pezzi.map((p) => p.nome)).toEqual(['PA-T-CF', 'PA-T-S', 'PA-MDX-S', 'PA-MSX-S']);
  });

  it('una porta che non c\'è più, o tornata a strisce, porta via i suoi pezzi', () => {
    const d = sposta(partenza(4));
    expect(facce(sincronizzaKit(d, [], new Map()))).toEqual([]);
    const strisce = { ...d, porte: { ...d.porte!, modi: { a: 'strisce' as const } } };
    expect(facce(sincronizzaKit(strisce, porte, porteN(4)))).toEqual([]);
  });

  it('cambiato il materiale della porta, i pezzi vanno nel kit di quello', () => {
    const preset = { materiali: [{ id: 'sol', nome: 'Solare' }, { id: 'aci', nome: 'Acidato' }] } as never;
    const con = (materialeId: string) => [{ ...porta('a', 'A'), materialeId }];
    const d0 = sincronizzaKit(documento({ a: 'kit' }), con('sol'), porteN(4), preset);
    const kit = d0.materiali.find((m) => m.id === d0.porte!.kitPerMateriale!.sol)!;
    const d = trasferisciPezzi(d0, { da: kit.id, a: null, nome: 'Rotolo largo', pezzi: [kit.pezzi[3].id] });
    expect(sincronizzaKit(d, con('sol'), porteN(4), preset)).toBe(d);
    const dopo = sincronizzaKit(d, con('aci'), porteN(4), preset);
    expect(facce(dopo)).toEqual([['Porte (kit) · Acidato', FACCIA, 4]]);
  });

  it('divisi in teli valgono uno, finché la porta è quella', () => {
    const d0 = partenza(4);
    const kit = kitDi(d0)!;
    const pezzo = kit.pezzi.find((p) => p.nome === FACCIA)!;
    const legame = legameKit(d0, kit.id, pezzo)!;
    const { kit: _k, ...resto } = pezzo;
    const teli = [0, 1].map((n) => ({ ...resto, id: `t${n}`, nome: `${FACCIA}${n}`, larghezza: 475, kit: legameTelo(legame, pezzo, 'g', n) }));
    const d = cambia(d0, kit.nome, (pp) => pp.flatMap((p) => (p.id === pezzo.id ? teli : [p])));
    const chiuso = sincronizzaKit(d, porte, porteN(4));
    expect(facce(chiuso)).toEqual([['kit', `${FACCIA}0`, 4], ['kit', `${FACCIA}1`, 4]]);
    expect(sincronizzaKit(chiuso, porte, porteN(4))).toBe(chiuso);
    // sei porte: tutti e due i teli crescono
    expect(facce(sincronizzaKit(chiuso, porte, porteN(6)))).toEqual([['kit', `${FACCIA}0`, 6], ['kit', `${FACCIA}1`, 6]]);
    // un telo su due rotoli: sempre quattro porte
    const spezzato = cambia(chiuso, kit.nome, (pp) =>
      pp.flatMap((p) => (p.id === 't1' ? [{ ...p, quantita: 1 }, { ...p, id: 't1b', quantita: 3 }] : [p]))
    );
    expect(facce(sincronizzaKit(spezzato, porte, porteN(4))).map((x) => x[2])).toEqual([4, 1, 3]);
    expect(facce(sincronizzaKit(spezzato, porte, porteN(2))).map((x) => x[2])).toEqual([2, 1, 1]);
    // la porta si allarga: i teli di prima non fanno più il pezzo, torna intero
    const larga = [{ ...porta('a', 'A'), righe: righe.map((r) => (r.anta ? { ...r, larghezza: 1030 } : r)) }];
    expect(facce(sincronizzaKit(chiuso, larga, porteN(4)))).toEqual([['kit', FACCIA, 4]]);
  });

  it('una copia non toglie niente al kit', () => {
    const d = sincronizzaKit(sposta(partenza(4), undefined, true), porte, porteN(4));
    expect(facce(d)).toEqual([['kit', FACCIA, 4], ['Rotolo largo', FACCIA, 4]]);
    expect(d.materiali.find((m) => m.nome === 'Rotolo largo')!.pezzi[0].kit).toBeUndefined();
  });

  it('le righe aggiunte a mano nell\'essenza del kit restano', () => {
    const scorta = { id: 's1', nome: 'Scorta', larghezza: 300, altezza: 2000, quantita: 2, ruotabile: true, tinta: 1 };
    const d = cambia(partenza(4), NOME_MATERIALE_KIT, (pp) => [...pp, scorta]);
    expect(sincronizzaKit(d, porte, porteN(4))).toBe(d);
    expect(kitDi(sincronizzaKit(d, porte, porteN(5)))!.pezzi.at(-1)).toEqual(scorta);
    // tutto a strisce: resta un'essenza come le altre, con quello che ci ho messo
    const s = sincronizzaKit({ ...d, porte: { ...d.porte!, modi: { a: 'strisce' } } }, porte, porteN(4));
    expect(s.porte?.materialeKit).toBeUndefined();
    expect(s.materiali.find((m) => m.nome === NOME_MATERIALE_KIT)!.pezzi).toEqual([scorta]);
  });

  it('un pezzo girato a mano resta girato, finché la riga è quella', () => {
    const d0 = partenza(4);
    const id = kitDi(d0)!.pezzi[0].id;
    const d = {
      ...d0,
      materiali: d0.materiali.map((m) =>
        m.nome === NOME_MATERIALE_KIT ? { ...m, orientamenti: { [`${id}#0`]: true, [`${id}#3`]: true } } : m
      )
    };
    expect(sincronizzaKit(d, porte, porteN(4))).toBe(d);
    expect(kitDi(sincronizzaKit(d, porte, porteN(2)))!.orientamenti).toEqual({ [`${id}#0`]: true });
  });

  it('il conto torna sempre, comunque si spostino', () => {
    // un caso finto ma ripetibile: sposta, togli, cambia il numero di porte
    let seme = 7;
    const caso = (n: number) => (seme = (seme * 1103515245 + 12345) % 2147483648) % n;
    let d = partenza(5);
    let n = 5;
    for (let giro = 0; giro < 200; giro++) {
      const mosse = caso(4);
      const tutte = d.materiali.flatMap((m) => m.pezzi.filter((p) => p.nome === FACCIA).map((p) => ({ m, p })));
      if (mosse === 0) n = 1 + caso(9);
      else if (tutte.length) {
        const { m, p } = tutte[caso(tutte.length)];
        const altre = d.materiali.filter((x) => x.id !== m.id);
        const a = mosse === 1 || altre.length === 0 ? null : altre[caso(altre.length)].id;
        if (mosse === 3 && !eRigaKit(p)) d = cambia(d, m.nome, (pp) => pp.filter((x) => x.id !== p.id));
        else d = trasferisciPezzi(d, { da: m.id, a, pezzi: [p.id], quantita: { [p.id]: 1 + caso(p.quantita) } });
      }
      d = sincronizzaKit(d, porte, porteN(n));
      const somma = facce(d).reduce((t, x) => t + Number(x[2]), 0);
      expect(somma).toBe(n);
      expect(sincronizzaKit(d, porte, porteN(n))).toBe(d);
    }
  });
});
