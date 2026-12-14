import { Horloge } from "../../application/ports";
import { Broker, BrokerIndisponibleException } from "../../../integration/messagerie/Broker";
import { OutboxEnMemoire } from "./Outbox";

/**
 * Le relais lit l'outbox et publie sur le broker (en production : toutes les secondes).
 *
 * Garantie « au moins une fois » :
 * - broker en panne : on s'arrête, le message reste en attente et repart au passage suivant, dans l'ordre ;
 * - plantage entre « publié » et « marqué publié » : le message sera republié.
 * Les consommateurs doivent donc être idempotents (clé : l'id du message).
 */
export class RelaisOutbox {
  constructor(
    private readonly outbox: OutboxEnMemoire,
    private readonly broker: Broker,
    private readonly horloge: Horloge,
  ) {}

  /** @returns le nombre de messages publiés lors de ce passage. */
  async publierEnAttente(): Promise<number> {
    let publies = 0;
    for (const message of this.outbox.enAttente()) {
      try {
        await this.broker.publier({ id: message.id, topic: message.topic, contenu: message.contenu });
      } catch (erreur) {
        if (erreur instanceof BrokerIndisponibleException) break; // on garde l'ordre : on réessaiera
        throw erreur;
      }
      this.outbox.marquerPublie(message.id, this.horloge.maintenant());
      publies += 1;
    }
    return publies;
  }
}
