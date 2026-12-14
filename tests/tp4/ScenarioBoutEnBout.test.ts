import { describe, expect, it } from "vitest";
import { BilletId } from "../../src/fr/wavefest/billetterie/domaine/commun/Identifiants";
import { Montant } from "../../src/fr/wavefest/billetterie/domaine/commun/Montant";
import { Formule } from "../../src/fr/wavefest/billetterie/domaine/offre/Formule";
import { GrilleTarifaire } from "../../src/fr/wavefest/billetterie/domaine/offre/GrilleTarifaire";
import { Vague } from "../../src/fr/wavefest/billetterie/domaine/offre/Vague";
import { assemblerLeFestival, Festival } from "../../src/fr/wavefest/Festival";
import { Topics } from "../../src/fr/wavefest/integration/contrats/Topics";
import { StatutRemboursement } from "../../src/fr/wavefest/remboursements/domaine/CampagneDeRemboursement";

const MAINTENANT = new Date("2027-03-01T10:00:00Z");
const alice = { prenom: "Alice", nom: "Martin", email: "alice@wavefest.fr" };
const claire = { prenom: "Claire", nom: "Petit", email: "claire@wavefest.fr" };

const grille = () =>
  GrilleTarifaire.avecLesVagues(
    Vague.ouverte({
      id: "EARLY",
      nom: "Early",
      quota: 100,
      prix: { PASS_1_JOUR: Montant.euros(69), PASS_3_JOURS: Montant.euros(149), VIP: Montant.euros(299) },
    }),
  );

/** Générateur pseudo-aléatoire reproductible (mulberry32) : le hasard du PSP devient rejouable. */
function aleatoireReproductible(graine: number): () => number {
  let etat = graine;
  return () => {
    etat = (etat + 0x6d2b79f5) | 0;
    let t = Math.imul(etat ^ (etat >>> 15), 1 | etat);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const festivalDeDemo = (options: { tauxDEchecDesRemboursements?: number; graine?: number } = {}) =>
  assemblerLeFestival({
    grille: grille(),
    maintenant: MAINTENANT,
    debutDuFestival: new Date("2027-07-09T00:00:00Z"),
    finDuFestival: new Date("2027-07-12T00:00:00Z"),
    tauxDEchecDesRemboursements: options.tauxDEchecDesRemboursements ?? 0,
    aleatoire: aleatoireReproductible(options.graine ?? 42),
  });

async function acheter(festival: Festival, titulaires: (typeof alice)[], jour: number) {
  const commande = await festival.billetterie.acheterPass.executer({
    acheteur: "alice@wavefest.fr",
    formule: Formule.PASS_1_JOUR,
    titulaires,
    jour,
  });
  const issue = await festival.billetterie.payerCommande.executer(commande);
  if (issue.issue !== "COMMANDE_PAYEE") throw new Error("paiement attendu");
  return issue.billets.map((b) => b.valeur());
}

/** La démo de la soutenance : achat → outbox → relais → broker → QR + e-mail, puis annulation. */
describe("TP4 · Scénario de bout en bout (démo de soutenance)", () => {
  it("le contrat CommandePayeeV1 ne contient que des types simples (il survit à JSON)", async () => {
    const festival = festivalDeDemo();
    await acheter(festival, [alice], 2);
    const contenu = festival.outbox.enAttente()[0]?.contenu as Record<string, unknown>;

    expect(JSON.parse(JSON.stringify(contenu))).toEqual(contenu);
    expect(Object.keys(contenu).sort()).toEqual(
      ["billets", "commandeId", "emailAcheteur", "eventId", "montantTotalCentimes", "nomTitulaire", "survenuLe"].sort(),
    );
  });

  it("achat, paiement, billets QR et e-mail, même avec un doublon de message et un broker en panne", async () => {
    const festival = festivalDeDemo();

    // 1. Alice paie 2 pass samedi : la commande et le message sont écrits ensemble (outbox)
    festival.broker.tomberEnPanne();
    const billets = await acheter(festival, [alice, claire], 2);
    expect(festival.outbox.enAttente()).toHaveLength(1);

    // 2. Le broker est en panne : le relais ne perd rien, il réessaiera
    expect(await festival.relais.publierEnAttente()).toBe(0);
    expect(await festival.acces.billets()).toHaveLength(0);

    // 3. Le broker redémarre : le relais publie commande-payee.v1
    festival.broker.redemarrer();
    expect(await festival.relais.publierEnAttente()).toBe(1);

    // 4. Le même message est livré une deuxième fois (« au moins une fois »)
    const [message] = festival.broker.historique(Topics.COMMANDE_PAYEE_V1);
    await festival.broker.redistribuer(message!);

    // 5. Résultat : 2 QR, pas 4 ; 1 seul e-mail, pas 2
    expect((await festival.acces.billets()).map((b) => b.billet)).toEqual(billets);
    const confirmations = festival.email.messagesEnvoyes().filter((m) => m.subject.includes("confirmation"));
    expect(confirmations).toHaveLength(1);
    expect(confirmations[0]?.to).toBe("alice@wavefest.fr");

    // 6. Claire entre le samedi avec son billet QR
    const bracelet = await festival.controleDAcces.echangerContreBracelet(billets[1]!, 2, claire);
    expect(bracelet.titulaire.prenom).toBe("Claire");
  });

  it("annulation de la tête d'affiche : remboursement à 50 %, même si l'annulation arrive deux fois", async () => {
    const festival = festivalDeDemo();
    festival.programmation.programmer("C-SAM", "Daft Punk", 2, true);
    const billets = await acheter(festival, [alice, claire], 2);
    await festival.relais.publierEnAttente();

    await festival.programmation.annulerLeConcert("C-SAM");
    const [annulation] = festival.broker.historique(Topics.CONCERT_ANNULE_V1);
    await festival.broker.redistribuer(annulation!); // doublon

    expect(festival.psp.nombreDeRemboursementsEffectues()).toBe(2);
    expect(festival.psp.totalRembourseEnCentimes()).toBe(2 * 3450);
    for (const billet of billets) {
      expect((await festival.billetterie.billets.parId(BilletId.de(billet)))?.estRembourse()).toBe(true);
    }
  });

  it("PSP qui échoue 1 fois sur 5 : chaque billet est remboursé une fois au plus, les autres vont au support", async () => {
    const festival = festivalDeDemo({ tauxDEchecDesRemboursements: 0.2, graine: 2027 });
    festival.programmation.programmer("C-SAM", "Daft Punk", 2, true);
    const billets: string[] = [];
    for (let i = 0; i < 5; i += 1) {
      const titulaires = Array.from({ length: 6 }, (_, j) => ({ prenom: `P${i}${j}`, nom: "Festivalier", email: `p${i}${j}@wavefest.fr` }));
      billets.push(...(await acheter(festival, titulaires, 2)));
    }
    await festival.programmation.annulerLeConcert("C-SAM");

    const campagne = (await festival.campagnes.duJour(2))!;
    const effectues = campagne.tous().filter((r) => r.statut() === StatutRemboursement.EFFECTUE);
    const aTraiter = campagne.tous().filter((r) => r.statut() === StatutRemboursement.A_TRAITER);

    expect(billets).toHaveLength(30);
    expect(effectues.length + aTraiter.length).toBe(30); // aucun dossier oublié
    expect(festival.psp.nombreDAppelsDeRemboursement()).toBeGreaterThan(30); // il y a eu des relances
    expect(festival.psp.nombreDeRemboursementsEffectues()).toBe(effectues.length); // jamais deux fois
    expect(festival.psp.totalRembourseEnCentimes()).toBe(effectues.length * 3450);
  });
});
