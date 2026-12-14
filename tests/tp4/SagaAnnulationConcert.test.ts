import { beforeEach, describe, expect, it } from "vitest";
import { ApiBilletterie, BilletPublie } from "../../src/fr/wavefest/integration/ApiBilletterie";
import { Bus } from "../../src/fr/wavefest/integration/Bus";
import { ConcertAnnuleV1 } from "../../src/fr/wavefest/integration/contrats/ConcertAnnuleV1";
import { Avis, Virements } from "../../src/fr/wavefest/remboursements/application/RemboursementsUseCases";
import { SagaAnnulationConcert } from "../../src/fr/wavefest/remboursements/application/SagaAnnulationConcert";
import { StatutRemboursement } from "../../src/fr/wavefest/remboursements/domaine/CampagneDeRemboursement";
import {
  AnnulationsTraiteesEnMemoire,
  CampagnesEnMemoire,
} from "../../src/fr/wavefest/remboursements/infrastructure/CampagnesEnMemoire";

const annulationSamedi: ConcertAnnuleV1 = {
  type: "ConcertAnnule",
  eventId: "ann-1",
  concert: "C-SAM",
  artiste: "Tête d'affiche",
  jour: 2,
  teteDAffiche: true,
  survenuLe: "2027-07-10T12:00:00.000Z",
};

const passSamedi = (billet: string, prixEnCentimes: number): BilletPublie => ({
  billet,
  formule: "PASS_1_JOUR",
  joursValables: [2],
  titulaire: { prenom: "Alice", nom: "Martin", email: `${billet}@wavefest.fr` },
  prixAchatEnCentimes: prixEnCentimes,
  rembourse: false,
});

/** Fausse Billetterie : garde l'invariant « un billet n'est jamais remboursé deux fois ». */
class BilletterieFactice implements Pick<ApiBilletterie, "pass1JourDuJour" | "marquerRembourse"> {
  readonly rembourses: string[] = [];
  constructor(private readonly billets: BilletPublie[]) {}

  async pass1JourDuJour(jour: number): Promise<BilletPublie[]> {
    return this.billets
      .filter((b) => b.formule === "PASS_1_JOUR" && b.joursValables.includes(jour))
      .map((b) => ({ ...b, rembourse: this.rembourses.includes(b.billet) }));
  }

  async marquerRembourse(billet: string): Promise<void> {
    if (this.rembourses.includes(billet)) throw new Error(`${billet} déjà remboursé`);
    this.rembourses.push(billet);
  }
}

/** Faux PSP scripté : renvoie les réponses dans l'ordre, puis toujours « versé ». */
class PspScripte implements Virements {
  readonly appels: { billet: string; montant: number }[] = [];
  constructor(private readonly reponses: Record<string, boolean[]> = {}) {}

  async rembourser(billet: string, montantEnCentimes: number): Promise<{ verse: boolean }> {
    this.appels.push({ billet, montant: montantEnCentimes });
    return { verse: this.reponses[billet]?.shift() ?? true };
  }

  versesPour(billet: string): number {
    return this.appels.filter((a) => a.billet === billet).length;
  }
}

const avisIgnores: Avis = {
  annulationSansRemboursement: async () => {},
  remboursementEffectue: async () => true,
};
const busIgnore: Bus = { publier: async () => {}, ecouter: () => {} };

