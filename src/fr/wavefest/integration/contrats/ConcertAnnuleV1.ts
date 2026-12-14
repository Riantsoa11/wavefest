/**
 * Événement d'intégration publié par la Programmation, topic « programmation.concert-annule.v1 ».
 * Consommateur : la saga d'annulation du contexte Remboursements.
 */
export interface ConcertAnnuleV1 {
  readonly type: "ConcertAnnule";
  /** Clé d'idempotence de la saga : la même annulation reçue deux fois ne rembourse qu'une fois. */
  readonly eventId: string;
  readonly concert: string;
  readonly artiste: string;
  readonly jour: number;
  readonly teteDAffiche: boolean;
  /** ISO-8601. */
  readonly survenuLe: string;
}
