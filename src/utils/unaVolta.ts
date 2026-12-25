/**
 * UN TOCCO, UNA COSA SOLA.
 *
 * Sul telefono il pulsante si tocca due volte: perché non sembra essere
 * successo niente, o perché il dito rimbalza. Se intanto la prima volta sta
 * ancora lavorando, la seconda ne fa un'altra uguale — due progetti con lo
 * stesso nome, due piani di taglio, e poi si corregge quello sbagliato.
 *
 * Finché l'azione con quel nome è in corso, le altre richieste uguali si
 * lasciano cadere. Appena finisce (bene o male) si può rifare.
 */
const inCorso = new Set<string>();

export async function unaVolta<T>(nome: string, azione: () => Promise<T>): Promise<T | undefined> {
  if (inCorso.has(nome)) return undefined;
  inCorso.add(nome);
  try {
    return await azione();
  } finally {
    inCorso.delete(nome);
  }
}
