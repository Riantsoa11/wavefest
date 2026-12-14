/**
 * Published Language : les messages échangés entre bounded contexts.
 * Uniquement des données simples (texte, nombres, dates ISO) : aucun objet du domaine
 * d'un contexte ne traverse la frontière. Les montants sont en centimes.
 */
import { ConcertAnnuleV1 } from "./contrats/ConcertAnnuleV1";

export interface TitulairePublie {
  readonly prenom: string;
  readonly nom: string;
  readonly email: string;
}

/** Billetterie → Contrôle d'accès : le nom sur le billet a changé (changement de nom ou revente). */
export interface TitulaireChange {
  readonly type: "TitulaireChange";
  readonly billet: string;
  readonly titulaire: TitulairePublie;
}

/** Programmation → Billetterie (Customer / Supplier). */
export interface LineUpPublie {
  readonly type: "LineUpPublie";
  readonly concerts: readonly { concert: string; artiste: string; jour: number; teteDAffiche: boolean }[];
}

/** Programmation → Remboursements (Customer / Supplier) : voir contrats/ConcertAnnuleV1. */
export type ConcertAnnule = ConcertAnnuleV1;

/** Revente → Remboursements (Customer / Supplier). */
export interface BilletRevendu {
  readonly type: "BilletRevendu";
  readonly billet: string;
  readonly racheteur: TitulairePublie;
  readonly prixDeReventeEnCentimes: number;
}

/** Remboursements → Revente : la campagne est ouverte, il faut retirer les annonces de la journée. */
export interface CampagneDeRemboursementOuverte {
  readonly type: "CampagneDeRemboursementOuverte";
  readonly jour: number;
}

/** Contrôle d'accès → Cashless (Partnership). */
export interface BilletEchangeContreBracelet {
  readonly type: "BilletEchangeContreBracelet";
  readonly billet: string;
  readonly bracelet: string;
  readonly titulaire: TitulairePublie;
}

export type MessagePublie =
  | TitulaireChange
  | LineUpPublie
  | ConcertAnnule
  | BilletRevendu
  | CampagneDeRemboursementOuverte
  | BilletEchangeContreBracelet;
