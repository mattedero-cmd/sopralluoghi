import { describe, expect, it } from 'vitest';
import type { RigaPorta } from '../../db/types';
import type { MontaggioPorta } from '../../utils/porteDocumento';
import { distintaPorta } from '../porte';

const riga = (nome: string, sigla: string, anta: boolean): RigaPorta => ({ nome, sigla, larghezza: 900, lunghezza: 2100, anta });
const porta = (righe: RigaPorta[]) =>
  ({
    porta: { id: 'p', progettoId: 'x', nome: 'Porta A', lettera: 'A', descrizione: '', config: {}, righe, creatoIl: 0, modificatoIl: 0 },
    quantita: 1,
    modo: 'kit',
    gruppo: 1
  }) as MontaggioPorta;

/** [titolo] o [numero, sigla] per ogni riga della tabella, senza l'intestazione */
function righeDi(m: MontaggioPorta): string[] {
  const blocco = distintaPorta(m, () => null)[0] as unknown as { stack: Array<{ table?: { body: Array<Array<{ text?: string; colSpan?: number }>> } }> };
  const corpo = blocco.stack.find((x) => x.table)!.table!.body.slice(1);
  return corpo.map((r) => (r[0].colSpan ? String(r[0].text) : `${r[0].text} ${r[1].text}`));
}

describe('distinta dei pezzi di una porta: i numeri sono quelli dei disegni di montaggio', () => {
  it('una porta con un’anta: maestà da 1, anta da 1', () => {
    expect(
      righeDi(porta([riga('Traverso', 'E-T-CF', false), riga('Montante', 'E-MDX-CF', false), riga('Anta', 'E-A', true), riga('Anta', 'I-A', true)]))
    ).toEqual(['MAESTÀ', '1 PA-E-T-CF', '2 PA-E-MDX-CF', 'ANTA', '1 PA-E-A', '2 PA-I-A']);
  });

  it('due ante: ogni anta ricomincia da 1, come nel suo disegno', () => {
    expect(
      righeDi(
        porta([
          riga('Traverso', 'E-T-CF', false),
          riga('Anta sinistra esterna', 'E-ASX', true),
          riga('Anta sinistra interna', 'I-ASX', true),
          riga('Anta destra esterna', 'E-ADX', true),
          riga('Anta destra interna', 'I-ADX', true)
        ])
      )
    ).toEqual(['MAESTÀ', '1 PA-E-T-CF', 'ANTA SINISTRA', '1 PA-E-ASX', '2 PA-I-ASX', 'ANTA DESTRA', '1 PA-E-ADX', '2 PA-I-ADX']);
  });

  it('le porte salvate prima delle sigle: l’anta si ricava dal nome', () => {
    expect(
      righeDi(porta([{ ...riga('Anta sinistra · lato esterno', '', true), sigla: undefined }, { ...riga('Anta destra · lato esterno', '', true), sigla: undefined }]))
    ).toEqual(['ANTA SINISTRA', '1 PA-E-ASX', 'ANTA DESTRA', '1 PA-E-ADX']);
  });
});
