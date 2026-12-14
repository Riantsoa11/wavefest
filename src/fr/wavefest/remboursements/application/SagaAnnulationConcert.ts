import { CampagneDeRemboursement, ouvreUneCampagne } from "../domaine/CampagneDeRemboursement";
import { ApiBilletterie } from "../../integration/ApiBilletterie";
import { Bus } from "../../integration/Bus";
import { ConcertAnnuleV1 } from "../../integration/contrats/ConcertAnnuleV1";
import { Avis, Campagnes, Virements } from "./RemboursementsUseCases";

/** Port : les annulations déjà prises en compte (clé d'idempotence = eventId). */
export interface AnnulationsTraitees {
  dejaTraitee(eventId: string): Promise<boolean>;
  /** En base réelle : écrit dans la même transaction que la campagne. */
  marquerTraitee(eventId: string): Promise<void>;
}

/**
 * Saga (orchestration) « annulation d'une tête d'affiche » : il n'y a pas de transaction
 * globale entre Programmation, Billetterie, PSP et e-mail, mais une suite d'étapes dont
 * l'état est gardé dans la CampagneDeRemboursement (un dossier par billet).
 *
 * 1. ConcertAnnuleV1 reçu → une campagne, un remboursement (dossier) par pass 1 jour du jour.
 * 2. Pour chaque dossier : rembourser 50 % via le PSP, jusqu'à 3 essais.
 * 3. Succès : le billet est marqué remboursé dans la Billetterie, le titulaire est prévenu.
 *    3 échecs : le dossier passe « à traiter à la main » (support), sans bloquer les autres.
 *
 * Idempotente : la même annulation reçue deux fois ne crée qu'un dossier par billet et ne
 * rembourse jamais deux fois (l'état des dossiers et l'eventId le garantissent).
 */
export class SagaAnnulationConcert {
  constructor(
    private readonly annulations: AnnulationsTraitees,
    private readonly campagnes: Campagnes,
    private readonly billetterie: ApiBilletterie,
    private readonly virements: Virements,
    private readonly avis: Avis,
    private readonly bus: Bus,
  ) {}

  async quandUnConcertEstAnnule(annulation: ConcertAnnuleV1): Promise<void> {
    if (await this.annulations.dejaTraitee(annulation.eventId)) return; // doublon : déjà traitée

    const pass1Jour = await this.billetterie.pass1JourDuJour(annulation.jour);

    if (!ouvreUneCampagne(annulation)) {
      for (const billet of pass1Jour) {
        await this.avis.annulationSansRemboursement(billet.titulaire.email, annulation.artiste, annulation.jour);
      }
      await this.annulations.marquerTraitee(annulation.eventId);
      return;
    }

    const campagne =
      (await this.campagnes.duJour(annulation.jour)) ?? new CampagneDeRemboursement(annulation.jour, annulation.concert);
    for (const billet of pass1Jour) {
      if (billet.rembourse || campagne.contient(billet.billet)) continue; // un seul dossier par billet
      campagne.ajouter(billet.billet, billet.titulaire, billet.prixAchatEnCentimes, await this.campagnes.prixDeRachat(billet.billet));
    }
    await this.campagnes.sauver(campagne);
    await this.annulations.marquerTraitee(annulation.eventId); // les dossiers existent : l'annulation est prise en compte
    await this.bus.publier({ type: "CampagneDeRemboursementOuverte", jour: annulation.jour });

    await this.traiter(campagne, annulation.artiste);
  }

  /** Le support relance les dossiers passés en traitement manuel : 3 nouveaux essais chacun. */
  async relancerLesDossiersATraiter(artiste = "le concert annulé"): Promise<void> {
    for (const campagne of await this.campagnes.ouvertes()) {
      campagne.relancerLesRemboursementsATraiter();
      await this.traiter(campagne, artiste);
    }
  }

  private async traiter(campagne: CampagneDeRemboursement, artiste: string): Promise<void> {
    for (const remboursement of campagne.aEffectuer()) {
      while (remboursement.estAEffectuer()) {
        const { verse } = await this.virements.rembourser(remboursement.billet, remboursement.montantEnCentimes);
        if (!verse) {
          campagne.remboursementEchoue(remboursement.billet); // au 3e échec : à traiter à la main
          continue;
        }
        campagne.remboursementEffectue(remboursement.billet);
        await this.billetterie.marquerRembourse(remboursement.billet);
        await this.avis.remboursementEffectue(remboursement.beneficiaire.email, remboursement.montantEnCentimes, artiste);
      }
      await this.campagnes.sauver(campagne); // l'état de la saga est gardé après chaque dossier
    }
    if (campagne.estTerminee() && !campagne.estClose()) campagne.clore();
    await this.campagnes.sauver(campagne);
  }
}
