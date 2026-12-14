/**
 * Composition root : assemble les 6 bounded contexts de WaveFest et branche leurs
 * échanges comme sur la Context Map (docs/context-map.md). C'est le seul endroit qui
 * connaît tous les contextes ; aucun contexte n'importe le code d'un autre.
 */
import { AcheterPassUseCase } from "./billetterie/application/AcheterPassUseCase";
import { ExpirerCommandesUseCase } from "./billetterie/application/ExpirerCommandesUseCase";
import { ChangerTitulaireUseCase } from "./billetterie/application/GererBilletUseCases";
import { PayerCommandeUseCase } from "./billetterie/application/PayerCommandeUseCase";
import { GrilleTarifaire } from "./billetterie/domaine/offre/GrilleTarifaire";
import { HorlogeFixe } from "./billetterie/infrastructure/horloge/Horloges";
import { PublicationSurLeBus } from "./billetterie/infrastructure/integration/PublicationSurLeBus";
import { ServiceOuvertBilletterie } from "./billetterie/infrastructure/integration/ServiceOuvertBilletterie";
import { OutboxEnMemoire } from "./billetterie/infrastructure/outbox/Outbox";
import { PublicateurOutbox } from "./billetterie/infrastructure/outbox/PublicateurOutbox";
import { RelaisOutbox } from "./billetterie/infrastructure/outbox/RelaisOutbox";
import {
  BilletsEnMemoire,
  CommandesEnMemoire,
  GrillesTarifairesEnMemoire,
} from "./billetterie/infrastructure/persistance/EnMemoire";
import { IdentifiantsSequentiels } from "./billetterie/infrastructure/persistance/IdentifiantsSequentiels";
import { PspPaiementAdapter } from "./billetterie/infrastructure/psp/PspPaiementAdapter";
import { CashlessUseCases } from "./cashless/application/CashlessUseCases";
import { PspCashlessAdapter } from "./cashless/infrastructure/psp/PspCashlessAdapter";
import { SoldesEnMemoire } from "./cashless/infrastructure/SoldesEnMemoire";
import { ControleDAccesUseCases } from "./controle-acces/application/ControleDAccesUseCases";
import { EmettreBilletsQrQuandCommandePayee } from "./controle-acces/application/EmettreBilletsQrQuandCommandePayee";
import { AccesEnMemoire, MessagesTraitesEnMemoire } from "./controle-acces/infrastructure/AccesEnMemoire";
import { ServiceEmailSimule } from "./externe/email/ServiceEmailSimule";
import { ApiPspSimulee } from "./externe/psp/ApiPspSimulee";
import { BusSurBroker } from "./integration/Bus";
import { CommandePayeeV1 } from "./integration/contrats/CommandePayeeV1";
import { Topics } from "./integration/contrats/Topics";
import { BrokerEnMemoire } from "./integration/messagerie/Broker";
import { EnvoyerConfirmationQuandCommandePayee } from "./notification/application/EnvoyerConfirmationQuandCommandePayee";
import {
  ConfirmationsEnvoyeesEnMemoire,
  CourrielsParPrestataire,
} from "./notification/infrastructure/CourrielsParPrestataire";
import { ProgrammationUseCases } from "./programmation/application/ProgrammationUseCases";
import { Programme } from "./programmation/domaine/Programme";
import { RemboursementsUseCases } from "./remboursements/application/RemboursementsUseCases";
import { AvisParEmail } from "./remboursements/infrastructure/email/AvisParEmail";
import { SagaAnnulationConcert } from "./remboursements/application/SagaAnnulationConcert";
import { AnnulationsTraiteesEnMemoire, CampagnesEnMemoire } from "./remboursements/infrastructure/CampagnesEnMemoire";
import { PspRemboursementAdapter } from "./remboursements/infrastructure/psp/PspRemboursementAdapter";
import { ReventeUseCases } from "./revente/application/ReventeUseCases";
import { AnnoncesEnMemoire } from "./revente/infrastructure/AnnoncesEnMemoire";

export interface ParametresDuFestival {
  grille: GrilleTarifaire;
  maintenant: Date;
  debutDuFestival: Date;
  finDuFestival: Date;
  /** PSP simulé : part des remboursements refusés au hasard (TP4 : 0.2, soit 1 sur 5). */
  tauxDEchecDesRemboursements?: number;
  /** Générateur aléatoire du PSP simulé (injectable pour des tests reproductibles). */
  aleatoire?: () => number;
}

