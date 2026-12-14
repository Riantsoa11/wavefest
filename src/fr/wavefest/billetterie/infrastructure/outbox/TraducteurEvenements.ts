import { Billet } from "../../domaine/billet/Billet";
import { CommandePayee } from "../../domaine/commande/CommandePayee";
import { Formule } from "../../domaine/offre/Formule";
import { CommandePayeeV1 } from "../../../integration/contrats/CommandePayeeV1";

/**
 * Événement du domaine (riche, interne, libre d'évoluer) → événement d'intégration
 * (stable, types simples, versionné). Notre modèle interne ne sort jamais tel quel.
 */
export function versCommandePayeeV1(eventId: string, evenement: CommandePayee, billets: readonly Billet[]): CommandePayeeV1 {
  const premier = billets[0]?.titulaire();
  return {
    eventId,
    commandeId: evenement.commande.valeur(),
    emailAcheteur: evenement.acheteur.valeur(),
    nomTitulaire: premier ? premier.toString() : "",
    montantTotalCentimes: evenement.total.centimes(),
    billets: billets.map((billet) => ({
      billetId: billet.id.valeur(),
      typePass: billet.formule,
      jour: billet.formule === Formule.PASS_1_JOUR ? (billet.joursValables[0] ?? null) : null,
      joursValables: [...billet.joursValables],
      titulaire: {
        prenom: billet.titulaire().prenom,
        nom: billet.titulaire().nom,
        email: billet.titulaire().email.valeur(),
      },
    })),
    survenuLe: evenement.payeeLe.toISOString(),
  };
}
