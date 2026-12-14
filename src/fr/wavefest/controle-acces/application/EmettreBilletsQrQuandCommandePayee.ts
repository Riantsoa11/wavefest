import { BilletDAcces } from "../domaine/BilletDAcces";
import { CommandePayeeV1 } from "../../integration/contrats/CommandePayeeV1";
import { Message } from "../../integration/messagerie/Message";
import { Acces } from "./ControleDAccesUseCases";

/** Port : la mémoire des messages déjà traités (clé d'idempotence = id du message). */
export interface MessagesTraites {
  /** Vrai si le message n'avait jamais été traité ; il est alors marqué comme traité. */
  marquerSiNouveau(idMessage: string): Promise<boolean>;
}

/**
 * Consommateur du topic « billetterie.commande-payee.v1 » : émet un billet d'accès
 * (QR code) par billet payé.
 *
 * Il est IDEMPOTENT : le relais garantit « au moins une fois », pas « exactement une fois ».
 * Sans ce contrôle, un doublon réécrirait les billets d'accès, et un billet déjà échangé
 * contre un bracelet redeviendrait utilisable une seconde fois.
 * En base réelle : la table « messages traités » est écrite dans la même transaction.
 */
export class EmettreBilletsQrQuandCommandePayee {
  constructor(
    private readonly dejaTraites: MessagesTraites,
    private readonly acces: Acces,
  ) {}

  async traiter(message: Message<CommandePayeeV1>): Promise<void> {
    if (!(await this.dejaTraites.marquerSiNouveau(message.id))) return; // doublon : on l'ignore

    for (const billet of message.contenu.billets) {
      await this.acces.sauverBillet(new BilletDAcces(billet.billetId, billet.titulaire, billet.joursValables));
    }
  }
}