export function assemblerLeFestival(parametres: ParametresDuFestival) {
  // Systèmes externes et infrastructure partagée
  const broker = new BrokerEnMemoire();
  const bus = new BusSurBroker(broker);
  const psp = new ApiPspSimulee({
    tauxDEchecDesRemboursements: parametres.tauxDEchecDesRemboursements ?? 0.2,
    ...(parametres.aleatoire ? { aleatoire: parametres.aleatoire } : {}),
  });
  const email = new ServiceEmailSimule();
  const horloge = new HorlogeFixe(parametres.maintenant);

  // Billetterie (core)
  const grilles = new GrillesTarifairesEnMemoire(parametres.grille);
  const commandes = new CommandesEnMemoire();
  const billets = new BilletsEnMemoire();
  const identifiants = new IdentifiantsSequentiels();
  const publication = new PublicationSurLeBus(bus);
  const outbox = new OutboxEnMemoire();
  const relais = new RelaisOutbox(outbox, broker, horloge); // en production : toutes les secondes
  const billetterie = {
    acheterPass: new AcheterPassUseCase(grilles, commandes, identifiants, horloge),
    payerCommande: new PayerCommandeUseCase(
      commandes,
      billets,
      grilles,
      new PspPaiementAdapter(psp),
      identifiants,
      horloge,
      parametres.debutDuFestival,
      new PublicateurOutbox(outbox),
    ),
    expirerCommandes: new ExpirerCommandesUseCase(commandes, grilles, horloge),
    changerTitulaire: new ChangerTitulaireUseCase(billets, horloge, publication),
    billets,
    grilles,
  };
  const serviceOuvertBilletterie = new ServiceOuvertBilletterie(billets, publication);

  // Les autres contextes
  const programmation = new ProgrammationUseCases(new Programme(), bus, () => horloge.maintenant());
  const revente = new ReventeUseCases(serviceOuvertBilletterie, new AnnoncesEnMemoire(), bus);
  const acces = new AccesEnMemoire();
  const controleDAcces = new ControleDAccesUseCases(acces, bus);
  const emettreBilletsQr = new EmettreBilletsQrQuandCommandePayee(new MessagesTraitesEnMemoire(), acces);
  const notification = new EnvoyerConfirmationQuandCommandePayee(
    new ConfirmationsEnvoyeesEnMemoire(),
    new CourrielsParPrestataire(email),
  );
  const cashless = new CashlessUseCases(new SoldesEnMemoire(), new PspCashlessAdapter(psp), horloge, parametres.finDuFestival);
  const campagnes = new CampagnesEnMemoire();
  const remboursements = new RemboursementsUseCases(campagnes);
  const sagaAnnulation = new SagaAnnulationConcert(
    new AnnulationsTraiteesEnMemoire(),
    campagnes,
    serviceOuvertBilletterie,
    new PspRemboursementAdapter(psp),
    new AvisParEmail(email),
    bus,
  );

  // Les relations de la Context Map
  // Billetterie → Contrôle d'accès et Notification : CommandePayeeV1, via l'outbox (consommateurs idempotents)
  broker.abonner<CommandePayeeV1>(Topics.COMMANDE_PAYEE_V1, (m) => emettreBilletsQr.traiter(m));
  broker.abonner<CommandePayeeV1>(Topics.COMMANDE_PAYEE_V1, (m) => notification.traiter(m));
  bus.ecouter("TitulaireChange", (m) => controleDAcces.quandLeTitulaireChange(m)); // Billetterie → Contrôle d'accès
  bus.ecouter("ConcertAnnule", (m) => sagaAnnulation.quandUnConcertEstAnnule(m)); // Programmation → Remboursements (C/S) : la saga
  bus.ecouter("BilletRevendu", (m) => remboursements.quandUnBilletEstRevendu(m)); // Revente → Remboursements (C/S)
  bus.ecouter("CampagneDeRemboursementOuverte", async (m) => {
    await revente.retirerLesAnnoncesDuJour(m.jour); // Remboursements → Revente : retrait des annonces du jour
  });
  bus.ecouter("BilletEchangeContreBracelet", (m) => cashless.quandUnBilletEstEchange(m)); // Contrôle d'accès ↔ Cashless (Partnership)

  return {
    broker,
    bus,
    psp,
    email,
    horloge,
    outbox,
    relais,
    billetterie,
    programmation,
    revente,
    controleDAcces,
    acces,
    cashless,
    remboursements,
    campagnes,
    sagaAnnulation,
  };
}

export type Festival = ReturnType<typeof assemblerLeFestival>;
