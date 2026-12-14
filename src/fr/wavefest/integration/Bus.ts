import { Topics } from "./contrats/Topics";
import { MessagePublie } from "./LangagePublie";
import { Broker } from "./messagerie/Broker";

type MessageDeType<T extends MessagePublie["type"]> = Extract<MessagePublie, { type: T }>;

/**
 * Le canal typé par lequel les contextes publient et écoutent le langage publié.
 * C'est une façade au-dessus du broker : chaque message part dans une enveloppe
 * (id + topic versionné) et reste donc soumis à la garantie « au moins une fois ».
 */
export interface Bus {
  publier(message: MessagePublie): Promise<void>;
  ecouter<T extends MessagePublie["type"]>(type: T, abonne: (message: MessageDeType<T>) => Promise<void>): void;
}

/** Le topic versionné de chaque message du langage publié. */
export const TOPIC_DU_MESSAGE: Record<MessagePublie["type"], string> = {
  TitulaireChange: Topics.TITULAIRE_CHANGE_V1,
  LineUpPublie: Topics.LINE_UP_PUBLIE_V1,
  ConcertAnnule: Topics.CONCERT_ANNULE_V1,
  BilletRevendu: Topics.BILLET_REVENDU_V1,
  CampagneDeRemboursementOuverte: Topics.CAMPAGNE_OUVERTE_V1,
  BilletEchangeContreBracelet: Topics.BILLET_ECHANGE_V1,
};

const TOPICS_DU_BUS = new Set(Object.values(TOPIC_DU_MESSAGE));

export class BusSurBroker implements Bus {
  private compteur = 0;

  constructor(private readonly broker: Broker & { historique(): readonly { topic: string; contenu: unknown }[] }) {}

  async publier(message: MessagePublie): Promise<void> {
    this.compteur += 1;
    await this.broker.publier({ id: `msg-${this.compteur}`, topic: TOPIC_DU_MESSAGE[message.type], contenu: message });
  }

  ecouter<T extends MessagePublie["type"]>(type: T, abonne: (message: MessageDeType<T>) => Promise<void>): void {
    this.broker.abonner<MessageDeType<T>>(TOPIC_DU_MESSAGE[type], (enveloppe) => abonne(enveloppe.contenu));
  }

  /** Pour les tests et la démo : les messages du langage publié, dans l'ordre. */
  messagesPublies(): readonly MessagePublie[] {
    return this.broker
      .historique()
      .filter((m) => TOPICS_DU_BUS.has(m.topic))
      .map((m) => m.contenu as MessagePublie);
  }
}
