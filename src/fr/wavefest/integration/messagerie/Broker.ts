import { Consommateur, Message } from "./Message";

/** Port technique du broker de messages (Kafka, RabbitMQ… simulé en mémoire ici). */
export interface Broker {
  publier(message: Message): Promise<void>;
  abonner<C>(topic: string, consommateur: Consommateur<C>): void;
}

export class BrokerIndisponibleException extends Error {
  constructor() {
    super("Broker indisponible");
    this.name = new.target.name;
  }
}

/**
 * Broker en mémoire, synchrone, avec deux outils pour tester les cas d'échec :
 * - tomberEnPanne() / redemarrer() : publier() lève BrokerIndisponibleException ;
 * - redistribuer(message) : simule une livraison en double (garantie « au moins une fois »).
 */
export class BrokerEnMemoire implements Broker {
  private readonly abonnes = new Map<string, Consommateur[]>();
  private readonly publies: Message[] = [];
  private enPanne = false;

  async publier(message: Message): Promise<void> {
    if (this.enPanne) throw new BrokerIndisponibleException();
    this.publies.push(message);
    await this.distribuer(message);
  }

  abonner<C>(topic: string, consommateur: Consommateur<C>): void {
    const liste = this.abonnes.get(topic) ?? [];
    liste.push(consommateur as Consommateur);
    this.abonnes.set(topic, liste);
  }

  /** Livre une deuxième fois un message déjà publié (doublon). */
  async redistribuer(message: Message): Promise<void> {
    await this.distribuer(message);
  }

  tomberEnPanne(): void {
    this.enPanne = true;
  }

  redemarrer(): void {
    this.enPanne = false;
  }

  /** Tous les messages publiés, dans l'ordre (pour les tests et la démo). */
  historique(topic?: string): readonly Message[] {
    return this.publies.filter((m) => topic === undefined || m.topic === topic);
  }

  private async distribuer(message: Message): Promise<void> {
    for (const consommateur of this.abonnes.get(message.topic) ?? []) {
      await consommateur(message);
    }
  }
}