describe("TP4 · Saga « annulation de concert »", () => {
  let campagnes: CampagnesEnMemoire;
  let billetterie: BilletterieFactice;

  const saga = (psp: Virements) =>
    new SagaAnnulationConcert(
      new AnnulationsTraiteesEnMemoire(),
      campagnes,
      billetterie as unknown as ApiBilletterie,
      psp,
      avisIgnores,
      busIgnore,
    );
  const dossier = async (billet: string) =>
    (await campagnes.duJour(2))!.tous().find((r) => r.billet === billet)!;

  beforeEach(() => {
    campagnes = new CampagnesEnMemoire();
    billetterie = new BilletterieFactice([
      passSamedi("B-SAM", 6900),
      { ...passSamedi("B-DIM", 6900), joursValables: [3] },
      { ...passSamedi("B-3J", 14900), formule: "PASS_3_JOURS", joursValables: [1, 2, 3] },
    ]);
  });

  it("seuls les pass 1 jour du jour annulé sont remboursés, à 50 % (69 € → 34,50 €)", async () => {
    const psp = new PspScripte();
    await saga(psp).quandUnConcertEstAnnule(annulationSamedi);

    expect(psp.appels).toEqual([{ billet: "B-SAM", montant: 3450 }]);
    expect(billetterie.rembourses).toEqual(["B-SAM"]);
  });

  it("un échec du PSP est retenté : le billet est remboursé en 2 essais", async () => {
    const psp = new PspScripte({ "B-SAM": [false, true] });
    await saga(psp).quandUnConcertEstAnnule(annulationSamedi);

    expect((await dossier("B-SAM")).statut()).toBe(StatutRemboursement.EFFECTUE);
    expect((await dossier("B-SAM")).nombreDEssais()).toBe(2);
    expect(billetterie.rembourses).toEqual(["B-SAM"]);
  });

  it("après 3 échecs, le dossier part en traitement manuel, sans exception ni remboursement", async () => {
    const psp = new PspScripte({ "B-SAM": [false, false, false] });
    await expect(saga(psp).quandUnConcertEstAnnule(annulationSamedi)).resolves.toBeUndefined();

    expect((await dossier("B-SAM")).statut()).toBe(StatutRemboursement.A_TRAITER);
    expect(psp.versesPour("B-SAM")).toBe(3);
    expect(billetterie.rembourses).toEqual([]);
  });

  it("un échec définitif ne bloque pas les autres billets", async () => {
    billetterie = new BilletterieFactice([passSamedi("B1", 6900), passSamedi("B2", 6900), passSamedi("B3", 6900)]);
    const psp = new PspScripte({ B1: [false, false, false] });
    await saga(psp).quandUnConcertEstAnnule(annulationSamedi);

    expect((await dossier("B1")).statut()).toBe(StatutRemboursement.A_TRAITER);
    expect(billetterie.rembourses).toEqual(["B2", "B3"]);
  });

  it("la même annulation reçue deux fois : un seul dossier par billet, un seul remboursement", async () => {
    const psp = new PspScripte();
    const laSaga = saga(psp);
    await laSaga.quandUnConcertEstAnnule(annulationSamedi);
    await laSaga.quandUnConcertEstAnnule(annulationSamedi);

    expect((await campagnes.duJour(2))!.tous()).toHaveLength(1);
    expect(psp.versesPour("B-SAM")).toBe(1);
  });

  it("même avec un autre eventId, un billet déjà remboursé n'a pas de second dossier", async () => {
    const psp = new PspScripte();
    const laSaga = saga(psp);
    await laSaga.quandUnConcertEstAnnule(annulationSamedi);
    await laSaga.quandUnConcertEstAnnule({ ...annulationSamedi, eventId: "ann-1-bis" });

    expect(psp.versesPour("B-SAM")).toBe(1);
  });

  it("le support relance un dossier à traiter : 3 nouveaux essais, puis remboursé", async () => {
    const psp = new PspScripte({ "B-SAM": [false, false, false, false, true] });
    const laSaga = saga(psp);
    await laSaga.quandUnConcertEstAnnule(annulationSamedi);
    await laSaga.relancerLesDossiersATraiter();

    expect((await dossier("B-SAM")).statut()).toBe(StatutRemboursement.EFFECTUE);
    expect(psp.versesPour("B-SAM")).toBe(5);
    expect(billetterie.rembourses).toEqual(["B-SAM"]);
    expect((await campagnes.duJour(2))!.estClose()).toBe(true);
  });
});
