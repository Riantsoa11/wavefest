import { ConfirmationsEnvoyees, Courriels } from "../application/EnvoyerConfirmationQuandCommandePayee";
import { ServiceEmailSimule } from "../../externe/email/ServiceEmailSimule";

/** Adapter Conformist : on utilise le modèle du prestataire e-mail tel quel. */
export class CourrielsParPrestataire implements Courriels {
  constructor(private readonly prestataire: ServiceEmailSimule) {}

  async envoyer(destinataire: string, sujet: string, corps: string): Promise<{ envoye: boolean }> {
    const resultat = await this.prestataire.send({ to: destinataire, subject: sujet, body: corps });
    return { envoye: resultat.delivered };
  }
}

export class ConfirmationsEnvoyeesEnMemoire implements ConfirmationsEnvoyees {
  private readonly ids = new Set<string>();

  async dejaEnvoyee(idMessage: string): Promise<boolean> {
    return this.ids.has(idMessage);
  }

  async noter(idMessage: string): Promise<void> {
    this.ids.add(idMessage);
  }
}
