/**
 * Une enveloppe qui circule sur le broker. L'`id` est la clé d'idempotence des
 * consommateurs : le même message peut être livré plusieurs fois (« au moins une fois »).
 */
export interface Message<C = unknown> {
  readonly id: string;
  readonly topic: string;
  readonly contenu: C;
}

/** Ce qu'un contexte branche sur un topic. */
export type Consommateur<C = unknown> = (message: Message<C>) => Promise<void>;
