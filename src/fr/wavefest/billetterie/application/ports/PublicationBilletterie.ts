import { Billet } from "../../domaine/billet/Billet";

/**
 * Port : ce que la Billetterie annonce aux autres contextes par le langage publié
 * (Open Host Service + Published Language), en dehors du paiement des commandes.
 */
export interface PublicationBilletterie {
  titulaireChange(billet: Billet): Promise<void>;
}
