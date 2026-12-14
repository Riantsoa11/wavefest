import { Billet } from "../../domaine/billet/Billet";
import { CommandePayee } from "../../domaine/commande/CommandePayee";

/**
 * Port : annoncer aux autres contextes ce qui s'est passé dans la Billetterie.
 * L'adapter (PublicateurOutbox) traduit l'événement du domaine en événement d'intégration
 * versionné et l'écrit dans l'outbox, dans la même transaction que la commande.
 */
export interface PublicateurEvenements {
  commandePayee(evenement: CommandePayee, billetsEmis: readonly Billet[]): Promise<void>;
}
