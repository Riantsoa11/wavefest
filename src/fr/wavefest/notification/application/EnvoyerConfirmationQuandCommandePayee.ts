import { CommandePayeeV1 } from "../../integration/contrats/CommandePayeeV1";
import { Message } from "../../integration/messagerie/Message";

/** Port : envoyer un courriel (implémenté en Conformist avec le prestataire e-mail). */
export interface Courriels {
  envoyer(destinataire: string, sujet: string, corps: string): Promise<{ envoye: boolean }>;
}

/** Port : les confirmations déjà envoyées (clé d'idempotence = id du message). */
export interface ConfirmationsEnvoyees {
  dejaEnvoyee(idMessage: string): Promise<boolean>;
  noter(idMessage: string): Promise<void>;
}

const enEuros = (centimes: number) => `${(centimes / 100).toFixed(2).replace(".", ",")} €`;

/**
 * Contexte Notification (generic) : consommateur du topic « billetterie.commande-payee.v1 ».
 * Idempotent : un doublon du message n'envoie pas un deuxième e-mail.
 * On ne note l'envoi qu'une fois l'e-mail parti : si le prestataire échoue, une nouvelle
 * livraison du même message réessaiera.
 */
export class EnvoyerConfirmationQuandCommandePayee {
  constructor(
    private readonly confirmations: ConfirmationsEnvoyees,
    private readonly courriels: Courriels,
  ) {}

  async traiter(message: Message<CommandePayeeV1>): Promise<void> {
    if (await this.confirmations.dejaEnvoyee(message.id)) return; // doublon : déjà envoyé

    const commande = message.contenu;
    const resultat = await this.courriels.envoyer(
      commande.emailAcheteur,
      `WaveFest : confirmation de la commande ${commande.commandeId}`,
      `Bonjour ${commande.nomTitulaire}, votre commande de ${commande.billets.length} billet(s) ` +
        `pour ${enEuros(commande.montantTotalCentimes)} est confirmée. Vos QR codes arrivent dans votre espace.`,
    );
    if (resultat.envoye) await this.confirmations.noter(message.id);
  }
}
