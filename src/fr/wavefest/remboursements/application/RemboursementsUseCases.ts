import { CampagneDeRemboursement } from "../domaine/CampagneDeRemboursement";
import { BilletRevendu } from "../../integration/LangagePublie";

/** Port : les campagnes de remboursement et les reventes connues (prix de rachat). */
export interface Campagnes {
  sauver(campagne: CampagneDeRemboursement): Promise<void>;
  duJour(jour: number): Promise<CampagneDeRemboursement | undefined>;
  ouvertes(): Promise<CampagneDeRemboursement[]>;
  memoriserUneRevente(billet: string, prixDeRachatEnCentimes: number): Promise<void>;
  prixDeRachat(billet: string): Promise<number | undefined>;
}

/** Port : verser un remboursement (implémenté par l'ACL du PSP). */
export interface Virements {
  rembourser(billet: string, montantEnCentimes: number): Promise<{ verse: boolean }>;
}

/** Port : prévenir les festivaliers (implémenté en Conformist avec le prestataire e-mail). */
export interface Avis {
  annulationSansRemboursement(email: string, artiste: string, jour: number): Promise<void>;
  remboursementEffectue(email: string, montantEnCentimes: number, artiste: string): Promise<boolean>;
}

/** Cas d'usage des Remboursements en dehors de la saga d'annulation. */
export class RemboursementsUseCases {
  constructor(private readonly campagnes: Campagnes) {}

  /** Revente → Remboursements (Customer / Supplier) : on retient le prix de rachat. */
  async quandUnBilletEstRevendu(message: BilletRevendu): Promise<void> {
    await this.campagnes.memoriserUneRevente(message.billet, message.prixDeReventeEnCentimes);
  }

  /** Pour le support : les remboursements à traiter à la main. */
  async remboursementsATraiterALaMain(): Promise<{ jour: number; billet: string; montantEnCentimes: number }[]> {
    return (await this.campagnes.ouvertes()).flatMap((campagne) =>
      campagne.aTraiterALaMain().map((r) => ({ jour: campagne.jour, billet: r.billet, montantEnCentimes: r.montantEnCentimes })),
    );
  }
}
