import { beforeEach, describe, expect, it } from "vitest";
import { EmettreBilletsQrQuandCommandePayee } from "../../src/fr/wavefest/controle-acces/application/EmettreBilletsQrQuandCommandePayee";
import { CodeQr } from "../../src/fr/wavefest/controle-acces/domaine/BilletDAcces";
import { AccesEnMemoire, MessagesTraitesEnMemoire } from "../../src/fr/wavefest/controle-acces/infrastructure/AccesEnMemoire";
import { ServiceEmailSimule } from "../../src/fr/wavefest/externe/email/ServiceEmailSimule";
import { CommandePayeeV1 } from "../../src/fr/wavefest/integration/contrats/CommandePayeeV1";
import { Topics } from "../../src/fr/wavefest/integration/contrats/Topics";
import { Message } from "../../src/fr/wavefest/integration/messagerie/Message";
import { EnvoyerConfirmationQuandCommandePayee } from "../../src/fr/wavefest/notification/application/EnvoyerConfirmationQuandCommandePayee";
import {
  ConfirmationsEnvoyeesEnMemoire,
  CourrielsParPrestataire,
} from "../../src/fr/wavefest/notification/infrastructure/CourrielsParPrestataire";

const alice = { prenom: "Alice", nom: "Martin", email: "alice@example.org" };

const commandePayee = (eventId: string): Message<CommandePayeeV1> => ({
  id: eventId,
  topic: Topics.COMMANDE_PAYEE_V1,
  contenu: {
    eventId,
    commandeId: "CMD-1",
    emailAcheteur: "alice@example.org",
    nomTitulaire: "Alice Martin",
    montantTotalCentimes: 59800,
    billets: [
      { billetId: "B1", typePass: "VIP", jour: null, joursValables: [1, 2, 3], titulaire: alice },
      { billetId: "B2", typePass: "VIP", jour: null, joursValables: [1, 2, 3], titulaire: alice },
    ],
    survenuLe: "2027-03-01T10:05:00.000Z",
  },
});

describe("TP4 · Contrôle d'accès : émettre les billets QR (consommateur idempotent)", () => {
  let acces: AccesEnMemoire;
  let consommateur: EmettreBilletsQrQuandCommandePayee;

  beforeEach(() => {
    acces = new AccesEnMemoire();
    consommateur = new EmettreBilletsQrQuandCommandePayee(new MessagesTraitesEnMemoire(), acces);
  });

  it("un QR code par billet de la commande", async () => {
    await consommateur.traiter(commandePayee("evt-1"));
    const billets = await acces.billets();
    expect(billets.map((b) => b.billet)).toEqual(["B1", "B2"]);
    expect(billets[0]?.codeQr.egale(CodeQr.pour("B1"))).toBe(true);
    expect(billets[0]?.codeQr.egale(billets[1]!.codeQr)).toBe(false);
  });

  it("le même message reçu deux fois n'émet pas de doublon : 2 billets QR, pas 4", async () => {
    await consommateur.traiter(commandePayee("evt-1"));
    await consommateur.traiter(commandePayee("evt-1"));
    expect(await acces.billets()).toHaveLength(2);
  });

  it("un doublon tardif ne rend pas utilisable une seconde fois un billet déjà échangé", async () => {
    await consommateur.traiter(commandePayee("evt-1"));
    const b1 = (await acces.billet("B1"))!;
    b1.echangerContreBracelet(1, alice, "BRA-1");
    await acces.sauverBillet(b1);

    await consommateur.traiter(commandePayee("evt-1")); // redistribution par le broker
    expect((await acces.billet("B1"))?.estEchange()).toBe(true);
  });
});

describe("TP4 · Notification : e-mail de confirmation (consommateur idempotent)", () => {
  let prestataire: ServiceEmailSimule;
  let consommateur: EnvoyerConfirmationQuandCommandePayee;

  beforeEach(() => {
    prestataire = new ServiceEmailSimule();
    consommateur = new EnvoyerConfirmationQuandCommandePayee(
      new ConfirmationsEnvoyeesEnMemoire(),
      new CourrielsParPrestataire(prestataire),
    );
  });

  it("un seul e-mail même si le message arrive deux fois", async () => {
    await consommateur.traiter(commandePayee("evt-1"));
    await consommateur.traiter(commandePayee("evt-1"));
    expect(prestataire.messagesEnvoyes()).toHaveLength(1);
    expect(prestataire.messagesEnvoyes()[0]).toMatchObject({
      to: "alice@example.org",
      subject: "WaveFest : confirmation de la commande CMD-1",
    });
    expect(prestataire.messagesEnvoyes()[0]?.body).toContain("Bonjour Alice Martin");
    expect(prestataire.messagesEnvoyes()[0]?.body).toContain("598,00 €");
  });

  it("si le prestataire échoue, rien n'est noté : la livraison suivante du message réessaie", async () => {
    const reponses = [false, true];
    const envoyes: string[] = [];
    const notification = new EnvoyerConfirmationQuandCommandePayee(new ConfirmationsEnvoyeesEnMemoire(), {
      envoyer: async (destinataire) => {
        const envoye = reponses.shift() ?? true;
        if (envoye) envoyes.push(destinataire);
        return { envoye };
      },
    });

    await notification.traiter(commandePayee("evt-1")); // échec du prestataire
    await notification.traiter(commandePayee("evt-1")); // nouvelle livraison : envoyé
    await notification.traiter(commandePayee("evt-1")); // doublon : ignoré
    expect(envoyes).toEqual(["alice@example.org"]);
  });
});
