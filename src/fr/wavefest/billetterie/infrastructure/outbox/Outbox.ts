/**
 * La table outbox : un message y est écrit dans la MÊME transaction que l'agrégat.
 * Soit la commande payée et son message sont enregistrés ensemble, soit aucun des deux.
 */
export interface MessageOutbox {
  readonly id: string;
  readonly topic: string;
  readonly contenu: unknown;
  readonly creeLe: Date;
  readonly publieLe?: Date;
}

/** La table outbox, en mémoire (en production : une table de la base de la Billetterie). */
export class OutboxEnMemoire {
  private readonly messages: MessageOutbox[] = [];

  ajouter(message: Omit<MessageOutbox, "publieLe">): void {
    this.messages.push({ ...message });
  }

  /** Messages pas encore publiés, dans l'ordre d'écriture. */
  enAttente(): readonly MessageOutbox[] {
    return this.messages.filter((m) => m.publieLe === undefined);
  }

  marquerPublie(id: string, instant: Date): void {
    const index = this.messages.findIndex((m) => m.id === id);
    const message = this.messages[index];
    if (message) this.messages[index] = { ...message, publieLe: instant };
  }

  tous(): readonly MessageOutbox[] {
    return [...this.messages];
  }
}
