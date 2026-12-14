import { PublicateurEvenements } from "../../application/ports";
import { Billet } from "../../domaine/billet/Billet";
import { CommandePayee } from "../../domaine/commande/CommandePayee";
import { Topics } from "../../../integration/contrats/Topics";
import { OutboxEnMemoire } from "./Outbox";
import { versCommandePayeeV1 } from "./TraducteurEvenements";

/**
 * Adapter du port PublicateurEvenements : traduit l'événement du domaine en
 * CommandePayeeV1 et l'écrit dans l'outbox. Il ne parle jamais au broker :
 * c'est le relais qui publiera, plus tard.
 */
export class PublicateurOutbox implements PublicateurEvenements {
  private compteur = 0;

  constructor(
    private readonly outbox: OutboxEnMemoire,
    private readonly nouvelId: () => string = () => `evt-${++this.compteur}`,
  ) {}

  async commandePayee(evenement: CommandePayee, billetsEmis: readonly Billet[]): Promise<void> {
    const id = this.nouvelId();
    this.outbox.ajouter({
      id,
      topic: Topics.COMMANDE_PAYEE_V1,
      contenu: versCommandePayeeV1(id, evenement, billetsEmis),
      creeLe: evenement.payeeLe,
    });
  }
}
