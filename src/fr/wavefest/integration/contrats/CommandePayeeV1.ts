/**
 * Événement d'intégration publié par la Billetterie (Published Language), topic
 * « billetterie.commande-payee.v1 ». Consommateurs : Contrôle d'accès (QR) et Notification (e-mail).
 *
 * Règles du contrat (ADR 004) :
 * - types simples uniquement (texte, nombres, tableaux) : aucun objet du domaine ;
 * - montants en centimes, dates en ISO-8601 (UTC) ;
 * - ajouter un champ optionnel = compatible (on reste en V1) ;
 * - supprimer, renommer ou changer le sens d'un champ = V2, publiée en parallèle de la V1.
 */
export interface CommandePayeeV1 {
  /** Clé d'idempotence : identique à l'id du message sur le broker. */
  readonly eventId: string;
  readonly commandeId: string;
  readonly emailAcheteur: string;
  /** « Prénom Nom » du titulaire du premier billet, pour saluer dans l'e-mail. */
  readonly nomTitulaire: string;
  readonly montantTotalCentimes: number;
  readonly billets: readonly BilletV1[];
  /** Instant du paiement, ISO-8601. */
  readonly survenuLe: string;
}

export interface BilletV1 {
  readonly billetId: string;
  readonly typePass: "PASS_1_JOUR" | "PASS_3_JOURS" | "VIP";
  /** Le jour (1, 2 ou 3) d'un pass 1 jour ; null pour un pass 3 jours ou VIP. */
  readonly jour: number | null;
  /** Les jours où le billet ouvre le portique. */
  readonly joursValables: readonly number[];
  /** Billets nominatifs : chaque billet a son titulaire. */
  readonly titulaire: TitulaireV1;
}

export interface TitulaireV1 {
  readonly prenom: string;
  readonly nom: string;
  readonly email: string;
}
